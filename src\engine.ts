// Pure, deterministic cost engine. Prices are USD per 1M tokens and passed in.
export type Tier = 1 | 2 | 3; // 1 cheapest, 2 good enough, 3 frontier

export interface Model {
  id: string;
  tier: Tier;
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
  batchDiscount?: number; // 0.5 means 50% off
}

export interface Line {
  modelId: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  task: "chat" | "classification" | "summarisation" | "code" | "rag" | "agentic";
  quality: Tier;
  repeatedPct: number; // 0-100
  batchPct: number; // 0-100
}

export const ASSUMPTIONS = {
  cacheHitRate: 0.9,
  easyShare: 0.3, // share of chat/RAG/agentic requests a small model can handle
  committedDiscount: 0.2,
};

interface Part { model: Model; share: number }
export interface Saving { lever: string; amount: number; reason: string }

function partCost(line: Line, p: Part, cache: boolean, batch: boolean): number {
  const m = p.model;
  const requests = line.requests * p.share;
  let inputPrice = m.input;
  if (cache && m.cacheRead !== undefined) {
    const h = ASSUMPTIONS.cacheHitRate;
    const cached = h * m.cacheRead + (1 - h) * (m.cacheWrite ?? m.input);
    const r = line.repeatedPct / 100;
    inputPrice = Math.min(m.input, r * cached + (1 - r) * m.input);
  }
  const base = (requests * (line.inputTokens * inputPrice + line.outputTokens * m.output)) / 1e6;
  const off = batch ? (line.batchPct / 100) * (m.batchDiscount ?? 0) : 0;
  return base * (1 - off);
}

const cost = (line: Line, parts: Part[], cache = false, batch = false) =>
  parts.reduce((sum, p) => sum + partCost(line, p, cache, batch), 0);

const cheapest = (line: Line, models: Model[], minTier: Tier, fallback: Model) =>
  models
    .filter((m) => m.tier >= minTier)
    .reduce((best, m) => (cost(line, [{ model: m, share: 1 }]) < cost(line, [{ model: best, share: 1 }]) ? m : best), fallback);

// Levers apply in order, each measured on what is left, so nothing is counted twice.
export function analyseLine(line: Line, models: Model[]) {
  const current = models.find((m) => m.id === line.modelId);
  if (!current) throw new Error(`Unknown model: ${line.modelId}`);

  const savings: Saving[] = [];
  let parts: Part[] = [{ model: current, share: 1 }];
  const currentCost = cost(line, parts);
  let running = currentCost;
  const record = (lever: string, next: number, reason: string) => {
    if (running - next <= 1e-9) return false;
    savings.push({ lever, amount: running - next, reason });
    running = next;
    return true;
  };

  // A current model below the required tier is never swapped for an even lower one.
  const target = cheapest(line, models, line.quality, current);
  if (record("downgrade", cost(line, [{ model: target, share: 1 }]), `${target.id} meets the quality tier for less`)) {
    parts = [{ model: target, share: 1 }];
  }

  const routable = ["chat", "rag", "agentic"].includes(line.task) && line.quality > 1;
  if (routable) {
    const main = parts[0].model;
    const small = cheapest(line, models, 1, main);
    const split = [
      { model: main, share: 1 - ASSUMPTIONS.easyShare },
      { model: small, share: ASSUMPTIONS.easyShare },
    ];
    if (record("routing", cost(line, split), `Assumes ${ASSUMPTIONS.easyShare * 100}% easy requests go to ${small.id}`)) {
      parts = split;
    }
  }

  const cache = record("caching", cost(line, parts, true), `${line.repeatedPct}% repeated prefix read from cache`);
  record("batch", cost(line, parts, cache, true), `${line.batchPct}% of requests can wait 24h`);
  record("committed", running * (1 - ASSUMPTIONS.committedDiscount), "Assumes flat 20% off for committed capacity");

  return { currentCost, optimisedCost: running, savings };
}
