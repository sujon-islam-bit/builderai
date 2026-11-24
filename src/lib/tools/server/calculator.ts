import "server-only";
import { all, create, type MathNode, type RangeNode } from "mathjs";
import { z } from "zod";
import { configValue, defineClientTool, ToolInputError, type ToolImplementation } from "./types";

/** Most values a list, range or result may hold, so one expression can't freeze or exhaust the server. */
const MAX_ELEMENTS = 10_000;
/** combinations() and permutations() loop once per item: refuse inputs that would take seconds. */
const MAX_COMBINATORIC_STEPS = 1_000_000;

const LIMITS =
  "Limits: double-precision floating point (about 15 significant digits, so huge integers are rounded); " +
  `no variables or custom functions; flat lists and ranges of up to ${MAX_ELEMENTS.toLocaleString("en-US")} values.`;

/**
 * A private mathjs instance shared by every run on this server.
 *
 * Expressions come from the model (and, indirectly, from users or web pages),
 * so they are untrusted. Two layers keep them in a sandbox:
 * 1. Functions that parse code or change the shared instance (`import`,
 *    `createUnit`, `config`, …) are replaced with stubs that throw, following
 *    the mathjs security guidance.
 * 2. Before evaluating, `checkExpression` walks the parsed expression and only
 *    allows calculator features: numbers, units, operators, an allowlist of
 *    functions, flat lists and bounded ranges. That rules out variables,
 *    custom (possibly recursive) functions, method calls and anything that
 *    builds huge matrices, which mathjs would otherwise do synchronously on
 *    the server's only thread.
 */
const math = create(all, {});
const parseExpression = math.parse.bind(math);
const disabled = () => {
  throw new Error("This function is disabled");
};

math.import(
  {
    import: disabled,
    createUnit: disabled,
    config: disabled,
    evaluate: disabled,
    parse: disabled,
    compile: disabled,
    simplify: disabled,
    derivative: disabled,
    resolve: disabled,
    reviver: disabled,
  },
  { override: true },
);

/** Functions that return a single value: element-wise math, or a reduction of a list. */
const SCALAR_FUNCTIONS = new Set([
  // arithmetic
  "abs", "add", "subtract", "multiply", "divide", "mod", "pow", "sqrt", "cbrt", "nthRoot", "exp", "expm1",
  "log", "log10", "log2", "log1p", "square", "cube", "sign", "round", "floor", "ceil", "fix", "gcd", "lcm", "hypot",
  // trigonometry
  "sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "atan2", "asec", "acsc", "acot",
  "sinh", "cosh", "tanh", "sech", "csch", "coth", "asinh", "acosh", "atanh", "asech", "acsch", "acoth",
  // probability and special functions
  "factorial", "gamma", "lgamma", "erf", "combinations", "permutations",
  // complex numbers and units
  "re", "im", "arg", "conj", "complex", "unit", "to", "number",
  // statistics
  "sum", "prod", "mean", "median", "min", "max", "std", "variance", "mad", "count", "norm",
  // comparison and logic
  "equal", "unequal", "smaller", "smallerEq", "larger", "largerEq", "compare", "and", "or", "not", "xor",
  "isInteger", "isNegative", "isPositive", "isZero", "isNaN",
]);

/** List helpers: their result is never longer than their input. */
// (quantileSeq is left out: many probabilities over a long list takes seconds.)
const LIST_FUNCTIONS = new Set(["sort", "cumsum", "transpose", "cross", "dot", "mode", "flatten", "size"]);

/** A plain number written in the expression (allowing a sign and parentheses), or null. */
function constantNumber(node: MathNode): number | null {
  if (math.isConstantNode(node)) return typeof node.value === "number" ? node.value : null;
  if (math.isParenthesisNode(node)) return constantNumber(node.content);
  if (math.isOperatorNode(node) && node.args.length === 1 && (node.fn === "unaryMinus" || node.fn === "unaryPlus")) {
    const value = constantNumber(node.args[0]);
    return value === null ? null : node.fn === "unaryMinus" ? -value : value;
  }
  return null;
}

function checkRange(node: RangeNode) {
  const start = constantNumber(node.start);
  const end = constantNumber(node.end);
  const step = node.step ? constantNumber(node.step) : 1;
  if (start === null || end === null || step === null) {
    throw new ToolInputError("Ranges need plain number bounds, e.g. 1:100 or 0:0.5:10.");
  }
  const count = Math.floor((end - start) / step) + 1;
  if (step === 0 || !Number.isFinite(count) || count > MAX_ELEMENTS) {
    throw new ToolInputError(`Ranges need a non-zero step and at most ${MAX_ELEMENTS.toLocaleString("en-US")} values.`);
  }
}

/** True when an expression can only produce one value. List items must be like this, so lists stay flat. */
function isScalarExpression(node: MathNode): boolean {
  let scalar = true;
  node.traverse((child) => {
    if (math.isArrayNode(child) || math.isRangeNode(child)) scalar = false;
    if (math.isFunctionNode(child) && !(math.isSymbolNode(child.fn) && SCALAR_FUNCTIONS.has(child.fn.name))) scalar = false;
  });
  return scalar;
}

