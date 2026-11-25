/**
 * Shared between the Evaluation block's runtime (server) and its settings
 * panel (client): the standard prompt for AI-judged metrics, written for
 * BuilderAI. The placeholders {expected_answer} and {actual_answer} are
 * replaced before the prompt is sent.
 */
export const DEFAULT_JUDGE_PROMPT = [
  "You are a careful judge scoring an AI answer against a reference answer.",
  "Score from 1 (worst) to 5 (best): 5 = fully correct and complete, 4 = mostly",
  "correct with a minor gap, 3 = partly correct, 2 = mostly wrong, 1 = wrong or",
  "empty. Reply with ONLY a JSON object like {\"score\": 4} — no other text.",
  "",
  "Reference answer: {expected_answer}",
  "",
  "Answer to score: {actual_answer}",
].join("\n");
