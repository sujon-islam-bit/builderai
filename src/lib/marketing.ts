export const NAV = [
  { href: "/features", label: "Product" },
  { href: "/ai-agents", label: "AI agents" },
  { href: "/use-cases", label: "Use cases" },
  { href: "/integrations", label: "Integrations" },
  { href: "/workflows", label: "Templates" },
  { href: "/pricing", label: "Pricing" },
  { href: "/enterprise", label: "Enterprise" },
] as const;

export const FOOTER = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/ai-agents", label: "AI agents" },
      { href: "/integrations", label: "Integrations" },
      { href: "/workflows", label: "Templates" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { href: "/use-cases", label: "Use cases" },
      { href: "/case-studies", label: "Example builds" },
      { href: "/enterprise", label: "Enterprise" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Start",
    links: [
      { href: "/signup", label: "Sign up" },
      { href: "/signin", label: "Sign in" },
      { href: "/dashboard", label: "Dashboard" },
    ],
  },
] as const;

export const SITE_PATHS = [
  "/",
  "/features",
  "/ai-agents",
  "/use-cases",
  "/integrations",
  "/workflows",
  "/pricing",
  "/enterprise",
  "/case-studies",
  "/contact",
] as const;

export interface UseCase {
  id: string;
  role: string;
  title: string;
  body: string;
  steps: string[];
  href: string;
}

/** Example builds. These are product walkthroughs, not claimed customers. */
export const USE_CASES: UseCase[] = [
  {
    id: "support",
    role: "Support",
    title: "Route a request, then answer it",
    body: "A router reads the question. Math goes to a calculator agent. Everything else goes to a researcher with web search. The chat shows each tool call as it happens.",
    steps: ["New question", "Router", "Researcher or calculator", "Cited answer"],
    href: "/workflows#calculator-search",
  },
  {
    id: "research",
    role: "Research",
    title: "Search, check the numbers, cite the source",
    body: "One agent node, two tools. Web search finds the source. The calculator checks any figure. The answer comes back in Markdown with links.",
    steps: ["Question", "Researcher", "Web search", "Calculator", "Cited answer"],
    href: "/workflows#research-assistant",
  },
  {
    id: "engineering",
    role: "Engineering",
    title: "Review a pull request from the diff",
    body: "Paste a GitHub pull request URL. An HTTP tool fetches the pull request and the file list. The agent returns a prioritized review. The GitHub token never reaches the browser.",
    steps: ["PR URL", "Reviewer", "GitHub API", "Review notes"],
    href: "/workflows#pr-reviewer",
  },
  {
    id: "operations",
    role: "Operations",
    title: "Answer \"what's it like there, right now?\"",
    body: "A weather tool and a clock sit under one agent. Ask about a city and a day. The forecast and the local time come back in the same reply.",
    steps: ["City and day", "Forecaster", "Weather", "Local time", "Advice"],
    href: "/workflows#weather-bot",
  },
];

export const PILLARS = [
  {
    title: "A canvas you can read",
    body: "Start, Agent, Tool, Router, and End. The graph is JSON. What you see is what runs.",
  },
  {
    title: "Tools with a real runtime",
    body: "Calculator, web search, weather, date and time, and an HTTP tool you point at any API. Each one is one file on the server.",
  },
  {
    title: "A run you can watch",
    body: "Chat while you edit. Tokens stream in. Every tool call shows its input and output on the canvas.",
  },
  {
    title: "Keys stay on the server",
    body: "Claude is called from the server. HTTP tools are SSRF-guarded. The browser never sees the API key.",
  },
] as const;

export const IN_THE_APP = [
  "Drag-and-drop canvas",
  "Claude agent nodes, with effort and a system prompt",
  "Router nodes",
  "Built-in tools and a custom HTTP tool",
  "Templates you can copy",
  "Live streaming chat and tool traces",
  "Saved graphs per account",
] as const;

export const NOT_BUILT = [
  "SSO, SAML, and LDAP",
  "Roles, shared projects, and audit logs",
  "Git sync and separate environments",
  "A catalog of thousands of app nodes",
  "On-prem install and log streaming",
] as const;
