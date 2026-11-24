import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ToolNodeData } from "@/lib/agents/schema";

export interface ToolExecutionContext {
  /** Aborted when the user stops the run or the request disconnects */
  signal: AbortSignal;
}

/**
 * A tool we execute ourselves: Claude returns a `tool_use` block, runtime's
 * tool node calls `execute`, and result goes back as a `tool_result`.
 */
export interface ClientTool {
  kind: "client";
  name: string;
  definition: Anthropic.Beta.BetaTool;
  /** Validates (untrusted) model input, runs tool and returns JSON-serializable output. */
  execute(input: unknown, ctx: ToolExecutionContext): Promise<unknown>;
}

/**
 * A tool Anthropic runs for us — e.g. built-in web_search. The model
 * returns a result inside its response; we never execute it ourselves.
 * (In the next chapters, the agent loop will use the `web_search` server tool.)
 */
export interface ServerTool {
  kind: "server";
  name: string;
  definition: Anthropic.Beta.BetaToolUnion;
}

export type ResolvedTool = ClientTool | ServerTool;

export interface ToolResolveContext {
  /** The model of the agent using the tool (some server tools are model-specific) */
  model: string;
}

/** Every built-in tool implements this. See src/lib/tools/catalog.ts for the UI side. */
export interface ToolImplementation {
  id: string;
  resolve(node: ToolNodeData, ctx: ToolResolveContext): ResolvedTool;
}

/** Thrown for problems Claude can fix by calling the tool differently. */
export class ToolInputError extends Error {}

/**
 * Helper to build a client tool from a Zod schema.
 *
 * - The Zod schema is converted to the JSON Schema Claude sees.
 * - `eager_input_streaming` streams tool arguments as they are generated; the
 *   API then skips its own validation, so we always re-validate with Zod here
 *   before running anything.
 */
export function defineClientTool<Schema extends z.ZodObject>(options: {
  name: string;
  description: string;
  inputSchema: Schema;
  run: (input: z.infer<Schema>, ctx: ToolExecutionContext) => Promise<unknown>;
}): ClientTool {
  const jsonSchema = z.toJSONSchema(options.inputSchema) as Record<string, unknown>;
  delete jsonSchema.$schema;

  return {
    kind: "client",
    name: options.name,
    definition: {
      name: options.name,
      description: options.description,
      input_schema: { ...jsonSchema, type: "object" },
      eager_input_streaming: true,
    },
    async execute(input, ctx) {
      const parsed = options.inputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ToolInputError(`Invalid input: ${z.prettifyError(parsed.error)}`);
      }
      return options.run(parsed.data, ctx);
    },
  };
}

/** Read a typed value from a tool node's free-form config with a fallback. */
export function configValue<T>(config: Record<string, unknown>, key: string, fallback: T): T {
  const value = config[key];
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof fallback === "number") {
    const n = Number(value);
    return (Number.isFinite(n) ? n : fallback) as T;
  }
  return value as T;
}