/** Throws a ToolInputError unless the parsed expression only uses safe calculator features. */
function checkExpression(root: MathNode) {
  root.traverse((node, path, parent) => {
    if (
      math.isConstantNode(node) ||
      math.isOperatorNode(node) ||
      math.isParenthesisNode(node) ||
      math.isConditionalNode(node) ||
      math.isRelationalNode(node) ||
      math.isBlockNode(node)
    ) {
      return;
    }
    if (math.isSymbolNode(node)) {
      // Constants (pi, e) and units (km, deg) are fine. A function name may only be called, never
      // passed as a value, e.g. as the compare callback of sort().
      const isCallee = path === "fn" && parent !== null && math.isFunctionNode(parent);
      if (!isCallee && typeof (math as unknown as Record<string, unknown>)[node.name] === "function") {
        throw new ToolInputError(`"${node.name}" is a function: call it with arguments, e.g. ${node.name}(2).`);
      }
      return;
    }
    if (math.isFunctionNode(node)) {
      const name = math.isSymbolNode(node.fn) ? node.fn.name : null;
      if (!name || !(SCALAR_FUNCTIONS.has(name) || LIST_FUNCTIONS.has(name))) {
        throw new ToolInputError(`${name ? `The function "${name}"` : "This kind of call"} isn't available in this calculator.`);
      }
      return;
    }
    if (math.isArrayNode(node)) {
      // Nested lists would allow matrices, and broadcasting two long lists against each other
      // can produce billions of values.
      if (!node.items.every(isScalarExpression)) {
        throw new ToolInputError("Lists must be flat lists of numbers, e.g. [1, 2, 3].");
      }
      return;
    }
    if (math.isRangeNode(node)) {
      checkRange(node);
      return;
    }
    throw new ToolInputError("Variables, custom functions, indexing and objects aren't supported. Write a single expression.");
  });
}

/** combinations()/permutations() with step caps, passed in through the evaluation scope. */
function guardCombinatorics(name: "combinations" | "permutations") {
  const original = math[name] as (...args: unknown[]) => unknown;
  return (...args: unknown[]) => {
    const [n, k] = args.map(Number);
    const steps = args.length < 2 ? 0 : name === "combinations" ? Math.min(k, n - k) : k;
    if (steps > MAX_COMBINATORIC_STEPS) throw new Error(`${name}() inputs are too large for this calculator.`);
    return original(...args);
  };
}
const guardedCombinations = guardCombinatorics("combinations");
const guardedPermutations = guardCombinatorics("permutations");

function countElements(value: unknown): number {
  if (math.isMatrix(value)) return value.size().reduce((total, n) => total * n, 1);
  if (Array.isArray(value)) return value.length;
  return 1;
}

/** Parse, check and evaluate one expression. Throws a ToolInputError (or a mathjs error) when it can't. */
export function evaluateExpression(expression: string): unknown {
  const node = parseExpression(expression);
  checkExpression(node);
  // A fresh scope per call. FunctionNode looks names up in the scope first, so the guarded versions win.
  const scope = new Map<string, unknown>([
    ["combinations", guardedCombinations],
    ["permutations", guardedPermutations],
  ]);
  const result: unknown = node.compile().evaluate(scope);
  const values = math.isResultSet(result) ? result.entries : [result];
  for (const value of values) {
    if (typeof value === "function") throw new ToolInputError("The expression didn't produce a value.");
    if (countElements(value) > MAX_ELEMENTS) throw new ToolInputError("The result has too many values.");
  }
  return result;
}

/** Tell Claude when a float result isn't trustworthy as an exact answer. */
function precisionNote(result: unknown): string | undefined {
  if (typeof result !== "number") return undefined;
  if (!Number.isFinite(result)) return "Not a finite number: the calculation overflowed, divided by zero or is undefined.";
  if (Math.abs(result) > Number.MAX_SAFE_INTEGER) {
    return "Approximate: floating point keeps about 15-16 significant digits, so large integers are rounded.";
  }
  return undefined;
}

export const calculatorTool: ToolImplementation = {
  id: "calculator",
  resolve(node) {
    const precision = Math.min(64, Math.max(1, configValue(node.config, "precision", 14)));
    return defineClientTool({
      name: node.name,
      description: `${node.description}\n${LIMITS}`,
      inputSchema: z.object({
        expression: z
          .string()
          .min(1)
          .max(1000)
          .describe(
            "A mathjs expression, e.g. '(12.5 * 4) / 3', 'sqrt(2) ^ 3', '15% of 240' as '0.15 * 240', '5 km to mile', 'mean([4, 8, 15])'",
          ),
      }),
      async run({ expression }) {
        let result: unknown;
        try {
          result = evaluateExpression(expression);
        } catch (error) {
          throw new ToolInputError(
            `Could not evaluate "${expression}": ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        const note = precisionNote(result);
        // Plain notation up to 1e15 (mathjs switches to exponents above 1e5 by default).
        const formatted = math.format(result, { precision, lowerExp: -7, upperExp: 15 });
        return { expression, result: formatted, ...(note ? { note } : {}) };
      },
    });
  },
};
