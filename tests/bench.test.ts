import { expect, it, vi, afterEach } from "vitest";
import { cases } from "../src/benchmark/cases";
import { score, summarize } from "../src/benchmark/score";
import { run, input } from "../src/benchmark/runner";
import { compare, html } from "../src/benchmark/report";
import { sample } from "../src/sample";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
const cfg = {
  provider: "openai" as const,
  model: "stub",
  base: "https://example.org/v1",
};
const offline = { mode: "fixture", prompt: "v2" } as const;
const stream = { ...offline, category: "streaming" };
const gold = (c: (typeof cases)[number]) => ({
  claims: c.claims.map((x) => ({
    id: x.id,
    lines: x.lines,
    verdict: x.expected,
    explanation: "quote",
  })),
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("has stable triples with valid reference lines and blind inputs", () => {
  expect(new Set(cases.map((c) => c.id)).size).toBe(30);
  for (const c of cases) {
    const group = cases.filter((x) => x.category === c.category);
    expect(group).toHaveLength(3);
    expect(new Set(group.map((x) => x.question)).size).toBe(1);
    expect(new Set(group.map((x) => x.after)).size).toBe(3);
    for (const x of c.claims) {
      expect(x.lines.length === 0).toBe(x.expected === "unknown");
      expect(
        x.lines.every((n) => n > 0 && n <= c.after.split("\n").length),
      ).toBe(true);
    }
    expect(JSON.stringify(input(c))).not.toMatch(/"expected"|"lines"/);
    expect(score(c, gold(c)).errors).toEqual([]);
  }
  expect(Object.values(summarize(cases.map((c) => score(c, gold(c)))))).toEqual(
    [100, 100, 100, 100, 100],
  );
});
it("does not credit missing, duplicate, fabricated or unsupported statements", () => {
  const c = cases[0],
    a = gold(c);
  a.claims.push(a.claims[0], { ...a.claims[0], id: "bogus" });
  a.claims.splice(1, 1);
  const { errors } = score(c, a);
  expect(errors.join(" ")).toMatch(/duplicate/);
  expect(errors.join(" ")).toMatch(/missing/);
  expect(errors.join(" ")).toMatch(/bogus/);
  expect(score(c, gold(c), "unrelated").totals.coverage).toEqual([0, 4]);
});
it("keeps the offline abstention baseline separate from replayed mistakes", async () => {
  vi.stubGlobal("fetch", vi.fn());
  const r = await run(stream, cfg);
  expect(r.metrics).toEqual({
    facts: 0,
    uncertainty: 100,
    coverage: 100,
    citations: 0,
    change: 0,
  });
  const b = await run(
    { ...stream, mode: "replay", file: "benchmark/streaming-replay.json" },
    cfg,
  );
  expect(b.rows.map((x) => x.errors.length)).toEqual([2, 1, 0]);
  expect(b.contrast.passed).toEqual(["streaming/c1"]);
  expect(r.contrast.missed).toEqual(["streaming/c1"]);
  expect(b.metrics.uncertainty).toBe(75);
  expect(compare(b, b).regressions).toEqual([]);
  expect(() => compare(r, b)).toThrow();
  expect(fetch).not.toHaveBeenCalled();
  b.rows[0].errors.push("<img onerror=alert(1)>");
  expect(html(b)).not.toContain("<img");
});
it("runs the real provider adapter against synthetic answers and keeps the rubric private", async () => {
  vi.stubEnv("AFTERCODE_API_KEY", "test");
  let n = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_, o) => {
      const msg = JSON.parse(o.body).messages[0].content;
      expect(msg).not.toContain('"expected"');
      return Response.json({
        choices: [{ message: { content: JSON.stringify(gold(cases[n++])) } }],
      });
    }),
  );
  const r = await run({ ...stream, mode: "model" }, cfg);
  expect(r.metrics.citations).toBe(100);
  expect(n).toBe(3);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({}, { status: 429 })),
  );
  const partial = await run({ ...stream, mode: "model" }, cfg);
  expect(partial.complete).toBe(false);
  expect(partial.rows.length).toBe(1);
  expect(() => compare(r, partial)).toThrow();
});
it("extracts report statements without exposing patches, and scores quotes separately from readability", async () => {
  vi.stubEnv("AFTERCODE_API_KEY", "test");
  let step = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_, o) => {
      const msg = JSON.parse(o.body).messages[0].content;
      const phase = step++ % 3;
      if (phase === 1) expect(msg).not.toContain("model.stream(");
      const result = [
        {
          ...sample.report,
          steps: [{ name: "step", detail: "quote", ref: 0, next: [] }],
          risks: [],
          decisions: [],
          impact: [],
          questions: sample.report!.questions.map((q) => ({
            ...q,
            a: { ...q.a, refs: [0] },
          })),
        },
        gold(cases[Math.floor((step - 1) / 3)]),
        { readability: 4, reason: "ok" },
      ][phase];
      return Response.json({
        choices: [{ message: { content: JSON.stringify(result) } }],
      });
    }),
  );
  const r = await run({ ...stream, mode: "report", judge: true }, cfg);
  expect(r.complete).toBe(true);
  expect(r.metrics.citations).toBeNull();
  expect(r.rows[0].review?.readability).toBe(4);
  expect(step).toBe(9);
});
it("blocks accidental live calls before accessing a model", () => {
  expect(() =>
    execFileSync(
      process.execPath,
      ["dist/cli.js", "bench", "run", "--mode", "model"],
      {
        env: {
          ...process.env,
          AFTERCODE_HOME: mkdtempSync(join(tmpdir(), "bench-")),
        },
        stdio: "pipe",
      },
    ),
  ).toThrow(/--live/);
});
