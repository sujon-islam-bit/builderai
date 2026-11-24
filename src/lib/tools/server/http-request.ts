import "server-only";

import { z } from "zod";
import { MAX_RESPONSE_BYTES, readTextCapped, safeFetch } from "./safe-fetch";
import { configValue, defineClientTool, ToolInputError, type ToolImplementation } from "./types";

const PLACEHOLDER = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;
const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

type HeaderPair = { key: string; value: string };

/** Collect every `{{name}}` placeholder used in the request template. */
export function extractPlaceholders(...templates: string[]): string[] {
  const names = new Set<string>();
  for (const template of templates) {
    for (const match of template.matchAll(PLACEHOLDER)) names.add(match[1]);
  }
  return [...names];
}

function fill(template: string, values: Record<string, string>, encode: (v: string) => string) {
  return template.replace(PLACEHOLDER, (_, name: string) => encode(values[name] ?? ""));
}

/**
 * Fill the URL template with percent-encoded values. In the path, "." and ".."
 * are refused: the URL parser would resolve them and let a value climb to a
 * different endpoint on the same host (e.g. /repos/../admin).
 */
function fillUrl(template: string, values: Record<string, string>) {
  const queryStart = template.search(/[?#]/);
  const path = queryStart === -1 ? template : template.slice(0, queryStart);
  const rest = queryStart === -1 ? "" : template.slice(queryStart);
  const filledPath = fill(path, values, (value) => {
    if (value === "." || value === "..") {
      throw new ToolInputError(`"${value}" isn't allowed as a URL path value.`);
    }
    return encodeURIComponent(value);
  });
  return filledPath + fill(rest, values, encodeURIComponent);
}

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max)}\n…[truncated ${text.length - max} more chars]` : text;
}

/**
 * Custom HTTP Request tool.
 *
 * The user defines the request (method, URL, headers, body) on the canvas.
 * Every `{{placeholder}}` becomes a required string parameter in the tool's
 * input schema, so Claude only fills in values and can't change the target
 * host or headers you configured.
 */
export const httpRequestTool: ToolImplementation = {
  id: "http_request",
  resolve(node) {
    const method = String(configValue(node.config, "method", "GET")).toUpperCase();
    const urlTemplate = String(configValue(node.config, "url", ""));
    const bodyTemplate = String(configValue(node.config, "body", ""));
    const headers = (Array.isArray(node.config.headers) ? node.config.headers : []) as HeaderPair[];
    const timeoutMs = configValue(node.config, "timeoutMs", 15_000);
    const maxChars = configValue(node.config, "maxResponseChars", 12_000);
    const params = extractPlaceholders(urlTemplate, bodyTemplate, ...headers.map((h) => h.value ?? ""));

    const shape: Record<string, z.ZodType<string>> = {};
    for (const name of params) {
      shape[name] = z.coerce.string().describe(`Value for {{${name}}}`);
    }

    return defineClientTool({
      name: node.name,
      description:
        node.description +
        (params.length ? `\nParameters: ${params.join(", ")}.` : "") +
        `\nRequest: ${method} ${urlTemplate}`,
      inputSchema: z.object(shape),
      async run(input, { signal }) {
        const values = input as Record<string, string>;
        if (!urlTemplate) throw new ToolInputError("This HTTP tool has no URL configured.");

        const url = fillUrl(urlTemplate, values);
        const requestHeaders: Record<string, string> = {};
        for (const h of headers) {
          if (h.key?.trim()) requestHeaders[h.key.trim()] = fill(h.value ?? "", values, (v) => v);
        }

        let body: string | undefined;
        if (BODY_METHODS.has(method) && bodyTemplate.trim()) {
          const looksLikeJson = /^\s*[\[{]/.test(bodyTemplate);
          // Inside JSON, escape values so quotes/newlines can't break the document.
          body = fill(bodyTemplate, values, looksLikeJson ? (v) => JSON.stringify(v).slice(1, -1) : (v) => v);
          if (looksLikeJson && !Object.keys(requestHeaders).some((k) => k.toLowerCase() === "content-type")) {
            requestHeaders["Content-Type"] = "application/json";
          }
        }

        // The admin panel's HTTP timeout caps the node's own setting.
        let effectiveTimeoutMs = timeoutMs;
        try {
          const { getAdminSettingsCached } = await import("@/lib/admin/settings");
          const cap = (await getAdminSettingsCached()).limits.httpTimeoutS;
          if (cap > 0) effectiveTimeoutMs = Math.min(timeoutMs, cap * 1000);
        } catch {
          // Settings unavailable: use the node's own timeout.
        }

        const started = Date.now();
        const response = await safeFetch(url, { method, headers: requestHeaders, body, signal, timeoutMs: effectiveTimeoutMs });
        const contentType = response.headers.get("content-type") ?? "";
        const { text: raw, truncated } = await readTextCapped(response);

        let data: unknown = truncated
          ? `${raw}\n[response cut off at ${MAX_RESPONSE_BYTES / (1024 * 1024)} MB]`
          : raw;
        if (contentType.includes("json") && !truncated) {
          try {
            data = JSON.parse(raw);
          } catch {
            // keep raw text
          }
        }
        const serialized = typeof data === "string" ? data : JSON.stringify(data, null, 1);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText} from ${method} ${url}\n${truncate(serialized, 2000)}`);
        }

        return {
          request: `${method} ${url}`,
          status: response.status,
          durationMs: Date.now() - started,
          contentType,
          body: serialized.length > maxChars ? truncate(serialized, maxChars) : data,
        };
      },
    });
  },
};
