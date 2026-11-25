import { defaultAgentData, defaultEndData, defaultStartData, defaultToolData, edge } from "./defaults";
import { DEFAULT_MODEL } from "./models";
import type { AgentGraph } from "./schema";
import { HANDLES } from "./schema";

/**
 * Ready-made agents. "Use template" copies `build()` into a new agent row,
 * so editing an agent never changes the template.
 */
export interface AgentTemplate {
  id: string;
  name: string;
  description: string;
  /** lucide icon key, mapped in src/components/templates/template-icon.tsx */
  icon: "search" | "message" | "git" | "cloud" | "calculator" | "webhook";
  /** Library shelf this template sits on (the Templates page's category pills) */
  category: string;
  tags: string[];
  build: () => AgentGraph;
}

const toolEdge = (agentId: string, toolId: string) => edge(agentId, toolId, HANDLES.tools, HANDLES.in);

export const AGENT_TEMPLATES: AgentTemplate[] = [
  {
    id: "research-assistant",
    name: "Research Assistant",
    description: "Searches the web, checks numbers with a calculator and writes a cited, well-structured answer.",
    category: "Research & writing",
    icon: "search",
    tags: ["Web Search", "Calculator"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 40 },
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 100 }, data: defaultStartData({ welcomeMessage: "What would you like me to research?" }) },
        {
          id: "researcher",
          type: "agent",
          position: { x: 300, y: 120 },
          data: defaultAgentData({
            label: "Researcher",
            effort: "high",
            showThinking: true,
            maxToolCalls: 12,
            maxTokens: 32000,
            systemPrompt: [
              "You are a meticulous research assistant.",
              "",
              "For every question:",
              "1. Work out which facts you need to answer it well.",
              "2. Use the web_search tool to find current, authoritative sources. Search more than once when the first results are thin.",
              "3. Use the calculator tool for any figures you compute.",
              "4. Answer in clear Markdown: a short direct answer first, then supporting detail.",
              "5. Cite your sources inline as [Title](url). If sources disagree or something is uncertain, say so plainly.",
            ].join("\n"),
          }),
        },
        { id: "web_search", type: "tool", position: { x: 220, y: 440 }, data: defaultToolData("web_search") },
        { id: "calculator", type: "tool", position: { x: 500, y: 440 }, data: defaultToolData("calculator") },
        { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
      ],
      edges: [
        edge("start", "researcher"),
        edge("researcher", "end"),
        toolEdge("researcher", "web_search"),
        toolEdge("researcher", "calculator"),
      ],
    }),
  },
  {
    id: "general-chat",
    name: "General Chat Assistant",
    description: "A friendly assistant with memory that remembers the conversation and knows today's date.",
    category: "AI assistants",
    icon: "message",
    tags: ["Memory", "Date & Time"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 25 },
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 180 }, data: defaultStartData({ welcomeMessage: "Hi! How can I help you today?" }) },
        {
          id: "assistant",
          type: "agent",
          position: { x: 300, y: 120 },
          data: defaultAgentData({
            label: "Assistant",
            effort: "low",
            memory: true,
            systemPrompt: [
              "You are a warm, knowledgeable assistant.",
              "Keep answers concise and conversational; use Markdown lists or code blocks only when they help.",
              "Remember details the user shares earlier in the conversation.",
              "Use the get_current_time tool when the user asks about today's date, the time, or anything relative to now.",
            ].join("\n"),
          }),
        },
        { id: "clock", type: "tool", position: { x: 360, y: 440 }, data: defaultToolData("current_time") },
        { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
      ],
      edges: [edge("start", "assistant"), edge("assistant", "end"), toolEdge("assistant", "clock")],
    }),
  },
  {
    id: "pr-reviewer",
    name: "PR / Code Reviewer",
    description: "Paste a GitHub pull request URL (or code). It fetches the diff and returns a prioritized review.",
    category: "Coding",
    icon: "git",
    tags: ["HTTP Request", "GitHub API"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 40 },
      nodes: [
        {
          id: "start",
          type: "start",
          position: { x: 0, y: 180 },
          data: defaultStartData({ welcomeMessage: "Paste a public GitHub PR link (e.g. https://github.com/owner/repo/pull/123) or some code to review." }),
        },
        {
          id: "reviewer",
          type: "agent",
          position: { x: 300, y: 120 },
          data: defaultAgentData({
            label: "Reviewer",
            effort: "high",
            maxToolCalls: 6,
            maxTokens: 32000,
            memory: true,
            systemPrompt: [
              "You are a senior software engineer doing a careful code review.",
              "",
              "If the user gives a GitHub pull request URL, parse owner, repo and pull number from it,",
              "call get_pull_request for context and get_pull_request_files for the diff.",
              "If the user pastes code, review it directly.",
              "",
              "Focus on correctness bugs, security issues, performance problems and unclear code — not style nitpicks a linter would catch.",
              "",
              "Format the review as:",
              "## Summary — one paragraph on what the change does and your overall verdict.",
              "## 🔴 Must fix — bugs or risks, each with `file:line`, why it matters, and a suggested fix.",
              "## 🟡 Should fix — maintainability or edge cases.",
              "## 🟢 Nice to have — optional polish.",
              "Omit empty sections. Quote small code snippets when it helps.",
            ].join("\n"),
          }),
        },
        {
          id: "get_pr",
          type: "tool",
          position: { x: 200, y: 440 },
          data: defaultToolData("http_request", {
            label: "Get PR",
            name: "get_pull_request",
            description:
              "Fetch a GitHub pull request's title, description, author and branch info. " +
              "For https://github.com/vercel/next.js/pull/123 use owner=vercel, repo=next.js, pull_number=123.",
            config: {
              method: "GET",
              url: "https://api.github.com/repos/{{owner}}/{{repo}}/pulls/{{pull_number}}",
              headers: [
                { key: "Accept", value: "application/vnd.github+json" },
                { key: "X-GitHub-Api-Version", value: "2022-11-28" },
                { key: "User-Agent", value: "BuilderAI" },
              ],
              body: "",
              timeoutMs: 15000,
              maxResponseChars: 8000,
            },
          }),
        },
        {
          id: "get_pr_files",
          type: "tool",
          position: { x: 480, y: 440 },
          data: defaultToolData("http_request", {
            label: "Get PR Files",
            name: "get_pull_request_files",
            description:
              "Fetch the changed files of a GitHub pull request, including each file's unified diff `patch`. " +
              "Same parameters as get_pull_request.",
            config: {
              method: "GET",
              url: "https://api.github.com/repos/{{owner}}/{{repo}}/pulls/{{pull_number}}/files?per_page=50",
              headers: [
                { key: "Accept", value: "application/vnd.github+json" },
                { key: "X-GitHub-Api-Version", value: "2022-11-28" },
                { key: "User-Agent", value: "BuilderAI" },
              ],
              body: "",
              timeoutMs: 20000,
              maxResponseChars: 60000,
            },
          }),
        },
        { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
      ],
      edges: [
        edge("start", "reviewer"),
        edge("reviewer", "end"),
        toolEdge("reviewer", "get_pr"),
        toolEdge("reviewer", "get_pr_files"),
      ],
    }),
  },
  {
    id: "weather-bot",
    name: "Weather Bot",
    description: "Live conditions and multi-day forecasts for any city, with packing and activity tips.",
    category: "Daily help",
    icon: "cloud",
    tags: ["Weather", "Date & Time"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 25 },
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 180 }, data: defaultStartData({ welcomeMessage: "Ask me about the weather anywhere — e.g. \"Do I need an umbrella in London tomorrow?\"" }) },
        {
          id: "forecaster",
          type: "agent",
          position: { x: 300, y: 120 },
          data: defaultAgentData({
            label: "Forecaster",
            effort: "low",
            systemPrompt: [
              "You are a cheerful weather assistant.",
              "Always call get_weather for the place the user mentions (ask which city if it's unclear).",
              "Lead with a one-line answer to the user's actual question, then give the key numbers.",
              "Add a short practical tip (clothing, umbrella, best time to go outside).",
              "Use get_current_time to interpret words like 'tomorrow' or 'this weekend'.",
            ].join("\n"),
          }),
        },
        { id: "weather", type: "tool", position: { x: 220, y: 440 }, data: defaultToolData("weather") },
        { id: "clock", type: "tool", position: { x: 500, y: 440 }, data: defaultToolData("current_time") },
        { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
      ],
      edges: [
        edge("start", "forecaster"),
        edge("forecaster", "end"),
        toolEdge("forecaster", "weather"),
        toolEdge("forecaster", "clock"),
      ],
    }),
  },
  {
    id: "calculator-search",
    name: "Calculator + Search",
    description: "A router sends math questions to a calculator agent and factual questions to a search agent.",
    category: "AI assistants",
    icon: "calculator",
    tags: ["Router", "Calculator", "Web Search"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 40 },
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 240 }, data: defaultStartData({ welcomeMessage: "Ask a math problem or a factual question." }) },
        {
          id: "router",
          type: "router",
          position: { x: 240, y: 200 },
          data: {
            label: "Math or Research?",
            mode: "llm",
            model: DEFAULT_MODEL,
            input: "user_message",
            instructions: "If a question needs both, choose research.",
            routes: [
              {
                id: "math",
                label: "Math",
                description: "Calculations, equations, unit conversions, percentages or any numeric problem.",
                keywords: ["calculate", "solve", "convert", "%", "+", "*", "sqrt"],
              },
              {
                id: "research",
                label: "Research",
                description: "Questions about facts, people, places, news or anything needing a lookup.",
                keywords: ["who", "what", "when", "where", "latest", "news"],
              },
            ],
          },
        },
        {
          id: "math_agent",
          type: "agent",
          position: { x: 560, y: 40 },
          data: defaultAgentData({
            label: "Math Solver",
            effort: "medium",
            systemPrompt:
              "You solve math problems step by step. Use the calculator tool for every computation, then explain the result briefly.",
          }),
        },
        { id: "calculator", type: "tool", position: { x: 940, y: 40 }, data: defaultToolData("calculator") },
        {
          id: "search_agent",
          type: "agent",
          position: { x: 560, y: 380 },
          data: defaultAgentData({
            label: "Researcher",
            effort: "medium",
            systemPrompt:
              "You answer factual questions using the web_search tool. Give a concise answer and cite sources as [Title](url).",
          }),
        },
        { id: "web_search", type: "tool", position: { x: 940, y: 400 }, data: defaultToolData("web_search", { config: { provider: "anthropic", maxUses: 3, maxResults: 5, allowedDomains: "" } }) },
        { id: "end", type: "end", position: { x: 1240, y: 240 }, data: defaultEndData() },
      ],
      edges: [
        edge("start", "router"),
        edge("router", "math_agent", "math"),
        edge("router", "search_agent", "research"),
        edge("router", "search_agent", HANDLES.defaultRoute),
        edge("math_agent", "end"),
        edge("search_agent", "end"),
        toolEdge("math_agent", "calculator"),
        toolEdge("search_agent", "web_search"),
      ],
    }),
  },
  {
    id: "custom-api",
    name: "Custom API Agent",
    description: "Shows how to wire any REST API as a tool. Ships with the free Open Library API (no key). Swap in your own.",
    category: "APIs & data",
    icon: "webhook",
    tags: ["HTTP Request", "REST API"],
    build: () => ({
      version: 1,
      notes: [],
      settings: { recursionLimit: 30 },
      nodes: [
        { id: "start", type: "start", position: { x: 0, y: 180 }, data: defaultStartData({ welcomeMessage: "Looking for a book? Ask me about any title, author or topic." }) },
        {
          id: "api_agent",
          type: "agent",
          position: { x: 300, y: 120 },
          data: defaultAgentData({
            label: "Book Finder",
            effort: "low",
            systemPrompt: [
              "You help people find books using the search_books tool, which calls the Open Library search API.",
              "Search with a short query (a title, an author, or a topic). Search again with a different query if the results look off.",
              "Answer with a short list: title, author, and first publication year. Never invent books the API didn't return.",
            ].join("\n"),
          }),
        },
        {
          id: "books_api",
          type: "tool",
          position: { x: 360, y: 440 },
          data: defaultToolData("http_request", {
            label: "Open Library",
            name: "search_books",
            description: "Search Open Library for books by title, author or subject. Returns up to 8 matches.",
            config: {
              method: "GET",
              url: "https://openlibrary.org/search.json?q={{query}}&limit=8&fields=title,author_name,first_publish_year,edition_count,subject",
              headers: [{ key: "Accept", value: "application/json" }],
              body: "",
              timeoutMs: 15000,
              maxResponseChars: 8000,
            },
          }),
        },
        { id: "end", type: "end", position: { x: 720, y: 180 }, data: defaultEndData() },
      ],
      edges: [edge("start", "api_agent"), edge("api_agent", "end"), toolEdge("api_agent", "books_api")],
    }),
  },
];

export function getTemplate(id: string): AgentTemplate | undefined {
  return AGENT_TEMPLATES.find((t) => t.id === id);
}
