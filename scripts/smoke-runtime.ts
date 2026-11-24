/**
 * Runtime smoke test with a scripted fake Claude client (no API key or network
 * needed for the model; the calculator tool runs for real).
 *
 *   pnpm test:runtime
 *
 * It compiles real templates into LangGraph, runs them, and checks that tool
 * calls, routing, streaming events and memory all behave.
 */
import assert from "node:assert/strict";
import Anthropic from "@anthropic-ai/sdk";
import { getTemplate } from "@/lib/agents/templates";
import type { RunEvent } from "@/lib/runtime/events";
import { InMemoryMemoryStore } from "@/lib/runtime/memory";
import { createRunRecorder } from "@/lib/runs/steps";
import { runAgentGraph, type RunResult } from "@/lib/runtime/run";
import { applyRunEvent, EMPTY_REPLY_CONTENT, emptyTranscript, FAILED_RUN_CONTENT } from "@/lib/runtime/transcript";
import { calculatorTool } from "@/lib/tools/server/calculator";
import type { ClientTool } from "@/lib/tools/server";

type Msg = Anthropic.Beta.BetaMessage;
type Block = Anthropic.Beta.BetaContentBlock;

function message(content: Block[], stop_reason: Msg["stop_reason"]): Msg {
  return {
    id: `msg_${Math.random().toString(36).slice(2)}`,
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 } as Msg["usage"],
  } as Msg;
}

const text = (t: string): Block => ({ type: "text", text: t, citations: null }) as Block;
const toolUse = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input }) as Block;

/** Turn a final message into the stream events the SDK would yield. */
function eventsFor(msg: Msg): Anthropic.Beta.BetaRawMessageStreamEvent[] {
  const events: Anthropic.Beta.BetaRawMessageStreamEvent[] = [];
  msg.content.forEach((block, index) => {
    if (block.type === "text") {
      events.push({ type: "content_block_start", index, content_block: { ...block, text: "" } } as never);
      for (const word of block.text.split(/(?<= )/)) {
        events.push({ type: "content_block_delta", index, delta: { type: "text_delta", text: word } } as never);
      }
    } else {
      events.push({ type: "content_block_start", index, content_block: block } as never);
    }
    events.push({ type: "content_block_stop", index } as never);
  });
  return events;
}

/** A scripted step that fails mid-stream, after optionally streaming some text. */
type Failure = { failWith: Error; afterText?: string };

