import type { Piece } from "./git.js";
import type { Report } from "./types.js";

const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{Z}\s]/gu, "");
export function issues(r: Report, p: Piece[]) {
  const problems = new Set<string>();
  const prompts = new Set<string>(),
    answers = new Set<string>();
  for (const [i, s] of r.steps.entries()) {
    if (!p[s.ref] || s.next.some((n) => !r.steps[n]))
      problems.add("流程图引用无效");
    if (s.next.includes(i)) problems.add("流程节点指向自身");
  }
  for (const q of r.questions) {
    const key = normalize(q.q),
      a = normalize(q.a.text);
    if (!key || !a) problems.add("问答内容为空");
    if (prompts.has(key)) problems.add("问题重复");
    prompts.add(key);
    answers.add(a);
    if (q.unknown && /^(无|没有|none|null|na)$/i.test(normalize(q.unknown)))
      q.unknown = null;
  }
  if (answers.size < Math.ceil(r.questions.length / 2))
    problems.add("答案重复");
  const citations = new Map<string, Set<string>>();
  for (const f of [
    ...r.decisions,
    ...r.impact,
    ...r.risks,
    ...r.questions.map((q) => q.a),
  ]) {
    if (f.refs.some((i) => !p[i])) problems.add("源码引用无效");
    if (!f.refs.length && f.confidence === "已确认") f.confidence = "未知";
    const key = normalize(f.text);
    const states = citations.get(key) ?? new Set<string>();
    states.add(f.confidence);
    citations.set(key, states);
    if (states.has("已确认") && states.has("未知"))
      problems.add("同一结论同时标为已确认与未知");
  }
  // Validate explicit path:line claims against the selected snapshot, not just the array bounds.
  const check = (text: string, refs: number[]) => {
    for (const m of text.matchAll(
      /([\p{L}\p{N}_./-]+\.[a-zA-Z0-9]+):(\d+)(?:[-–](\d+))?/gu,
    )) {
      const start = Number(m[2]),
        end = Number(m[3] ?? m[2]);
      if (
        end < start ||
        !refs.some(
          (i) =>
            p[i] &&
            p[i].file === m[1] &&
            p[i].start <= start &&
            end < p[i].start + p[i].code.split("\n").length,
        )
      )
        problems.add("行号超出引用片段");
    }
  };
  const allRefs = p.map((_, i) => i);
  check(r.summary, allRefs);
  for (const q of r.questions) if (q.unknown) check(q.unknown, q.a.refs);
  for (const s of r.steps) check(s.detail, [s.ref]);
  for (const f of [
    ...r.decisions,
    ...r.impact,
    ...r.risks,
    ...r.questions.map((q) => q.a),
  ])
    check(f.text, f.refs);
  return [...problems];
}

export async function review(
  r: Report,
  p: Piece[],
  focused = true,
): Promise<Report> {
  const problems = issues(r, p);
  if (
    focused &&
    p.length <= 2 &&
    p.some((x) => !x.removed && /\.abort\s*\(/.test(x.code)) &&
    p.some((x) => /\bfetch\s*\(/.test(x.code))
  ) {
    const { traceCancellation } = await import("./cancellation.js");
    const evidence = traceCancellation(p);
    if (evidence) {
      const problem = evidence.check(r);
      if (problem) problems.push(problem);
      if (problems.length) {
        const report = evidence.explain();
        const invalid = issues(report, p);
        if (invalid.length) throw Error(invalid.join("、"));
        return { ...report, quality: { source: "static", reasons: problems } };
      }
    }
  }
  if (problems.length)
    throw Error(
      "报告未通过质量检查：" + problems.join("、") + "。请重试或更换模型。",
    );
  return r;
}
