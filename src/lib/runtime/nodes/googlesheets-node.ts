import "server-only";

import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import type { GoogleSheetsNodeData } from "@/lib/agents/schema";
import { getConnectGoogleConnectionId, proxyCall } from "@/lib/connect/client";
import type { RunStateType, RunStateUpdate } from "../state";
import type { RuntimeContext } from "../types";
import { emitter } from "./agent-node";
import { renderTemplate } from "./logic-nodes";

/**
 * Google Sheets node (connect-service wiring, 2026-11-26): the first node
 * that acts through the separate BuilderAI Connect service. The user's
 * Google tokens live on that service; this node finds the user's
 * connect:google credential, takes the connection id out of it, and asks
 * the service's /api/proxy to call the Sheets API. No direct Google calls
 * happen from builder-ai.
 */

const CONNECT_FIRST_ERROR = "Connect your Google account first (Credentials page)";

interface SheetsValuesResponse {
  range?: string;
  values?: unknown[][];
}

interface SheetsAppendResponse {
  spreadsheetId?: string;
  updates?: { updatedRange?: string; updatedRows?: number; updatedCells?: number };
  tableRange?: string;
}

function upstreamMessage(data: unknown): string {
  const err = (data as { error?: { message?: string } } | null)?.error;
  return typeof err?.message === "string" ? `: ${err.message}` : "";
}

export function createGoogleSheetsNode(spec: { nodeId: string; data: GoogleSheetsNodeData; ctx: RuntimeContext }) {
  const { nodeId, data, ctx } = spec;
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId, nodeType: "googlesheets", label: data.label });
    if (!ctx.userId) throw new Error("This Google Sheets step needs a signed-in user to run.");

    const connectionId = await getConnectGoogleConnectionId(ctx.userId);
    if (!connectionId) throw new Error(CONNECT_FIRST_ERROR);

    const spreadsheetId = renderTemplate(data.spreadsheetId, state).trim();
    if (!spreadsheetId) throw new Error("This Google Sheets step has no spreadsheet ID yet. Open the step and paste the spreadsheet's ID.");
    const range = renderTemplate(data.range, state).trim() || "A1:Z100";
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;

    let output = "";
    if (data.operation === "readRows") {
      const res = await proxyCall({ connectionId, method: "GET", path: base });
      if (res.status !== 200) {
        throw new Error(`Google Sheets request failed (${res.status})${upstreamMessage(res.data)}`);
      }
      const values = (res.data as SheetsValuesResponse | null)?.values ?? [];
      output = values.length
        ? values.map((row) => row.map((cell) => (cell == null ? "" : String(cell))).join(", ")).join("\n")
        : "The sheet range is empty.";
    } else {
      const line = renderTemplate(data.values, state);
      const cells = line.split(",").map((c) => c.trim());
      if (!line.trim()) throw new Error("Append row needs the row's values — one line of comma-separated values in the step's Values field.");
      const res = await proxyCall({
        connectionId,
        method: "POST",
        path: `${base}:append?valueInputOption=RAW`,
        body: { values: [cells] },
      });
      if (res.status !== 200) {
        throw new Error(`Google Sheets request failed (${res.status})${upstreamMessage(res.data)}`);
      }
      const updates = (res.data as SheetsAppendResponse | null)?.updates;
      output = `Row added${updates?.updatedRange ? ` at ${updates.updatedRange}` : ` to ${range}`}.`;
    }

    emit({ type: "notice", level: "info", nodeId, message: output.length > 160 ? `${output.slice(0, 160)}…` : output });
    emit({ type: "node_end", nodeId });
    return { text: output, lastOutput: output };
  };
}
