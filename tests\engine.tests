import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseLine, type Line, type Model } from "../src/engine";

// Sample prices for tests only, not real provider prices.
const models: Model[] = [
  { id: "big", tier: 3, input: 10, output: 30, cacheRead: 1, batchDiscount: 0.5 },
  { id: "mid", tier: 2, input: 2, output: 8, cacheRead: 0.2, batchDiscount: 0.5 },
  { id: "small", tier: 1, input: 0.2, output: 0.8 },
];
const line: Line = {
  modelId: "big", requests: 1000, inputTokens: 1000, outputTokens: 500,
  task: "chat", quality: 2, repeatedPct: 50, batchPct: 40,
};

test("current cost is tokens times price", () => {
  assert.equal(analyseLine(line, models).currentCost, 25);
});

test("savings add up exactly, so nothing is double counted", () => {
  const r = analyseLine(line, models);
  const total = r.savings.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(total - (r.currentCost - r.optimisedCost)) < 1e-9);
  assert.ok(r.optimisedCost > 0);
});

test("downgrade respects the quality tier", () => {
  const r = analyseLine(line, models);
  assert.match(r.savings[0].reason, /^mid /);
});

test("classification is never routed", () => {
  const r = analyseLine({ ...line, task: "classification" }, models);
  assert.ok(!r.savings.some((s) => s.lever === "routing"));
});

test("cheapest model with no discounts only gets committed saving", () => {
  const r = analyseLine({ ...line, modelId: "small", quality: 1 }, models);
  assert.deepEqual(r.savings.map((s) => s.lever), ["committed"]);
});
