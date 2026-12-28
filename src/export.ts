import { title, pieces, type Task } from "./types.js";
export function markdown(t: Task) {
  const r = t.report!;
  const label = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, " ");
  const flow = r.steps.flatMap((s, i) => [
    "s" + i + '["' + label(s.name) + '"]',
    ...s.next.map((n) => "s" + i + " --> s" + n),
  ]);
  const fact = (f: (typeof r.impact)[number]) =>
    "[" +
    f.confidence +
    "] " +
    f.text +
    (f.refs.length ? " " : "") +
    f.refs.map((n) => "[#" + (n + 1) + "](#ref-" + (n + 1) + ")").join(" ");
  const section = (name: string, lines: string[]) =>
    "## " + name + "\n\n" + lines.join("\n\n");
  return [
    "# " + title(t),
    ...(r.quality
      ? [
          "> 模型报告未通过检查（" +
            r.quality.reasons.join("、") +
            "）。以下为源码静态分析，仅覆盖请求取消路径。",
        ]
      : []),
    r.summary,
    t.turns.some((x) => x.limited) ? "注意：变更仅部分收录。" : "",
    section("实现流程", [
      r.before.join(" → "),
      "```mermaid\nflowchart TD\n" + flow.join("\n") + "\n```",
      ...r.steps.map((s) => s.name + " · #" + (s.ref + 1) + " — " + s.detail),
    ]),
    section("设计决策", r.decisions.map(fact)),
    section("影响范围", r.impact.map(fact)),
    section("边界情况", r.risks.map(fact)),
    section(
      "技术问答",
      r.questions.map(
        (q) =>
          "### " +
          q.q +
          "\n\n" +
          fact(q.a) +
          (q.unknown ? "\n\n[未知] " + q.unknown : ""),
      ),
    ),
    section(
      "代码变更与核心源码",
      pieces(t).map(
        (p, i) =>
          "### ref-" +
          (i + 1) +
          "\n\n" +
          p.file +
          ":" +
          p.start +
          "\n\n```diff\n" +
          p.patch.replaceAll("```", "` ` `") +
          "\n```",
      ),
    ),
  ].join("\n\n");
}
