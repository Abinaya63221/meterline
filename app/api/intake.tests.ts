import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIntake } from "../src/intake";

const good = { line: { modelId: "openai/gpt-6-luna", requests: 40000, inputTokens: 2000, outputTokens: 300, task: "chat", quality: 2, repeatedPct: 60, batchPct: 0 }, inferred: ["outputTokens"] };
const wrap = (x: unknown) => JSON.stringify({ lines: [x] });

test("valid LLM output is accepted", () => {
  assert.equal(parseIntake(wrap(good))?.[0].line.requests, 40000);
});

test("non-JSON LLM output is rejected", () => {
  assert.equal(parseIntake("Sure! Here is your data"), null);
});

test("unknown model and out-of-range values are rejected", () => {
  assert.equal(parseIntake(wrap({ ...good, line: { ...good.line, modelId: "made-up" } })), null);
  assert.equal(parseIntake(wrap({ ...good, line: { ...good.line, batchPct: 500 } })), null);
});
