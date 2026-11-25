import "server-only";

import { gunzipSync, gzipSync } from "node:zlib";
import { unzipSync, zipSync } from "fflate";
import { Jimp } from "jimp";
import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import {
  type CompressionNodeData,
  type EditimageNodeData,
  type FromfileNodeData,
  type GraphNode,
  type TofileNodeData,
  type XmlNodeData,
} from "@/lib/agents/schema";
import type { RunStateType, RunStateUpdate } from "../state";
import { emitter } from "./agent-node";
import { sourceText } from "./logic-nodes";
import { parseItems, xmlToJsonText } from "./data-nodes";

/**
 * File blocks (clone item 3 Push B, panels studied from n8n 2026-11-25):
 * Convert to File, Extract from File, Compression, Edit Image. A file
 * travels through a run as a JSON descriptor in the text stream:
 *   {"__file":true,"name":"data.csv","mimeType":"text/csv","size":123,
 *    "dataBase64":"..."}
 * so any step can pass a file to the next, and the descriptor itself is
 * readable output. Deliberate differences from n8n are logged in GOAL.md
 * (no ODS/XLS/XLSX/RTF/PDF/Tar, Edit Image subset, ICS from node fields).
 */

export interface FilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap per file

export function makeFileDescriptor(name: string, mimeType: string, buffer: Buffer): string {
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error(`The file "${name}" is too large (${buffer.length} bytes). The limit per file is 10 MB.`);
  }
  return JSON.stringify({
    __file: true,
    name,
    mimeType,
    size: buffer.length,
    dataBase64: buffer.toString("base64"),
  });
}

export function parseFileDescriptor(raw: string, label: string): FilePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    parsed = null;
  }
  if (
    parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
    (parsed as Record<string, unknown>).__file === true &&
    typeof (parsed as Record<string, unknown>).dataBase64 === "string"
  ) {
    const p = parsed as Record<string, unknown>;
    const buffer = Buffer.from(p.dataBase64 as string, "base64");
    if (buffer.length > MAX_FILE_BYTES) throw new Error(`"${label}": the incoming file is too large (limit 10 MB).`);
    return {
      name: typeof p.name === "string" && p.name ? p.name : "file",
      mimeType: typeof p.mimeType === "string" && p.mimeType ? p.mimeType : "application/octet-stream",
      buffer,
    };
  }
  throw new Error(
    `"${label}" needs a file as its input. Connect a "Convert to File", "Compression" or "Edit Image" step before it — those steps output a file.`,
  );
}

function fileNode(
  spec: { nodeId: string; kind: GraphNode["type"]; label: string; source: "text" | "input" | "last_output" | "var"; varName: string },
  run: (raw: string) => Promise<string>,
) {
  return async (state: RunStateType, config: LangGraphRunnableConfig): Promise<RunStateUpdate> => {
    const emit = emitter(config);
    emit({ type: "node_start", nodeId: spec.nodeId, nodeType: spec.kind, label: spec.label });
    const output = await run(sourceText(state, spec.source, spec.varName));
    emit({ type: "node_end", nodeId: spec.nodeId });
    return { outputs: { [spec.nodeId]: output }, text: output, lastOutput: output };
  };
}

/* — CSV — */

export function itemsToCsv(items: Record<string, unknown>[], delimiter: string, headerRow: boolean): string {
  const keys: string[] = [];
  for (const item of items) for (const k of Object.keys(item)) if (!keys.includes(k)) keys.push(k);
  const esc = (v: unknown): string => {
    const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return s.includes(delimiter) || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [];
  if (headerRow) lines.push(keys.map((k) => esc(k)).join(delimiter));
  for (const item of items) lines.push(keys.map((k) => esc(item[k])).join(delimiter));
  return lines.join("\n");
}

export function csvToItems(text: string, delimiter: string, headerRow: boolean, label: string): Record<string, unknown>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  if (rows.length === 0) return [];
  if (!headerRow) {
    return rows.map((r) => {
      const obj: Record<string, unknown> = {};
      r.forEach((v, idx) => { obj[`col${idx + 1}`] = v; });
      return obj;
    });
  }
  const headers = rows[0].map((h, idx) => (h.trim() === "" ? `col${idx + 1}` : h));
  return rows.slice(1).map((r) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => { obj[h] = r[idx] ?? ""; });
    return obj;
  });
}

/* — Convert to File — */

