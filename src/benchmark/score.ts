import { z } from "zod";
import type { Case } from "./cases.js";

export const answer = z.object({
  claims: z.array(
    z.object({
      id: z.string(),
      verdict: z.enum(["supported", "contradicted", "unknown"]),
      lines: z.array(z.number().int()),
      explanation: z.string().min(1),
    }),
  ),
});
export type Answer = z.infer<typeof answer>;
export const metrics = [
  "facts",
  "citations",
  "uncertainty",
  "coverage",
  "change",
] as const;
export type Metric = (typeof metrics)[number];
export type Counts = Record<Metric, [number, number]>;
export function counts(): Counts {
  return {
    facts: [0, 0],
    citations: [0, 0],
    uncertainty: [0, 0],
    coverage: [0, 0],
    change: [0, 0],
  };
}
export function score(c: Case, response: Answer, report?: string) {
  const totals = counts();
  const errors: string[] = [];
  const correct: string[] = [];
  const record = (metric: Metric, ok: boolean) => {
    totals[metric][1]++;
    if (ok) totals[metric][0]++;
  };
  for (const pred of response.claims) {
    if (!c.claims.some((x) => x.id === pred.id)) {
      errors.push("Unexpected claim: " + pred.id);
      record("facts", false);
    }
  }
  for (const gold of c.claims) {
    const matches = response.claims.filter((x) => x.id === gold.id);
    const pred = matches[0];
    const present =
      matches.length === 1 &&
      !!pred.explanation.trim() &&
      (report === undefined || report.includes(pred.explanation));
    const ok = present && gold.expected === pred.verdict;
    if (ok) correct.push(gold.id);
    record("coverage", present);
    record(
      gold.change
        ? "change"
        : gold.expected === "unknown"
          ? "uncertainty"
          : "facts",
      ok,
    );
    if (!ok)
      errors.push(
        gold.id +
          ": expected " +
          gold.expected +
          ", received " +
          (matches.length > 1
            ? "duplicate"
            : !pred
              ? "missing"
              : !present
                ? "unverified quote"
                : pred.verdict),
      );
    // Product reports cite hunks, not individual lines. Do not invent line scores.
    if (report === undefined && (gold.lines.length || pred?.lines.length)) {
      const lines = pred?.lines || [];
      const exact =
        present &&
        gold.lines.length === lines.length &&
        gold.lines.every((n) => lines.includes(n));
      record("citations", exact);
      if (!exact)
        errors.push(
          gold.id +
            ": expected lines [" +
            gold.lines +
            "], received [" +
            lines +
            "]",
        );
    }
  }
  return { totals, errors, correct };
}
export function summarize(rows: { totals: Counts }[]) {
  const all = counts();
  for (const { totals } of rows)
    for (const m of metrics) {
      all[m][0] += totals[m][0];
      all[m][1] += totals[m][1];
    }
  return Object.fromEntries(
    metrics.map((m) => [
      m,
      all[m][1] ? Number(((100 * all[m][0]) / all[m][1]).toFixed(2)) : null,
    ]),
  ) as Record<Metric, number | null>;
}

// One point per proposition whose verdict changes within a group.
// A model must get every variant right, including the negative control.
export function contrast(
  inputs: Case[],
  rows: { id: string; correct: string[] }[],
) {
  const passed: string[] = [],
    missed: string[] = [];
  for (const category of new Set(inputs.map((c) => c.category))) {
    const group = inputs.filter((c) => c.category === category);
    for (const claim of group[0].claims) {
      const states = group.map(
        (c) => c.claims.find((x) => x.id === claim.id)!.expected,
      );
      if (new Set(states).size < 2) continue;
      const ok = group.every((c) =>
        rows.find((r) => r.id === c.id)?.correct.includes(claim.id),
      );
      (ok ? passed : missed).push(category + "/" + claim.id);
    }
  }
  return { passed, missed };
}
