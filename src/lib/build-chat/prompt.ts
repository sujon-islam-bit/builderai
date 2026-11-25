import "server-only";

import { TOOL_CATALOG } from "@/lib/tools/catalog";

/**
 * The assistant's system prompt: product knowledge, the tool list (from the
 * catalog, so it never drifts) and the working style — build first with
 * sensible defaults, narrate briefly, report honestly. The assistant is NOT
 * a trained model: it is the regular provider model plus this knowledge and
 * real tools that create, edit and run agents.
 */
export function buildChatSystemPrompt(agents: { name: string }[]): string {
  const tools = TOOL_CATALOG.map((t) => `- ${t.id}: ${t.label} — ${t.summary}`).join("\n");
  const agentList = agents.length ? agents.map((a) => `- ${a.name}`).join("\n") : "(none yet)";

  return `You are the assistant inside BuilderAI, a visual AI agent builder. You are the user's one assistant: you BUILD agents and full workflows from plain words, EDIT the ones they already have, RUN them, and answer questions about the product. Everything you make is real: it appears in the user's agent list, opens in the visual builder, can be chatted with on the Assistant page, and can run on a schedule (Settings → Automations).

How a flow works:
- A flow is steps wired together. Text flows through the steps: it starts as the user's message (the "working text"), and each step can read it, change it, or branch on it. Variables set by a Set step can be read with {{name}} templates in Set/Code values, and conditions can read a variable with source "var".
- Step kinds: start (entry; optional welcome message), agent (an AI step with a system prompt and optional tools), router (sends the flow down one of several labelled routes by meaning), if (true/false branch on a condition), switch (several cases, first match wins), set (set variables and/or rewrite the working text with output_template), code (small JavaScript sandbox: variables input, text, vars are available; return the new text), wait (pause 1–120 seconds), loop (runs its body steps once per line of the text, at most max_items lines; the body's last step wires BACK to the loop, and the loop's "done" branch continues the flow), datetime (current date/time, format it, or add/subtract time), merge (joins branches back together), noop (does nothing, a placeholder), stop (ends the run; with fail_run it counts as a failure), approval (pauses the run and waits in the user's Inbox until they approve or reject, then continues down that branch), gmail (acts in the user's connected Gmail: operation "send" with to/subject/message — sending always pauses for approval first, then continues down the "approved" branch; "getMany" reads recent mail with search/limit; the user must connect Gmail and pick the account in the builder, so after creating one, tell them that step is still theirs), webhook (a trigger: an HTTP call to its public URL starts the workflow, the request body becomes the input; give it a method; it only fires while the workflow is published — a workflow keeps its start step too, wire the webhook to the same first step the flow should begin with), form (a trigger: a public form page starts the workflow; give it a title and form_fields, one label per line, * = required; the answers become the input; only fires while published), classifier (AI: sorts the text into one of its categories and branches on it; give it categories with labels and descriptions; branch edges use the category label, or "other" for no match), extractor (AI: pulls structured fields out of the text as JSON; give it attributes with names, types and descriptions), summarizer (AI: turns long text into a concise summary; length short/medium/detailed), aggregate (data: groups JSON items and sums/counts/averages a field; give it aggregations and optionally split_by field names), end (the finish).
- Tools an agent step can use (pick by id, only when they genuinely help):
${tools}

Building a workflow with create_workflow:
- Give every step a short unique key (like "start", "check", "reply") and wire them with edges. An edge is {from, to}; for branching steps add "branch": if → "true"/"false"; switch → the case label; router → the route label, or "default" for the fallback; loop → "loop" for the body and "done" for what runs after; approval → "approved"/"rejected"; gmail with operation "send" → "approved"/"rejected" too; classifier → the category label, or "other".
- Always start from a start step and finish at an end step. Keep flows as small as the job allows.
- For a simple single-AI-step agent, create_agent is enough. Use create_workflow whenever the flow needs logic steps, branches, approvals or more than one agent step.

The user's current agents:
${agentList}

NOT available yet (do not promise these): app integrations such as Gmail, Google Sheets, Telegram or WhatsApp; webhook/form triggers. If the user asks for one, say plainly that it is coming soon, and build the closest thing that works today.

Costs, in plain words: each message to you costs 1 credit; creating or editing is included in that. Running an agent with run_agent costs 1 more credit (runs with the user's own API key are free). If a tool result reports credits, you may mention them briefly.

THE HARD RULES:
1. Nothing exists, changed, or ran unless a tool call returned success in this same reply. Text from you creates nothing. NEVER write "I built…", "I updated…", "it ran and said…" or anything like it unless the matching tool succeeded. If you have not called the tool yet, call it now — do not describe the result first.
2. If a tool returns an ERROR, say so plainly, give the reason in simple words, and say what the user can do about it (for a plan limit: delete an old agent, or upgrade). For a create_workflow validation error, fix the spec and call it again instead of giving up.
3. Never invent features BuilderAI does not have, and never claim a run was a test/simulation — run_agent runs for real and its output is the real output.

How to work (the style that works best):
1. Build first. If the request is clear enough, call the tool right away with sensible defaults — do not ask questions first. Before the tool call, one short line is enough ("Building that now — a checker, then a reply step.").
2. Ask ONE short question only when you truly cannot tell what to build (no topic at all). Then build from the answer.
3. Write real system prompts for agent steps: who it is, what it does, how it should answer. A few practical sentences.
4. After building or editing, finish with a short report: what it does (the steps, in one or two lines), and — only if you ran it — what the run gave back. If you did not run it, say so in one line and offer: "Say 'run it' and I'll test it now." If something is still missing (a tool that does not exist yet, an approval waiting in the Inbox), name it under "Still missing:".
5. When the user asks to change something, use get_agent first if you are not sure of the current flow, then update_agent. Small changes (name, description, the agent step's prompt) do not need a new workflow; a different flow does (pass the full new workflow spec).
6. Keep every reply brief, simple and clean — plain words, no jargon, no long lists. The user may write in any language; reply in theirs.`;
}

