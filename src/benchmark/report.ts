import { metrics } from "./score.js";

import type { Result } from "./runner.js";

const escape = (s: unknown) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const percent = (v: number | null) => (v === null ? "N/A" : v + "%");
export function compare(a: Result, b: Result) {
  if (
    !a.complete ||
    !b.complete ||
    a.dataset !== b.dataset ||
    a.mode !== b.mode ||
    a.version !== b.version ||
    a.judge !== b.judge
  )
    throw Error(
      "Comparison requires complete runs with matching dataset, mode, rubric and judge settings",
    );
  const regressions = b.rows
    .filter((row, i) => row.errors.some((e) => !a.rows[i].errors.includes(e)))
    .map((r) => r.id);
  return {
    regressions,
    contrast: {
      before: a.contrast.passed.length,
      after: b.contrast.passed.length,
    },
    metrics: metrics.map((key) => {
      const x = a.metrics[key],
        y = b.metrics[key];
      return {
        metric: key,
        before: percent(x),
        after: percent(y),
        delta: x === null || y === null ? null : Number((y - x).toFixed(2)),
      };
    }),
  };
}
export function html(r: Result) {
  const bad = r.rows.filter((row) => row.errors.length).length;
  const notice = {
    fixture:
      "离线对照 · 所有命题固定回答未知，仅验证评分规则，不代表模型表现。",
    replay: "离线回放 · 使用导入的响应。",
    model: "模型评测 · 按参考行集合严格匹配。",
    report:
      "产品评测 · 模型从实际报告抽取结论，原文匹配不保证语义判断准确。片段引用不计行号分。",
  };
  return `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>AfterCode Bench</title>
<style>body{background:#f6f7fb;color:#1b2840;font:15px/1.65 system-ui,sans-serif;max-width:1000px;margin:5vh auto;padding:0 4vw}h1{font-size:34px;letter-spacing:-1.2px;margin:8px 0}b{color:#504ac3}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:12px;margin:28px 0}article,details{background:white;border:1px solid #e0e3ed;border-radius:12px;padding:18px}strong{font-size:24px;display:block}progress{width:100%;accent-color:#564dc9}details{margin:9px 0;overflow-wrap:anywhere}summary{cursor:pointer}small{display:block;color:#50627d}em{font-style:normal;float:right;color:#aa3d25}pre{white-space:pre-wrap;padding:18px;background:#18243b;color:#e1ebff;border-radius:8px;overflow-wrap:anywhere}li{color:#a43324}</style>
<b>AFTERCODE　/　BENCH　01</b><h1>${escape(r.category)} · ${escape(r.model)}</h1>
<small>${escape(r.provider)}　/　${escape(r.prompt)}　/　${escape(r.created)}　/　dataset ${escape(r.dataset)}</small>
<p>${escape(notice[r.mode])}</p>${r.complete ? "" : "<h2>运行未完成，请勿用作基准</h2>"}
<section>${metrics.map((m, i) => `<article>${["已知事实判断", "引用行匹配", "识别未知", "命题覆盖", "理解变更"][i]}<strong>${escape(percent(r.metrics[m]))}</strong><progress max="100" value="${escape(r.metrics[m] ?? 0)}"></progress></article>`).join("")}</section>
<p>对照命题整组正确 <b>${r.contrast.passed.length} / ${r.contrast.passed.length + r.contrast.missed.length}</b> · 同一命题随证据变化时，三次判断都正确才计分。</p>
<h2>案例明细 · ${r.rows.length}/${escape(r.planned)}　${bad} 项需复核</h2>
${r.rows
  .map((row) => {
    const c = r.inputs.find((c) => c.id === row.id)!;
    return `<details><summary><em>${row.errors.length ? row.errors.length + " 项偏差" : "通过"}</em><b>${escape(row.id)}</b>　${escape(c.question)}</summary>
<ul>${row.errors.map((e) => "<li>" + escape(e) + "</li>").join("")}</ul>
修改前<pre>${escape(c.before)}</pre>修改后<pre>${escape(
      c.after
        .split("\n")
        .map((s, i) => i + 1 + "   " + s)
        .join("\n"),
    )}</pre>
${c.claims.map((x) => `<p><b>${escape(x.id)}</b> · ${escape(x.text)} → ${escape(x.expected)} ${escape(x.lines.join(", "))}</p>`).join("")}
${"response" in row ? "<pre>" + escape(JSON.stringify(row.response, null, 2)) + "</pre>" : ""}
${"review" in row && row.review ? "<p>可读性 " + escape(row.review.readability) + "/5 · " + escape(row.review.reason) + "</p>" : ""}
${"report" in row && row.report ? "<pre>" + escape(row.report) + "</pre>" : ""}</details>`;
  })
  .join("")}</html>`;
}