function fakeClient(script: (Msg | Failure)[], routerAnswers: string[] = []) {
  const requests: Anthropic.Beta.MessageCreateParams[] = [];
  const client = {
    beta: {
      messages: {
        stream(params: Anthropic.Beta.MessageCreateParams) {
          requests.push(structuredClone(params));
          const next = script.shift();
          if (!next) throw new Error("Fake client ran out of scripted responses");
          if ("failWith" in next) {
            return {
              async *[Symbol.asyncIterator]() {
                if (next.afterText) {
                  yield { type: "content_block_start", index: 0, content_block: { type: "text", text: "", citations: null } };
                  yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: next.afterText } };
                }
                throw next.failWith;
              },
              finalMessage: async () => {
                throw next.failWith;
              },
            };
          }
          return {
            async *[Symbol.asyncIterator]() {
              yield* eventsFor(next);
            },
            finalMessage: async () => next,
          };
        },
        async create(params: Anthropic.Beta.MessageCreateParams) {
          requests.push(structuredClone(params));
          return message([text(routerAnswers.shift() ?? "{}")], "end_turn");
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, requests };
}

async function collect(gen: AsyncGenerator<RunEvent, RunResult>) {
  const events: RunEvent[] = [];
  let step = await gen.next();
  while (!step.done) {
    events.push(step.value);
    step = await gen.next();
  }
  return { events, result: step.value };
}

async function testToolLoopAndMemory() {
  const graph = getTemplate("research-assistant")!.build();
  const memory = new InMemoryMemoryStore();
  const { client, requests } = fakeClient([
    message([toolUse("toolu_1", "calculator", { expression: "12 * (3 + 4)" })], "tool_use"),
    message([text("12 × 7 = **84**.")], "end_turn"),
    message([text("You asked about 12 × 7.")], "end_turn"),
  ]);

  const run1 = await collect(
    runAgentGraph({ graph, input: "What is 12*(3+4)?", conversationId: "c1", history: [], signal: new AbortController().signal, memory, anthropic: client }),
  );
  assert.equal(run1.result.ok, true, JSON.stringify(run1.events.filter((e) => e.type === "error")));
  assert.equal(run1.result.output, "12 × 7 = **84**.");

  const toolEnd = run1.events.find((e) => e.type === "tool_end");
  assert.ok(toolEnd && toolEnd.type === "tool_end" && toolEnd.status === "success");
  assert.deepEqual((toolEnd.output as { result: string }).result, "84");

  const toolStart = run1.events.find((e) => e.type === "tool_start");
  assert.ok(toolStart && toolStart.type === "tool_start" && toolStart.toolNodeId === "calculator");

  // Second request carries the tool_result; tools include web search (server) + calculator (client).
  const second = requests[1];
  const lastMsg = second.messages.at(-1)!;
  assert.equal(lastMsg.role, "user");
  assert.ok(Array.isArray(lastMsg.content) && lastMsg.content[0].type === "tool_result");
  assert.ok(second.tools?.some((t) => "type" in t && t.type === "web_search_20260209"));
  assert.equal((second as { fallbacks?: unknown }).fallbacks, "default");

  // Turn 2 in the same conversation: memory supplies the earlier thread.
  const run2 = await collect(
    runAgentGraph({ graph, input: "What did I ask?", conversationId: "c1", history: [], signal: new AbortController().signal, memory, anthropic: client }),
  );
  assert.equal(run2.result.ok, true);
  const third = requests[2];
  assert.equal(third.messages.length, 5, "memory should include the previous turn (user, assistant tool_use, tool_result, assistant, new user)");
  console.log("✓ tool loop, streaming and memory");
}

async function testRouter() {
  const graph = getTemplate("calculator-search")!.build();
  const { client } = fakeClient(
    [
      message([toolUse("toolu_2", "calculator", { expression: "sqrt(144)" })], "tool_use"),
      message([text("√144 = 12")], "end_turn"),
    ],
    [JSON.stringify({ route: "math", reason: "It's arithmetic." })],
  );

  const { events, result } = await collect(
    runAgentGraph({ graph, input: "sqrt of 144?", conversationId: "c2", history: [], signal: new AbortController().signal, memory: new InMemoryMemoryStore(), anthropic: client }),
  );
  assert.equal(result.ok, true, JSON.stringify(events.filter((e) => e.type === "error")));
  const route = events.find((e) => e.type === "route");
  assert.ok(route && route.type === "route" && route.routeId === "math");
  const visited = events.filter((e) => e.type === "node_start").map((e) => (e as { nodeId: string }).nodeId);
  assert.deepEqual(visited, ["router", "math_agent", "math_agent", "end"]);
  assert.equal(result.output, "√144 = 12");
  console.log("✓ LLM router picks a branch");
}

async function testToolLimitAndErrors() {
  const graph = getTemplate("research-assistant")!.build();
  const researcher = graph.nodes.find((n) => n.id === "researcher")!;
  if (researcher.type === "agent") researcher.data.maxToolCalls = 1;
  const { client, requests } = fakeClient([
    message(
      [toolUse("t1", "calculator", { expression: "1/0 + " }), toolUse("t2", "calculator", { expression: "2+2" })],
      "tool_use",
    ),
    message([text("Done.")], "end_turn"),
  ]);
  const { events, result } = await collect(
    runAgentGraph({ graph, input: "x", conversationId: "c3", history: [], signal: new AbortController().signal, memory: new InMemoryMemoryStore(), anthropic: client }),
  );
  assert.equal(result.ok, true);
  const ends = events.filter((e) => e.type === "tool_end");
  assert.equal(ends.length, 2);
  assert.ok(ends.every((e) => e.type === "tool_end" && e.status === "error"), "bad expression + over-limit call both error");
  // After hitting the limit, the next request disables tools.
  assert.deepEqual(requests[1].tool_choice, { type: "none" });
  console.log("✓ max tool calls + tool errors");
}

async function testRecursionLimit() {
  // A router that always loops back to the same agent.
  const graph = getTemplate("calculator-search")!.build();
  graph.settings.recursionLimit = 6;
  graph.edges = graph.edges.map((e) => (e.source === "math_agent" && e.sourceHandle === "out" ? { ...e, target: "router" } : e));
  const answers = Array.from({ length: 10 }, () => JSON.stringify({ route: "math", reason: "loop" }));
  const script = Array.from({ length: 10 }, () => message([text("again")], "end_turn"));
  const { client } = fakeClient(script, answers);
  const { events, result } = await collect(
    runAgentGraph({ graph, input: "loop", conversationId: "c4", history: [], signal: new AbortController().signal, memory: new InMemoryMemoryStore(), anthropic: client }),
  );
  assert.equal(result.ok, false);
  const error = events.find((e) => e.type === "error");
  assert.ok(error && error.type === "error" && /recursion limit/i.test(error.message), JSON.stringify(error));
  console.log("✓ recursion limit stops infinite loops");
}

const signal = () => new AbortController().signal;

/** Every content entry of a request, flattened to "role:type" for easy assertions. */
function blockTypes(request: Anthropic.Beta.MessageCreateParams) {
  return request.messages.flatMap((m) =>
    typeof m.content === "string" ? [`${m.role}:string`] : (m.content ?? []).map((b) => `${m.role}:${b.type}`),
  );
}

function assertNoEmptyTurns(request: Anthropic.Beta.MessageCreateParams) {
  for (const m of request.messages) {
    const empty = typeof m.content === "string" ? !m.content.trim() : !m.content?.length;
    assert.ok(!empty, `empty ${m.role} message sent to the API: ${JSON.stringify(request.messages)}`);
    if (m.role === "assistant" && typeof m.content === "string") {
      assert.ok(![FAILED_RUN_CONTENT, EMPTY_REPLY_CONTENT].includes(m.content), "placeholder replayed as an answer");
    }
  }
}

async function testCalculatorLockdown() {
  const tool = calculatorTool.resolve(
    { label: "Calculator", toolId: "calculator", name: "calculator", description: "Math", config: { precision: 14 } },
    { model: "claude-opus-5-5" },
  ) as ClientTool;
  const calc = async (expression: string) =>
    (await tool.execute({ expression }, { signal: signal() })) as { result: string; note?: string };

  // Normal math keeps working.
  assert.equal((await calc("2 + 3")).result, "5");
  assert.equal((await calc("sum(1:100)")).result, "5050");
  assert.equal((await calc("mean([1, 2, 3, 4])")).result, "2.5");
  assert.match((await calc("5 km to mile")).result, /^3\.10685\d+ miles$/);
  assert.ok((await calc("2^64")).note, "huge integers carry a precision note");

  // Changing the shared instance, building huge matrices or looping forever is refused, fast.
  const started = Date.now();
  for (const expression of [
    'config({number: "BigNumber", precision: 3})',
    "zeros(100000, 100000)",
    "1:1e9",
    "[1:3]",
    "[[1, 2], [3, 4]]",
    "a = 1",
    "f(n) = n <= 0 ? 0 : f(n - 1) + f(n - 1); f(40)",
    "sort([3, 1, 2], zeros)",
    "combinations(1e15, 5e14)",
  ]) {
    await assert.rejects(calc(expression), /Could not evaluate/, expression);
  }
  assert.ok(Date.now() - started < 1000, "hostile expressions are rejected quickly");
  assert.equal((await calc("100000 + 1")).result, "100001", "shared mathjs config is unchanged");
  console.log("✓ calculator lockdown");
}

async function testEmptyReplies() {
  // 1. A refusal with no content is not saved: turn 2 doesn't replay the declined exchange.
  const graph = getTemplate("general-chat")!.build();
  const memory = new InMemoryMemoryStore();
  const { client, requests } = fakeClient([message([], "refusal"), message([text("Hello again.")], "end_turn")]);
  const run1 = await collect(
    runAgentGraph({ graph, input: "turn 1", conversationId: "e1", history: [], signal: signal(), memory, anthropic: client }),
  );
  assert.equal(run1.result.ok, true);
  assert.equal(run1.result.output, "");
  assert.ok(run1.events.some((e) => e.type === "notice" && e.level === "warning"), "refusal notice");
  await collect(
    runAgentGraph({ graph, input: "turn 2", conversationId: "e1", history: [], signal: signal(), memory, anthropic: client }),
  );
  assertNoEmptyTurns(requests[1]);
  assert.deepEqual(blockTypes(requests[1]), ["user:string"], "the declined turn is dropped");

  // 2. Rebuilding from Postgres skips exchanges without a real reply (empty or placeholder).
  const history = [
    { role: "assistant" as const, content: "orphan reply at the start of the window" },
    { role: "user" as const, content: "a" },
    { role: "assistant" as const, content: "" },
    { role: "user" as const, content: "q" },
    { role: "assistant" as const, content: "real answer" },
    { role: "user" as const, content: "b" },
    { role: "assistant" as const, content: FAILED_RUN_CONTENT },
    { role: "user" as const, content: "declined question" },
    { role: "assistant" as const, content: EMPTY_REPLY_CONTENT },
  ];
  const fallback = fakeClient([message([text("ok")], "end_turn")]);
  await collect(
    runAgentGraph({ graph, input: "d", conversationId: "e2", history, signal: signal(), memory: new InMemoryMemoryStore(), anthropic: fallback.client }),
  );
  assertNoEmptyTurns(fallback.requests[0]);
  assert.deepEqual(
    fallback.requests[0].messages.map((m) => `${m.role}:${m.content}`),
    ["user:q", "assistant:real answer", "user:d"],
  );

  // 3. A route that isn't connected ends the run with a notice instead of a silent empty reply.
  const routed = getTemplate("calculator-search")!.build();
  routed.edges = routed.edges.filter((e) => !(e.source === "router" && e.sourceHandle === "default"));
  const router = fakeClient([], [JSON.stringify({ route: "default", reason: "Small talk." })]);
  const deadEnd = await collect(
    runAgentGraph({ graph: routed, input: "hi", conversationId: "e3", history: [], signal: signal(), memory: new InMemoryMemoryStore(), anthropic: router.client }),
  );
  assert.equal(deadEnd.result.ok, true);
  assert.ok(
    deadEnd.events.some((e) => e.type === "notice" && /isn't connected/.test(e.message)),
    JSON.stringify(deadEnd.events),
  );
  console.log("✓ empty replies are never saved or replayed");
}

async function testToolRemoval() {
  const graph = getTemplate("general-chat")!.build();
  const memory = new InMemoryMemoryStore();
  const { client, requests } = fakeClient([
    message([toolUse("t_clock", "get_current_time", { timezone: "UTC" })], "tool_use"),
    message([text("It is noon.")], "end_turn"),
    message([text("Still noon.")], "end_turn"),
  ]);
  await collect(runAgentGraph({ graph, input: "time?", conversationId: "t1", history: [], signal: signal(), memory, anthropic: client }));

  // Detach every tool, then keep chatting in the same conversation.
  const noTools = structuredClone(graph);
  noTools.nodes = noTools.nodes.filter((n) => n.type !== "tool");
  noTools.edges = noTools.edges.filter((e) => e.sourceHandle !== "tools");
  const run = await collect(
    runAgentGraph({ graph: noTools, input: "and now?", conversationId: "t1", history: [], signal: signal(), memory, anthropic: client }),
  );
  assert.equal(run.result.ok, true);
  const request = requests[2];
  assert.equal(request.tools, undefined);
  assert.ok(!blockTypes(request).some((t) => /tool_use|tool_result/.test(t)), JSON.stringify(
    blockTypes(request)));
  assert.ok(JSON.stringify(request.messages).includes("[Called get_current_time"), "tool call is flattened to text");
  console.log("✓ tool blocks become text when an agent's tools are removed");
}

async function testRetriesAndStops() {
  const graph = getTemplate("general-chat")!.build();
  const parseError = () =>
    new Anthropic.AnthropicError("Unable to parse tool parameter JSON from model. Please retry your request. JSON: {");
  // Unparseable tool input before anything was streamed: retried once, transparently.
  const retried = fakeClient([{ failWith: parseError() }, message([text("Fine.")], "end_turn")]);
  const ok = await collect(
    runAgentGraph({ graph, input: "x", conversationId: "r1", history: [], signal: signal(), memory: new InMemoryMemoryStore(), anthropic: retried.client }),
  );
  assert.equal(ok.result.ok, true);
  assert.equal(retried.requests.length, 2);
  // Text already reached the chat: no retry (it would show twice); the error is surfaced instead.
  // (The runtime logs unexpected errors; keep this expected noise out of the test output.)
  const logError = console.error;
  console.error = () => {};
  for (const failWith of [parseError(), new Anthropic.AnthropicError("terminated")]) {
    const once = fakeClient([{ failWith, afterText: "partial answer" }, message([text("Duplicate!")], "end_turn")]);
    const failed = await collect(
      runAgentGraph({ graph, input: "x", conversationId: "r2", history: [], signal: signal(), memory: new InMemoryMemoryStore(), anthropic: once.client }),
    );
    assert.equal(failed.result.ok, false);
    assert.equal(once.requests.length, 1, "no retry after streaming text");
    const error = failed.events.find((e) => e.type === "error");
    assert.ok(error && error.type === "error" && !error.message.includes("{"), JSON.stringify(error));
  }
  console.error = logError;
  // Stop and time limit end the run with a neutral "stopped" event, not an error.
  const stoppedRun = await collect(
    runAgentGraph({ graph, input: "x", conversationId: "s1", history: [], signal: AbortSignal.abort(), memory: new InMemoryMemoryStore(), anthropic: fakeClient([]).client }),
  );
  const stopped = stoppedRun.events.at(-1);
  assert.ok(stopped?.type === "stopped" && stopped.reason === "user", JSON.stringify(stoppedRun.events));
  assert.equal(stoppedRun.result.stopped, true);
  const timedOut = AbortSignal.abort(new DOMException("The operation timed out.", "TimeoutError"));
  const timeoutRun = await collect(
    runAgentGraph({ graph, input: "x", conversationId: "s2", history: [], signal: timedOut, timeoutMs: 5 * 60_000, memory: new InMemoryMemoryStore(), anthropic: fakeClient([]).client }),
  );
  const timeout = timeoutRun.events.at(-1);
  assert.ok(timeout?.type === "stopped" && timeout.reason === "timeout" && /Timed out after 5 minutes/.test(timeout.message));

  // A tool still running when the run stops ends as "stopped" in the transcript.
  let transcript = emptyTranscript();
  transcript = applyRunEvent(transcript, { type: "tool_start", callId: "c1", agentNodeId: "a", toolNodeId: null, toolName: "calculator", input: {}, server: false });
  transcript = applyRunEvent(transcript, { type: "stopped", reason: "user", message: "Stopped." });
  assert.ok(transcript.parts[0].kind === "tool" && transcript.parts[0].status === "stopped");
  assert.ok(transcript.parts[1].kind === "notice" && transcript.parts[1].level === "info");
  console.log("✓ retries, stop and timeout");
}

async function testRunRecorder() {
  const graph = getTemplate("calculator-search")!.build();
  const { client } = fakeClient(
    [message([toolUse("toolu_r1", "calculator", { expression: "6 * 7" })], "tool_use"), message([text("6 × 7 = 42")], "end_turn")],
    [JSON.stringify({ route: "math", reason: "Arithmetic." })],
  );
  let clock = 0;
  const recorder = createRunRecorder(0, () => (clock += 5));
  const { events, result } = await collect(
    runAgentGraph({ graph, input: "6*7?", conversationId: "rec", history: [], signal: new AbortController().signal, memory: new InMemoryMemoryStore(), anthropic: client }),
  );
  for (const event of events) recorder.add(event);
  const record = recorder.finish();
  assert.equal(result.ok, true);

  // Router, then the math agent (its tool loop is one step), then the End node.
  assert.deepEqual(
    record.steps.map((s) => `${s.nodeType}:${s.nodeId}`),
    ["router:router", "agent:math_agent", "end:end"],
  );
  const [router, agent] = record.steps;
  assert.ok(router.route?.label, "the router step records the chosen route");
  // The router's classifier call is billed too: every scripted message reports 10 in / 5 out.
  assert.deepEqual([router.inputTokens, router.outputTokens], [10, 5], "the router step records its own tokens");
  assert.deepEqual([record.inputTokens, record.outputTokens], [30, 15], "the run's totals include the router's call");
  assert.equal(agent.tools.length, 1);
  assert.equal(agent.tools[0].name, "calculator");
  assert.equal(agent.tools[0].status, "success");
  assert.equal(agent.output, "6 × 7 = 42");
  assert.ok(record.steps.every((s) => s.status === "success" && s.durationMs !== null && s.durationMs >= 0));

  // Stop ends running steps and tools as "stopped"; huge tool payloads are capped.
  const stopped = createRunRecorder(0, () => 1);
  stopped.add({ type: "node_start", nodeId: "a", nodeType: "agent", label: "A" });
  stopped.add({ type: "tool_start", callId: "t", agentNodeId: "a", toolNodeId: null, toolName: "http", input: { big: "x".repeat(50_000) }, server: false });
  stopped.add({ type: "stopped", reason: "user", message: "Stopped." });
  const s = stopped.finish();
  assert.equal(s.stopped, "user");
  assert.equal(s.steps[0].status, "stopped");
  assert.equal(s.steps[0].tools[0].status, "stopped");
  assert.deepEqual(Object.keys(s.steps[0].tools[0].input as object), ["truncated", "preview"]);

  // The model fails mid-run: the router step still succeeded, the agent step and the run fail.
  const logError = console.error;
  console.error = () => {}; // the runtime logs unexpected errors; this one is expected
  try {
    const failing = fakeClient(
      [{ failWith: new Anthropic.AnthropicError("terminated"), afterText: "Partial" }],
      [JSON.stringify({ route: "math", reason: "Arithmetic." })],
    );
    const failedRun = await collect(
      runAgentGraph({ graph, input: "6*7?", conversationId: "rec-fail", history: [], signal: new AbortController().signal, memory: new InMemoryMemoryStore(), anthropic: failing.client }),
    );
    const failedRecorder = createRunRecorder(0, () => 1);
    for (const event of failedRun.events) failedRecorder.add(event);
    const f = failedRecorder.finish();
    assert.equal(failedRun.result.ok, false);
    assert.ok(f.error, "the record keeps the error message");
    assert.deepEqual(
      f.steps.map((step) => `${step.nodeId}:${step.status}`),
      ["router:success", "math_agent:error"],
    );
  } finally {
    console.error = logError;
  }
  console.log("✓ run recorder");
}

async function main() {
  await testToolLoopAndMemory();
  await testRouter();
  await testToolLimitAndErrors();
  await testRecursionLimit();
  await testCalculatorLockdown();
  await testEmptyReplies();
  await testToolRemoval();
  await testRetriesAndStops();
  await testRunRecorder();
  console.log("\nAll runtime smoke tests passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