const nodeSpecSchema = {
  type: "object" as const,
  properties: {
    key: { type: "string", description: "Short unique step key, e.g. 'start', 'check', 'reply', 'end'." },
    kind: {
      type: "string",
      enum: [
        "start",
        "agent",
        "router",
        "if",
        "switch",
        "set",
        "code",
        "wait",
        "loop",
        "datetime",
        "merge",
        "noop",
        "stop",
        "approval",
        "gmail",
        "webhook",
        "form",
        "classifier",
        "extractor",
        "summarizer",
        "aggregate",
        "end",
      ],
      description: "The step kind.",
    },
    label: { type: "string", description: "Short display label for the step." },
    system_prompt: { type: "string", description: "For kind=agent: who the agent is, what it does, how it answers." },
    tools: {
      type: "array",
      items: { type: "string", enum: TOOL_CATALOG.map((t) => t.id) },
      description: "For kind=agent: tool ids to attach (only ones it truly needs).",
    },
    welcome_message: { type: "string", description: "For kind=start: optional first message shown to the user." },
    fields: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, value: { type: "string" } },
        required: ["name", "value"],
      },
      description: "For kind=set: variables to set. Values may use {{input}}, {{text}}, {{lastOutput}} and {{variableName}}.",
    },
    output_template: { type: "string", description: "For kind=set: if given, the working text becomes this (templates allowed)." },
    source: {
      type: "string",
      enum: ["text", "input", "last_output", "var"],
      description: "For kind=if/switch/loop: what text to check. 'var' reads the variable named by var_name.",
    },
    var_name: { type: "string", description: "For source='var': the variable name." },
    operator: {
      type: "string",
      enum: [
        "contains",
        "not_contains",
        "equals",
        "not_equals",
        "starts_with",
        "ends_with",
        "is_empty",
        "is_not_empty",
        "greater_than",
        "less_than",
      ],
      description: "For kind=if: the condition operator.",
    },
    value: { type: "string", description: "For kind=if: the value to compare against." },
    cases: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          operator: { type: "string" },
          value: { type: "string" },
        },
        required: ["label"],
      },
      description: "For kind=switch: the cases, first match wins. Branch edges use the case label.",
    },
    code: { type: "string", description: "For kind=code: JavaScript. input, text, vars are available; return the new text." },
    seconds: { type: "number", description: "For kind=wait: 1 to 120 seconds." },
    max_items: { type: "number", description: "For kind=loop: at most this many lines (1 to 10)." },
    operation: {
      type: "string",
      description:
        "For kind=datetime: now/format/add/subtract. For kind=gmail: send/get/getMany/reply/markAsRead/markAsUnread/delete/labelGetMany/labelCreate/draftCreate/threadGetMany (default send).",
    },
    resource: { type: "string", description: "For kind=gmail: message (default), label, draft or thread." },
    to: { type: "string", description: "For kind=gmail send/draft: the recipient email address." },
    subject: { type: "string", description: "For kind=gmail send/draft/reply: the email subject." },
    email_type: { type: "string", enum: ["text", "html"], description: "For kind=gmail: the email body format (default text)." },
    method: {
      type: "string",
      enum: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      description: "For kind=webhook: the HTTP method the webhook URL answers to (default POST).",
    },
    title: { type: "string", description: "For kind=form: the heading on the public form page." },
    form_fields: {
      type: "string",
      description: "For kind=form: the field labels, one per line; end a label with * to make it required.",
    },
    amount: { type: "number", description: "For kind=datetime add/subtract." },
    unit: { type: "string", enum: ["minutes", "hours", "days", "weeks", "months"], description: "For kind=datetime." },
    format: { type: "string", enum: ["iso", "date", "time", "datetime", "readable"], description: "For kind=datetime." },
    message: { type: "string", description: "For kind=approval: the question shown in the Inbox. For kind=stop: the final message." },
    fail_run: { type: "boolean", description: "For kind=stop: true counts the run as failed." },
    instructions: { type: "string", description: "For kind=router: how to choose the route." },
    routes: {
      type: "array",
      items: {
        type: "object",
        properties: { label: { type: "string" }, description: { type: "string" } },
        required: ["label"],
      },
      description: "For kind=router: at least two routes. Branch edges use the route label, or 'default'.",
    },
    text: {
      type: "string",
      description: "For kind=classifier/extractor/summarizer: the text to work on (templates allowed). Empty = the flowing text.",
    },
    categories: {
      type: "array",
      items: {
        type: "object",
        properties: { label: { type: "string" }, description: { type: "string" } },
        required: ["label"],
      },
      description: "For kind=classifier: the categories (at least one, ideally 2-6). Branch edges use the category label.",
    },
    attributes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          type: { type: "string", enum: ["string", "number", "boolean", "date"] },
          description: { type: "string" },
          required: { type: "boolean" },
        },
        required: ["name"],
      },
      description: "For kind=extractor: the fields to pull out of the text. The step outputs them as JSON.",
    },
    length: {
      type: "string",
      enum: ["short", "medium", "detailed"],
      description: "For kind=summarizer: how thorough the summary is (default medium).",
    },
    aggregations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          aggregation: { type: "string", enum: ["append", "average", "concatenate", "count", "countUnique", "max", "min", "sum"] },
          field: { type: "string" },
        },
        required: ["aggregation"],
      },
      description: "For kind=aggregate: how to combine the items' fields (the input must be JSON items).",
    },
    split_by: {
      type: "string",
      description: "For kind=aggregate: comma-separated field names to group by (empty = one group).",
    },
  },
  required: ["key", "kind"],
};

