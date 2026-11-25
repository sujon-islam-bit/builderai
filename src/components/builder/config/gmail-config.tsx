"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listGmailCredentials, type CredentialSummary } from "@/lib/actions/credentials";
import type { GmailNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/**
 * Gmail step settings — n8n's structure: Credential, Resource, Operation,
 * then the operation's fields. Text fields accept {{templates}} like
 * {{input}}, {{lastOutput}} and {{varName}}.
 */

const RESOURCE_OPS: Record<GmailNodeData["resource"], { value: GmailNodeData["operation"]; label: string }[]> = {
  message: [
    { value: "send", label: "Send" },
    { value: "get", label: "Get" },
    { value: "getMany", label: "Get Many" },
    { value: "reply", label: "Reply" },
    { value: "markAsRead", label: "Mark as Read" },
    { value: "markAsUnread", label: "Mark as Unread" },
    { value: "delete", label: "Delete" },
  ],
  label: [
    { value: "labelGetMany", label: "Get Many" },
    { value: "labelCreate", label: "Create" },
  ],
  draft: [{ value: "draftCreate", label: "Create" }],
  thread: [{ value: "threadGetMany", label: "Get Many" }],
};

const TEMPLATE_HINT = "You can use {{input}}, {{lastOutput}} and {{variables}}.";

export function GmailConfig({ data, onChange }: { data: GmailNodeData; onChange: (patch: Partial<GmailNodeData>) => void }) {
  const [credentials, setCredentials] = useState<CredentialSummary[] | null>(null);

  useEffect(() => {
    let live = true;
    listGmailCredentials()
      .then((rows) => {
        if (live) setCredentials(rows);
      })
      .catch(() => {
        if (live) setCredentials([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const ops = RESOURCE_OPS[data.resource];
  const isSendLike = data.operation === "send" || data.operation === "reply" || data.operation === "draftCreate";

  return (
    <div className="grid gap-5">
      <Section title="Gmail">
        <Field label="Credential *">
          {(id) =>
            credentials === null ? (
              <p className="text-xs text-muted-foreground">Loading connected accounts…</p>
            ) : credentials.length === 0 ? (
              <div className="grid gap-2">
                <p className="text-xs text-muted-foreground">No Gmail account is connected yet.</p>
                <Link
                  href="/personal/credentials"
                  className="w-fit rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-muted"
                >
                  Sign in with Google
                </Link>
              </div>
            ) : (
              <Select value={data.credentialId || undefined} onValueChange={(v) => onChange({ credentialId: v })}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue placeholder="Select a Gmail account" />
                </SelectTrigger>
                <SelectContent>
                  {credentials.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.email ? ` (${c.email})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          }
        </Field>

        <Field label="Resource">
          {(id) => (
            <Select
              value={data.resource}
              onValueChange={(v) => {
                const resource = v as GmailNodeData["resource"];
                onChange({ resource, operation: RESOURCE_OPS[resource][0].value });
              }}
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="message">Message</SelectItem>
                <SelectItem value="label">Label</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="thread">Thread</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>

        <Field label="Operation">
          {(id) => (
            <Select value={data.operation} onValueChange={(v) => onChange({ operation: v as GmailNodeData["operation"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ops.map((op) => (
                  <SelectItem key={op.value} value={op.value}>
                    {op.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>

        {(data.operation === "send" || data.operation === "reply") && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            Sending always asks for approval first: the run pauses in the Inbox, and the email goes out only after approval.
          </p>
        )}
      </Section>

      {(data.operation === "get" ||
        data.operation === "reply" ||
        data.operation === "markAsRead" ||
        data.operation === "markAsUnread" ||
        data.operation === "delete") && (
        <Section title="Message">
          <Field label="Message ID" hint={TEMPLATE_HINT}>
            {(id) => (
              <Input
                id={id}
                value={data.messageId}
                onChange={(e) => onChange({ messageId: e.target.value })}
                placeholder="The Gmail id of the message"
              />
            )}
          </Field>
        </Section>
      )}

      {(data.operation === "getMany" || data.operation === "threadGetMany") && (
        <Section title="Get many">
          <Field label="Search" hint="Gmail search, e.g. from:boss@co.com is:unread — empty reads the newest.">
            {(id) => <Input id={id} value={data.search} onChange={(e) => onChange({ search: e.target.value })} placeholder="Search query" />}
          </Field>
          <Field label="Limit">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={1}
                max={50}
                value={data.limit}
                onChange={(e) => onChange({ limit: Math.max(1, Math.min(50, Number(e.target.value) || 10)) })}
              />
            )}
          </Field>
        </Section>
      )}

      {data.operation === "labelCreate" && (
        <Section title="Label">
          <Field label="Label name">
            {(id) => <Input id={id} value={data.labelName} onChange={(e) => onChange({ labelName: e.target.value })} placeholder="e.g. Receipts" />}
          </Field>
        </Section>
      )}

      {isSendLike && (
        <Section title="Message">
          {data.operation !== "reply" && (
            <Field label="To" hint={TEMPLATE_HINT}>
              {(id) => (
                <Input id={id} value={data.to} onChange={(e) => onChange({ to: e.target.value })} placeholder="Your email address" />
              )}
            </Field>
          )}
          {data.operation === "reply" && (
            <Field label="To (optional)" hint="Empty replies to the original sender.">
              {(id) => <Input id={id} value={data.to} onChange={(e) => onChange({ to: e.target.value })} placeholder="Reply address" />}
            </Field>
          )}
          <Field label="Subject" hint={TEMPLATE_HINT}>
            {(id) => <Input id={id} value={data.subject} onChange={(e) => onChange({ subject: e.target.value })} placeholder="Subject" />}
          </Field>
          <Field label="Email Type">
            {(id) => (
              <Select value={data.emailType} onValueChange={(v) => onChange({ emailType: v as GmailNodeData["emailType"] })}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="html">HTML</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
          <Field label="Message" hint={TEMPLATE_HINT}>
            {(id) => (
              <Textarea id={id} rows={6} value={data.message} onChange={(e) => onChange({ message: e.target.value })} placeholder="Write the email…" />
            )}
          </Field>
        </Section>
      )}

      {(data.operation === "send" || data.operation === "draftCreate") && (
        <Section title="Options">
          <Field label="CC">
            {(id) => <Input id={id} value={data.cc} onChange={(e) => onChange({ cc: e.target.value })} placeholder="cc@example.com" />}
          </Field>
          <Field label="BCC">
            {(id) => <Input id={id} value={data.bcc} onChange={(e) => onChange({ bcc: e.target.value })} placeholder="bcc@example.com" />}
          </Field>
          <Field label="Sender name">
            {(id) => <Input id={id} value={data.senderName} onChange={(e) => onChange({ senderName: e.target.value })} placeholder="Shown instead of the email address" />}
          </Field>
        </Section>
      )}
    </div>
  );
}