function itemsToHtmlTableSimple(items: Record<string, unknown>[]): string {
  const keys: string[] = [];
  for (const item of items) for (const k of Object.keys(item)) if (!keys.includes(k)) keys.push(k);
  const esc = (v: unknown) => String(v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const head = keys.map((k) => `<th>${esc(k)}</th>`).join("");
  const body = items.map((it) => `<tr>${keys.map((k) => `<td>${esc(it[k])}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function icsDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function convertToFile(raw: string, data: TofileNodeData): string {
  const label = data.label;
  switch (data.operation) {
    case "csv": {
      const items = parseItems(raw, label);
      const name = data.fileName.trim() || "data.csv";
      return makeFileDescriptor(name, "text/csv", Buffer.from(itemsToCsv(items, data.delimiter, data.headerRow), "utf8"));
    }
    case "json": {
      const items = parseItems(raw, label);
      const name = data.fileName.trim() || "data.json";
      const text = data.formatJson ? JSON.stringify(items, null, 2) : JSON.stringify(items);
      return makeFileDescriptor(name, "application/json", Buffer.from(text, "utf8"));
    }
    case "text": {
      const name = data.fileName.trim() || "data.txt";
      return makeFileDescriptor(name, "text/plain", Buffer.from(raw, "utf8"));
    }
    case "html": {
      const items = parseItems(raw, label);
      const name = data.fileName.trim() || "data.html";
      return makeFileDescriptor(name, "text/html", Buffer.from(itemsToHtmlTableSimple(items), "utf8"));
    }
    case "base64": {
      const b64 = raw.trim().replace(/\s+/g, "");
      if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length % 4 !== 0) {
        throw new Error(`"${label}" needs its input to be a base64 string (like "SGVsbG8=").`);
      }
      const name = data.fileName.trim() || "file.bin";
      return makeFileDescriptor(name, "application/octet-stream", Buffer.from(b64, "base64"));
    }
    case "ics": {
      const start = icsDate(data.eventStart);
      if (!start) throw new Error(`"${label}": set the event Start date/time first (for example 2026-03-19T07:00).`);
      const end = icsDate(data.eventEnd) || start;
      const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}@builderai`;
      const lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BuilderAI//EN", "BEGIN:VEVENT",
        `UID:${uid}`, `DTSTAMP:${icsDate(new Date().toISOString())}`, `DTSTART:${start}`, `DTEND:${end}`,
        `SUMMARY:${icsEscape(data.eventTitle || "New Event")}`,
        ...(data.eventLocation ? [`LOCATION:${icsEscape(data.eventLocation)}`] : []),
        ...(data.eventDescription ? [`DESCRIPTION:${icsEscape(data.eventDescription)}`] : []),
        "END:VEVENT", "END:VCALENDAR",
      ];
      const name = data.fileName.trim() || "event.ics";
      return makeFileDescriptor(name, "text/calendar", Buffer.from(lines.join("\r\n"), "utf8"));
    }
  }
}

export function createTofileNode(spec: { nodeId: string; data: TofileNodeData }) {
  const { nodeId, data } = spec;
  return fileNode({ nodeId, kind: "tofile", label: data.label, source: data.source, varName: data.varName },
    async (raw) => convertToFile(raw, data));
}

/* — Extract from File — */

export function extractFromFile(raw: string, data: FromfileNodeData): string {
  const label = data.label;
  // Plain-text inputs are welcome for the text-friendly operations: the raw
  // text itself is the file content.
  const asText = (): string => {
    try {
      return parseFileDescriptor(raw, label).buffer.toString("utf8");
    } catch {
      return raw;
    }
  };
  switch (data.operation) {
    case "csv": {
      const items = csvToItems(asText(), data.delimiter, data.headerRow, label);
      return JSON.stringify(items);
    }
    case "json": {
      const text = asText();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`"${label}": the file does not contain valid JSON.`);
      }
      return JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]);
    }
    case "text": {
      return asText();
    }
    case "xml": {
      const xmlData = { attributeKey: "$", charKey: "_", rootName: "root" } as unknown as XmlNodeData;
      return xmlToJsonText(asText(), xmlData);
    }
    case "html": {
      // First <table> in the document becomes items (header row = field names).
      const text = asText();
      const tableMatch = text.match(/<table[\s\S]*?<\/table>/i);
      if (!tableMatch) throw new Error(`"${label}": no table found in the HTML file.`);
      const rows = [...tableMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
        [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => c[1].replace(/<[^>]+>/g, "").trim()),
      ).filter((r) => r.length > 0);
      if (rows.length === 0) return "[]";
      const headers = data.headerRow ? rows[0] : rows[0].map((_, i) => `col${i + 1}`);
      const body = data.headerRow ? rows.slice(1) : rows;
      return JSON.stringify(body.map((r) => {
        const obj: Record<string, unknown> = {};
        headers.forEach((h, i) => { obj[h] = r[i] ?? ""; });
        return obj;
      }));
    }
    case "base64": {
      const file = parseFileDescriptor(raw, label);
      return file.buffer.toString("base64");
    }
  }
}

export function createFromfileNode(spec: { nodeId: string; data: FromfileNodeData }) {
  const { nodeId, data } = spec;
  return fileNode({ nodeId, kind: "fromfile", label: data.label, source: data.source, varName: data.varName },
    async (raw) => extractFromFile(raw, data));
}

/* — Compression — */

export function compressRun(raw: string, data: CompressionNodeData): string {
  const label = data.label;
  const file = parseFileDescriptor(raw, label);
  if (data.operation === "compress") {
    if (data.format === "gzip") {
      const name = data.fileName.trim() || `${file.name}.gz`;
      return makeFileDescriptor(name, "application/gzip", gzipSync(file.buffer));
    }
    const name = data.fileName.trim() || "data.zip";
    const zipped = zipSync({ [file.name]: new Uint8Array(file.buffer) });
    return makeFileDescriptor(name, "application/zip", Buffer.from(zipped));
  }
  // decompress
  const isGzip = file.name.toLowerCase().endsWith(".gz") || file.mimeType === "application/gzip";
  if (isGzip) {
    const name = file.name.replace(/\.gz$/i, "") || "file";
    return makeFileDescriptor(name, "application/octet-stream", gunzipSync(file.buffer));
  }
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(file.buffer));
  } catch {
    throw new Error(`"${label}": the input is not a valid ZIP or GZIP file.`);
  }
  const names = Object.keys(entries).filter((n) => !n.endsWith("/"));
  if (names.length === 0) throw new Error(`"${label}": the ZIP file is empty.`);
  const first = names[0];
  return makeFileDescriptor(first, "application/octet-stream", Buffer.from(entries[first]));
}

export function createCompressionNode(spec: { nodeId: string; data: CompressionNodeData }) {
  const { nodeId, data } = spec;
  return fileNode({ nodeId, kind: "compression", label: data.label, source: data.source, varName: data.varName },
    async (raw) => compressRun(raw, data));
}

/* — Edit Image — */

function hexToInt(hex: string, fallback: number): number {
  const m = hex.trim().replace(/^#/, "");
  const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m.padEnd(6, "f").slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? fallback : ((n << 8) | 0xff) >>> 0;
}

export async function editImageRun(raw: string, data: EditimageNodeData): Promise<string> {
  const label = data.label;
  const mime = data.outputFormat === "jpeg" ? "image/jpeg" : "image/png";
  const ext = data.outputFormat === "jpeg" ? "jpg" : "png";

  if (data.operation === "create") {
    const img = new Jimp({ width: data.width, height: data.height, color: hexToInt(data.bgColor, 0xffffffff) });
    const buf = await img.getBuffer(mime as "image/png");
    return makeFileDescriptor(`image.${ext}`, mime, Buffer.from(buf));
  }

  const file = parseFileDescriptor(raw, label);
  let img;
  try {
    img = await Jimp.read(file.buffer);
  } catch {
    throw new Error(`"${label}": the input file is not an image this step can read (PNG, JPEG, BMP or GIF work).`);
  }

  if (data.operation === "getinfo") {
    return JSON.stringify({ width: img.width, height: img.height, format: file.mimeType, sizeBytes: file.buffer.length, name: file.name });
  }
  if (data.operation === "resize") img.resize({ w: data.width, h: data.height });
  else if (data.operation === "crop") img.crop({ x: data.posX, y: data.posY, w: data.width, h: data.height });
  else if (data.operation === "rotate") img.rotate(data.degrees);
  else if (data.operation === "blur") img.blur(data.blurRadius);

  const buf = await img.getBuffer(mime as "image/png");
  const base = file.name.replace(/\.[a-z0-9]+$/i, "") || "image";
  return makeFileDescriptor(`${base}.${ext}`, mime, Buffer.from(buf));
}

export function createEditimageNode(spec: { nodeId: string; data: EditimageNodeData }) {
  const { nodeId, data } = spec;
  return fileNode({ nodeId, kind: "editimage", label: data.label, source: data.source, varName: data.varName },
    (raw) => editImageRun(raw, data));
}