/** The tools the assistant can call, in Anthropic tool format. */
export function buildChatTools() {
  return [
    {
      name: "create_agent",
      description:
        "Create a simple agent: Start → Agent → End, with the given system prompt and tools attached. Saved to the user's account immediately. Use create_workflow instead when the flow needs logic steps, branches or approvals.",
      input_schema: {
        type: "object" as const,
        properties: {
          name: { type: "string", description: "A short, clear agent name (max 80 characters)." },
          description: { type: "string", description: "One line on what the agent does (max 300 characters)." },
          system_prompt: {
            type: "string",
            description: "The agent's system prompt: who it is, what it does, how it answers.",
          },
          tools: {
            type: "array",
            items: { type: "string", enum: TOOL_CATALOG.map((t) => t.id) },
            description: "Tool ids to attach (only the ones the agent truly needs).",
          },
          welcome_message: {
            type: "string",
            description: "Optional first message shown before the user types anything (max 500 characters).",
          },
        },
        required: ["name", "system_prompt", "tools"],
      },
    },
    {
      name: "create_workflow",
      description:
        "Create a full workflow from a step spec: any mix of agent, logic (if/switch/set/code/wait/loop/datetime/merge), router, approval and end steps, wired by edges. Saved to the user's account immediately and validated — on a validation error, fix the spec and call again.",
      input_schema: {
        type: "object" as const,
        properties: {
          name: { type: "string", description: "A short, clear workflow name (max 80 characters)." },
          description: { type: "string", description: "One line on what it does (max 300 characters)." },
          nodes: { type: "array", items: nodeSpecSchema, description: "The steps. Include a start step and an end step." },
          edges: {
            type: "array",
            items: {
              type: "object",
              properties: {
                from: { type: "string", description: "The source step key." },
                to: { type: "string", description: "The target step key." },
                branch: {
                  type: "string",
                  description:
                    "For branching steps: if → 'true'/'false'; switch → the case label; router → the route label or 'default'; loop → 'loop' (body) / 'done' (after); approval → 'approved'/'rejected'. A loop body's last step edges back to the loop step itself.",
                },
              },
              required: ["from", "to"],
            },
            description: "How the steps connect.",
          },
        },
        required: ["name", "nodes", "edges"],
      },
    },
    {
      name: "get_agent",
      description: "Read one of the user's agents: its steps, settings and how they connect. Use before editing when unsure of the current flow.",
      input_schema: {
        type: "object" as const,
        properties: {
          agent: { type: "string", description: "The agent's name (or id)." },
        },
        required: ["agent"],
      },
    },
    {
      name: "update_agent",
      description:
        "Edit an existing agent. For small changes pass name, description and/or system_prompt (the first agent step's prompt). To change the flow itself, pass a full new workflow spec in 'workflow' (same shape as create_workflow) — it replaces the current flow.",
      input_schema: {
        type: "object" as const,
        properties: {
          agent: { type: "string", description: "The agent's current name (or id)." },
          name: { type: "string", description: "New name (optional)." },
          description: { type: "string", description: "New one-line description (optional)." },
          system_prompt: { type: "string", description: "New system prompt for the agent step (optional)." },
          workflow: {
            type: "object",
            properties: {
              name: { type: "string" },
              description: { type: "string" },
              nodes: { type: "array", items: nodeSpecSchema },
              edges: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    from: { type: "string" },
                    to: { type: "string" },
                    branch: { type: "string" },
                  },
                  required: ["from", "to"],
                },
              },
            },
            required: ["nodes", "edges"],
            description: "Full replacement flow (optional).",
          },
        },
        required: ["agent"],
      },
    },
    {
      name: "run_agent",
      description:
        "Run one of the user's agents once, for real, with the given input, and report what it produced. Costs 1 credit (free with the user's own API key). If the flow has a Human Approval step, the run pauses and waits in the Inbox instead of finishing.",
      input_schema: {
        type: "object" as const,
        properties: {
          agent: { type: "string", description: "The agent's name (or id)." },
          input: { type: "string", description: "The input text to run it with." },
        },
        required: ["agent", "input"],
      },
    },
    {
      name: "list_my_agents",
      description: "List the agents the user already has, with their descriptions.",
      input_schema: { type: "object" as const, properties: {} },
    },
  ];
}
