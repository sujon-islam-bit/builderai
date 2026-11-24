import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getModelInfo } from "@/lib/agents/models";
import { readTextCapped, safeFetch } from "./safe-fetch";
import { configValue, defineClientTool, type ToolImplementation } from "./types";

interface TavilyResponse {
  answer?: string;
  results?: { title: string; url: string; content?: string; score?: number; published_date?: string }[];
}

/**
 * Web Search with two providers:
 * - `anthropic` (default): Claude's built-in server-side web search. Anthropic
 *   runs the search and returns cited results inside the response, so there's
 *   no extra API key. (Your org must enable web search in the Console.)
 * - `tavily`: a regular client tool that calls the Tavily Search API.
 */
export const webSearchTool: ToolImplementation = {
  id: "web_search",
  resolve(node, { model }) {
    const provider = configValue<string>(node.config, "provider", "anthropic");
    const maxUses = Math.min(20, Math.max(1, configValue(node.config, "maxUses", 5)));
    const maxResults = Math.min(10, Math.max(1, configValue(node.config, "maxResults", 5)));
    const allowedDomains = String(configValue(node.config, "allowedDomains", ""))
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);

    if (provider === "anthropic") {
      // The dynamic-filtering variant needs Opus/Sonnet; other models use the basic one.
      const type = getModelInfo(model).webSearchTool;
      const definition: Anthropic.Beta.BetaWebSearchTool20260209 | Anthropic.Beta.BetaWebSearchTool20250305 = {
        type,
        name: "web_search",
        max_uses: maxUses,
        ...(allowedDomains.length ? { allowed_domains: allowedDomains } : {}),
      };
      return { kind: "server", name: "web_search", definition };
    }

    return defineClientTool({
      name: node.name,
      description: node.description,
      inputSchema: z.object({
        query: z.string().min(1).max(400).describe("The search query"),
      }),
      async run({ query }, { signal }) {
        const apiKey = process.env.TAVILY_API_KEY;
        if (!apiKey) throw new Error("TAVILY_API_KEY is not set on the server.");

        const response = await safeFetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            query,
            max_results: maxResults,
            include_answer: true,
            ...(allowedDomains.length ? { include_domains: allowedDomains } : {}),
          }),
          signal,
          timeoutMs: 20_000,
        });
        if (!response.ok) {
          const { text } = await readTextCapped(response, 2000);
          throw new Error(`Tavily responded with HTTP ${response.status}: ${text}`);
        }
        const { text, truncated } = await readTextCapped(response);
        if (truncated) throw new Error("Tavily sent an unexpectedly large response.");
        const data = JSON.parse(text) as TavilyResponse;

        return {
          query,
          answer: data.answer,
          results: (data.results ?? []).map((r) => ({
            title: r.title,
            url: r.url,
            snippet: (r.content ?? "").slice(0, 800),
            published: r.published_date,
          })),
        };
      },
    });
  },
};
