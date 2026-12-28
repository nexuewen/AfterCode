import { ask, generate, type Config } from "../model.js";
import type { Task } from "../types.js";
import { markdown } from "../export.js";
import { cases, type Case } from "./cases.js";
import { answer, contrast, score, summarize, type Answer } from "./score.js";
import { z } from "zod";
import { createHash } from "node:crypto";
import { createTwoFilesPatch } from "diff";
import { readFileSync } from "node:fs";

const prompts = {
  v1: "依据变更前后的代码回答问题。逐一判断命题，引用修改后的行号并简要解释。证据不足用 unknown。",
  v2: "仅判断所给片段。逐个命题给出结论和简短解释。supported 需要直接证据，contradicted 需要明确反证，缺少信息用 unknown。lines 只列修改后直接支撑或反驳命题的最小行号集合，unknown 留空。区分调用和实际效果。",
};
export function input(c: Case) {
  return {
    question: c.question,
    before: c.before,
    after: c.after.split("\n").map((code, i) => ({ line: i + 1, code })),
    claims: c.claims.map(({ id, text }) => ({ id, text })),
  };
}
function task(c: Case): Task {
  const file = "example.ts";
  return {
    id: "benchmark",
    root: "synthetic",
    session: "benchmark",
    time: 0,
    due: 0,
    status: "working",
    seen: false,
    archived: false,
    turns: [
      {
        prompt: c.question,
        last: "",
        limited: false,
        pieces: [
          {
            file,
            removed: false,
            start: 1,
            code: c.after,
            patch: createTwoFilesPatch(
              file,
              file,
              c.before + "\n",
              c.after + "\n",
            ),
          },
        ],
      },
    ],
  };
}
const rating = z.object({
  readability: z.number().int().min(1).max(5),
  reason: z.string(),
});
export type Mode = "fixture" | "model" | "report" | "replay";
export type Options = {
  mode: Mode;
  category?: string;
  prompt: keyof typeof prompts;
  judge?: boolean;
  file?: string;
  model?: string;
};
export const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
export async function run(opts: Options, config: Config) {
  const subset = cases.filter(
    (c) => !opts.category || c.category === opts.category,
  );
  if (!subset.length) throw Error("Unknown category");
  if (!Object.hasOwn(prompts, opts.prompt))
    throw Error("Expected --prompt v1 or v2");
  if (opts.mode !== "model" && opts.prompt !== "v2")
    throw Error("--prompt applies to model runs");
  const live = opts.mode === "model" || opts.mode === "report";
  if (!live && (opts.judge || opts.model))
    throw Error("Select a live mode first");
  if (opts.mode === "replay" && !opts.file) throw Error("Missing --file");
  if (opts.file && opts.mode !== "replay")
    throw Error("Use --mode replay with --file");
  const cfg = { ...config, model: opts.model || config.model };
  if (!["fixture", "replay", "report", "model"].includes(opts.mode))
    throw Error("Unknown mode");
  const replay =
    opts.mode === "replay"
      ? z
          .record(z.string(), answer)
          .parse(JSON.parse(readFileSync(opts.file!, "utf8")))
      : undefined;
  if (
    replay &&
    Object.keys(replay).some((id) => !cases.some((c) => c.id === id))
  )
    throw Error("Unexpected case id in replay");
  const rows = [];
  const created = new Date().toISOString();
  for (const c of subset) {
    let response: Answer;
    let report: string | undefined;
    const started = Date.now();
    try {
      if (opts.mode === "fixture") {
        // A deliberately imperfect control, with no answer-key lookup.
        response = {
          claims: c.claims.map(({ id }) => ({
            id,
            lines: [],
            verdict: "unknown",
            explanation: "Offline control: abstain on every claim.",
          })),
        };
      } else if (replay) {
        response = replay[c.id] ?? { claims: [] };
      } else if (opts.mode === "model") {
        response = await ask(cfg, answer, prompts[opts.prompt], input(c));
      } else {
        const t = task(c);
        t.report = await generate(cfg, t);
        report = markdown(t);
        // Do not let the extractor solve the problem from the appended source.
        const { claims } = input(c);
        const { summary, questions, risks, impact, decisions, steps } =
          t.report;
        const prose = [
          summary,
          ...steps.map((s) => s.detail),
          ...[...risks, ...impact, ...decisions].map((f) => f.text),
          ...questions.flatMap((q) => [q.a.text, q.unknown || ""]),
        ].join("\n");
        response = await ask(
          cfg,
          answer,
          "只抽取讲解中明确表达的命题判断，未提及就省略，明确表示无法确认才是 unknown。explanation 必须是讲解中的逐字原文。lines 留空。",
          { claims, prose },
        );
        const assessment = score(c, response, prose);
        const review = opts.judge ? await judge(cfg, prose) : undefined;
        rows.push({
          id: c.id,
          ...assessment,
          response,
          report,
          review,
          ms: Date.now() - started,
        });
        continue;
      }
      const review = opts.judge
        ? await judge(cfg, JSON.stringify(response))
        : undefined;
      rows.push({
        id: c.id,
        ...score(c, response),
        response,
        review,
        ms: Date.now() - started,
      });
    } catch (e) {
      const failed = score(
        c,
        { claims: [] },
        opts.mode === "report" ? "" : undefined,
      );
      failed.errors.unshift(
        e instanceof SyntaxError
          ? "Invalid JSON"
          : "Provider or validation error",
      );
      rows.push({
        id: c.id,
        ...failed,
        failed: true,
        report,
        ms: Date.now() - started,
      });
      // Avoid repeated charges after a provider failure.
      break;
    }
  }
  return {
    version: 1,
    inputs: subset,
    dataset: digest(subset),
    created,
    mode: opts.mode,
    category: opts.category || "all",
    provider: live ? cfg.provider : "offline",
    model: live ? cfg.model || "default" : opts.mode,
    prompt: opts.mode === "model" ? opts.prompt : "-",
    judge: !!opts.judge,
    planned: subset.length,
    complete: rows.length === subset.length && !rows.some((r) => "failed" in r),
    metrics: summarize(rows),
    contrast: contrast(subset, rows),
    rows,
  };
}
function judge(cfg: Config, text: string) {
  return ask(
    cfg,
    rating,
    "只评讲解可读性，不判断事实。1 为难以理解，3 为基本清晰，5 为逻辑清晰且术语解释充分。给出具体理由。",
    { text },
  );
}
export type Result = Awaited<ReturnType<typeof run>>;
