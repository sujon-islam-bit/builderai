import "server-only";

import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { HANDLES, type GmailNodeData } from "@/lib/agents/schema";
import { getGmailAccessToken, gmailApi } from "@/lib/credentials";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";
import { renderTemplate } from "./logic-nodes";

/**
 * Gmail node (integrations clone): Resource + Operation like n8n's node.
 * Sending operations (Send, Reply) follow Sujon's approval-before-send
 * rule: the first pass returns the `approval` state, the run parks in the
 * Inbox, and only the resumed pass — with branchChoice[nodeId] set to
 * "approved" by the decision — actually calls Gmail. Everything else
 * (reads, labels, drafts) runs directly.
 */

const preview = (text: string, max = 120) => (text.length > max ? `${text.slice(0, max)}…` : text);

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

interface GmailMessage {
  id: string;
  threadId: string;
  snippet?: string;
  payload?: GmailPart & {
    headers?: { name: string; value: string }[];
  };
}

function header(msg: GmailMessage, name: string): string {
  return msg.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function decodeBody(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function plainBody(msg: GmailMessage): string {
  const walk = (part: NonNullable<GmailMessage["payload"]>): string => {
    if (part.mimeType === "text/plain" && part.body?.data) return decodeBody(part.body.data);
    for (const sub of part.parts ?? []) {
      const found = walk(sub);
      if (found) return found;
    }
    return "";
  };
  if (!msg.payload) return "";
  if (msg.payload.body?.data && !msg.payload.parts?.length) return decodeBody(msg.payload.body.data);
  return walk(msg.payload);
}

function describeMessage(msg: GmailMessage): string {
  const subject = header(msg, "Subject") || "(no subject)";
  const from = header(msg, "From");
  const date = header(msg, "Date");
  return `${subject}${from ? ` — from ${from}` : ""}${date ? ` (${date})` : ""}`;
}

function buildRaw(input: { from: string; to: string; cc: string; bcc: string; subject: string; body: string; html: boolean; threadHeaders?: string }): string {
  const lines = [`From: ${input.from}`, `To: ${input.to}`];
  if (input.cc) lines.push(`Cc: ${input.cc}`);
  if (input.bcc) lines.push(`Bcc: ${input.bcc}`);
  lines.push(`Subject: ${input.subject}`);
  if (input.threadHeaders) lines.push(input.threadHeaders);
  lines.push("MIME-Version: 1.0", `Content-Type: ${input.html ? "text/html" : "text/plain"}; charset=UTF-8`, "", input.body);
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}

const SEND_OPS = new Set(["send", "reply"]);

export function createGmailNode(spec: { nodeId: string; data: GmailNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "gmail", label: data.label });
    if (!ctx.userId) throw new Error("This Gmail step needs a signed-in user to run.");
    if (!data.credentialId) throw new Error("No Gmail account is chosen for this step. Open the step and connect a Gmail account first.");

    const to = renderTemplate(data.to, state).trim();
    const subject = renderTemplate(data.subject, state);
    const body = renderTemplate(data.message, state);
    const messageId = renderTemplate(data.messageId, state).trim();

    /* Approval gate for anything that actually sends mail. */
    if (SEND_OPS.has(data.operation) && state.branchChoice[nodeId] !== HANDLES.approved) {
      const question =
        data.operation === "reply"
          ? `Reply to this email?${subject ? ` Subject: ${preview(subject, 80)}` : ""} — ${preview(body, 200)}`
          : `Send this email to ${to || "(no recipient)"}? Subject: ${preview(subject || "(no subject)", 80)} — ${preview(body, 200)}`;
      emit({ type: "notice", level: "info", nodeId, message: "Waiting for approval before sending — this run is paused. It continues from the Inbox." });
      emit({ type: "approval_required", nodeId, label: data.label, question });
      emit({ type: "node_end", nodeId });
      return { approval: { nodeId, label: data.label, question } };
    }

    const { token, email } = await getGmailAccessToken(ctx.userId, data.credentialId);
    let output = "";

    switch (data.operation) {
      case "send": {
        if (!to) throw new Error("The Gmail Send step has no recipient (To is empty).");
        const raw = buildRaw({
          from: data.senderName.trim() ? `${data.senderName.trim()} <${email ?? "me"}>` : (email ?? "me"),
          to,
          cc: renderTemplate(data.cc, state).trim(),
          bcc: renderTemplate(data.bcc, state).trim(),
          subject,
          body,
          html: data.emailType === "html",
        });
        const sent = await gmailApi<{ id: string }>(token, "users/me/messages/send", { method: "POST", body: JSON.stringify({ raw }) });
        output = `Email sent to ${to}. Subject: ${subject || "(no subject)"} (Gmail id ${sent.id})`;
        break;
      }
      case "reply": {
        if (!messageId) throw new Error("Reply needs the id of the message being answered (Message ID field).");
        const original = await gmailApi<GmailMessage>(token, `users/me/messages/${encodeURIComponent(messageId)}?format=metadata`);
        const msgIdHeader = header(original, "Message-ID") || header(original, "Message-Id");
        const replyTo = to || header(original, "Reply-To") || header(original, "From");
        const raw = buildRaw({
          from: email ?? "me",
          to: replyTo,
          cc: "",
          bcc: "",
          subject: subject || `Re: ${header(original, "Subject")}`,
          body,
          html: data.emailType === "html",
          threadHeaders: msgIdHeader ? `In-Reply-To: ${msgIdHeader}\r\nReferences: ${msgIdHeader}` : undefined,
        });
        const sent = await gmailApi<{ id: string }>(token, "users/me/messages/send", {
          method: "POST",
          body: JSON.stringify({ raw, threadId: original.threadId }),
        });
        output = `Reply sent to ${replyTo} (Gmail id ${sent.id})`;
        break;
      }
      case "draftCreate": {
        const raw = buildRaw({ from: email ?? "me", to, cc: renderTemplate(data.cc, state).trim(), bcc: "", subject, body, html: data.emailType === "html" });
        const draft = await gmailApi<{ id: string }>(token, "users/me/drafts", { method: "POST", body: JSON.stringify({ message: { raw } }) });
        output = `Draft created in Gmail (draft id ${draft.id})${to ? ` for ${to}` : ""}. Subject: ${subject || "(no subject)"}`;
        break;
      }
      case "get": {
        if (!messageId) throw new Error("Get needs a message id (Message ID field).");
        const msg = await gmailApi<GmailMessage>(token, `users/me/messages/${encodeURIComponent(messageId)}?format=full`);
        const text = plainBody(msg).trim();
        output = `${describeMessage(msg)}\n\n${text || msg.snippet || ""}`.trim();
        break;
      }
      case "getMany": {
        const q = renderTemplate(data.search, state).trim();
        const list = await gmailApi<{ messages?: { id: string }[] }>(
          token,
          `users/me/messages?maxResults=${data.limit}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
        );
        const ids = (list.messages ?? []).map((m) => m.id);
        if (!ids.length) {
          output = "No emails matched.";
          break;
        }
        const lines: string[] = [];
        for (const id of ids) {
          const msg = await gmailApi<GmailMessage>(token, `users/me/messages/${encodeURIComponent(id)}?format=metadata`);
          lines.push(`${lines.length + 1}. ${describeMessage(msg)}${msg.snippet ? ` — ${msg.snippet}` : ""} [id: ${msg.id}]`);
        }
        output = lines.join("\n");
        break;
      }
      case "markAsRead":
      case "markAsUnread": {
        if (!messageId) throw new Error("This step needs a message id (Message ID field).");
        await gmailApi(token, `users/me/messages/${encodeURIComponent(messageId)}/modify`, {
          method: "POST",
          body: JSON.stringify(data.operation === "markAsRead" ? { removeLabelIds: ["UNREAD"] } : { addLabelIds: ["UNREAD"] }),
        });
        output = `Message ${messageId} marked as ${data.operation === "markAsRead" ? "read" : "unread"}.`;
        break;
      }
      case "delete": {
        if (!messageId) throw new Error("Delete needs a message id (Message ID field).");
        await gmailApi(token, `users/me/messages/${encodeURIComponent(messageId)}`, { method: "DELETE" });
        output = `Message ${messageId} deleted.`;
        break;
      }
      case "labelGetMany": {
        const res = await gmailApi<{ labels?: { name: string }[] }>(token, "users/me/labels");
        output = (res.labels ?? []).map((l) => l.name).join("\n") || "No labels found.";
        break;
      }
      case "labelCreate": {
        const name = renderTemplate(data.labelName, state).trim();
        if (!name) throw new Error("Label → Create needs a label name.");
        await gmailApi(token, "users/me/labels", {
          method: "POST",
          body: JSON.stringify({ name, labelListVisibility: "labelShow", messageListVisibility: "show" }),
        });
        output = `Label "${name}" created.`;
        break;
      }
      case "threadGetMany": {
        const q = renderTemplate(data.search, state).trim();
        const list = await gmailApi<{ threads?: { id: string; snippet?: string }[] }>(
          token,
          `users/me/threads?maxResults=${data.limit}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
        );
        const threads = list.threads ?? [];
        output = threads.length ? threads.map((t, i) => `${i + 1}. ${t.snippet ?? ""} [thread: ${t.id}]`).join("\n") : "No threads matched.";
        break;
      }
      default:
        throw new Error(`Unknown Gmail operation: ${data.operation}`);
    }

    emit({ type: "notice", level: "info", nodeId, message: preview(output, 160) });
    emit({ type: "node_end", nodeId });
    return { text: output, lastOutput: output };
  };
}
