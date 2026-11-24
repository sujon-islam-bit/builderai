/**
 * Tool catalog: the client-safe description of every built-in tool.
 *
 * The builder uses this to render the tool palette and a generic settings
 * form for each tool. The matching server implementation (which actually
 * executes the tool) lives in `src/lib/tools/server/` and is looked up by `id`.
 *
 * Adding a new tool:
 * 1. Add an entry here (id, defaults, config fields).
 * 2. Implement it in `src/lib/tools/server/<id>.ts`.
 * 3. Register it in `src/lib/tools/server/index.ts`.
 * 4. (Optional) Pick an icon in `src/components/builder/tool-icons.tsx`.
 */
export type ToolConfigField =
  | {
      key: string;
      label: string;
      type: "text";
      placeholder?: string;
      help?: string;
      monospace?: boolean;
    }
  | {
      key: string;
      label: string;
      type: "textarea";
      placeholder?: string;
      help?: string;
      monospace?: boolean;
      rows?: number;
    }
  | { key: string; label: string; type: "number"; min?: number; max?: number; step?: number; help?: string }
  | {
      key: string;
      label: string;
      type: "select";
      options: { value: string; label: string }[];
      help?: string;
    }
  | { key: string; label: string; type: "switch"; help?: string }
  | {
      key: string;
      label: string;
      type: "keyvalue";
      keyPlaceholder?: string;
      valuePlaceholder?: string;
      help?: string;
    };

export interface ToolCatalogEntry {
  id: string;
  label: string;
  /** Shown in the palette */
  summary: string;
  /** Default function name Claude sees */
  defaultName: string;
  /** Default description Claude sees */
  defaultDescription: string;
  defaultConfig: Record<string, unknown>;
  fields: ToolConfigField[];
}

export const TOOL_CATALOG: ToolCatalogEntry[] = [
  {
    id: "calculator",
    label: "Calculator",
    summary: "Evaluate math expressions precisely.",
    defaultName: "calculator",
    defaultDescription:
      "Evaluate a mathematical expression precisely (floating point, about 15 significant digits). Supports arithmetic, " +
      "parentheses, powers (^), sqrt(), trigonometry, logs, constants (pi, e), statistics on lists like mean([1, 2, 3]) " +
      "and unit conversions like '5 km to mile'. Use this for any non-trivial arithmetic instead of computing in your head.",
    defaultConfig: { precision: 14 },
    fields: [
      {
        key: "precision",
        label: "Significant digits",
        type: "number",
        min: 1,
        max: 64,
        step: 1,
        help: "How many significant digits to keep in results.",
      },
    ],
  },
  {
    id: "web_search",
    label: "Web Search",
    summary: "Search the web for up-to-date information.",
    defaultName: "web_search",
    defaultDescription:
      "Search the web for current information. Use for recent events, facts you are unsure about, " +
      "documentation, or anything that may have changed after your training data.",
    defaultConfig: { provider: "anthropic", maxUses: 5, maxResults: 5, allowedDomains: "" },
    fields: [
      {
        key: "provider",
        label: "Provider",
        type: "select",
        options: [
          { value: "anthropic", label: "Claude web search (built-in)" },
          { value: "tavily", label: "Tavily (needs TAVILY_API_KEY)" },
        ],
        help: "Claude's built-in search runs on Anthropic's servers and cites sources.",
      },
      { key: "maxUses", label: "Max searches per turn", type: "number", min: 1, max: 20, step: 1 },
      { key: "maxResults", label: "Results per search (Tavily)", type: "number", min: 1, max: 10, step: 1 },
      {
        key: "allowedDomains",
        label: "Only these domains (optional)",
        type: "text",
        placeholder: "wikipedia.org, arxiv.org",
        help: "Comma-separated. Leave empty to search everything.",
      },
    ],
  },
  {
    id: "http_request",
    label: "HTTP Request",
    summary: "Call any REST API you define.",
    defaultName: "http_request",
    defaultDescription:
      "Call an external HTTP API. Fill in every {{placeholder}} parameter with a value inferred from the conversation.",
    defaultConfig: {
      method: "GET",
      url: "https://api.github.com/users/{{username}}",
      headers: [{ key: "Accept", value: "application/json" }],
      body: "",
      timeoutMs: 15000,
      maxResponseChars: 12000,
    },
    fields: [
      {
        key: "method",
        label: "Method",
        type: "select",
        options: [
          { value: "GET", label: "GET" },
          { value: "POST", label: "POST" },
          { value: "PUT", label: "PUT" },
          { value: "PATCH", label: "PATCH" },
          { value: "DELETE", label: "DELETE" },
        ],
      },
      {
        key: "url",
        label: "URL",
        type: "text",
        monospace: true,
        placeholder: "https://api.example.com/items/{{id}}",
        help: "Use {{name}} placeholders. Each placeholder becomes a parameter Claude fills in.",
      },
      {
        key: "headers",
        label: "Headers",
        type: "keyvalue",
        keyPlaceholder: "Authorization",
        valuePlaceholder: "Bearer _",
        help: "Placeholders work here too. Header values are stored with the agent.",
      },
      {
        key: "body",
        label: "Body (JSON or text)",
        type: "textarea",
        monospace: true,
        rows: 5,
        placeholder: '{ "query": "{{query}}" }',
        help: "Sent for POST/PUT/PATCH. Placeholders are JSON-escaped automatically inside JSON bodies.",
      },
      { key: "timeoutMs", label: "Timeout (ms)", type: "number", min: 1000, max: 60000, step: 1000 },
      {
        key: "maxResponseChars",
        label: "Max response characters",
        type: "number",
        min: 500,
        max: 100000,
        step: 500,
        help: "Longer responses are truncated before Claude sees them.",
      },
    ],
  },
  {
    id: "weather",
    label: "Weather",
    summary: "Current conditions and forecast (Open-Meteo).",
    defaultName: "get_weather",
    defaultDescription:
      "Get the current weather and a daily forecast for a city or place name. " +
      "Returns temperature, feels-like, humidity, wind and conditions.",
    defaultConfig: { units: "celsius", forecastDays: 3 },
    fields: [
      {
        key: "units",
        label: "Units",
        type: "select",
        options: [
          { value: "celsius", label: "Metric (°C, km/h)" },
          { value: "fahrenheit", label: "Imperial (°F, mph)" },
        ],
      },
      { key: "forecastDays", label: "Default forecast days", type: "number", min: 1, max: 14, step: 1 },
    ],
  },
  {
    id: "current_time",
    label: "Date & Time",
    summary: "Current date and time in any timezone.",
    defaultName: "get_current_time",
    defaultDescription:
      "Get the current date and time. Optionally pass an IANA timezone such as 'Asia/Dhaka' or 'America/New_York'.",
    defaultConfig: { defaultTimezone: "UTC" },
    fields: [
      {
        key: "defaultTimezone",
        label: "Default timezone",
        type: "text",
        placeholder: "UTC",
        help: "IANA timezone used when Claude doesn't specify one.",
      },
    ],
  },
];

export function getToolCatalogEntry(id: string) {
  return TOOL_CATALOG.find((tool) => tool.id === id);
}
