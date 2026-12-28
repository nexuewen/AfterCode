import { Button } from "./button";
import React, { useEffect, useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Layers,
  Sun,
  Moon,
  Download,
  Search,
  GitBranch,
  ChevronRight,
  Clock3,
  CodeXml,
  Workflow,
} from "lucide-react";
import { ReactFlow, Background, Controls, MarkerType } from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { sample } from "../src/sample";
import { pieces, title, type Task, type Report } from "../src/types";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
const highlighter = createHighlighterCore({
  themes: [import("shiki/themes/github-dark.mjs")],
  langs: [
    import("shiki/langs/typescript.mjs"),
    import("shiki/langs/python.mjs"),
    import("shiki/langs/javascript.mjs"),
  ],
  engine: createJavaScriptRegexEngine(),
});
function Source({ text, file }: { text: string; file: string }) {
  const [html, set] = useState("");
  useEffect(() => {
    let ok = true;
    set("");
    highlighter.then((h) => {
      if (ok)
        set(
          h.codeToHtml(text, {
            theme: "github-dark",
            lang: file.endsWith(".py")
              ? "python"
              : /\.tsx?$/.test(file)
                ? "typescript"
                : /\.jsx?$/.test(file)
                  ? "javascript"
                  : "text",
          }),
        );
    });
    return () => {
      ok = false;
    };
  }, [text, file]);
  return html ? (
    <div dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <pre>{text}</pre>
  );
}
function Diagram({
  r,
  onPick,
  active,
}: {
  r: Report;
  onPick: (n: number) => void;
  active: number;
}) {
  const { nodes, edges } = useMemo(() => {
    const g = new dagre.graphlib.Graph()
      .setGraph({ rankdir: "LR", nodesep: 24, ranksep: 58 })
      .setDefaultEdgeLabel(() => ({}));
    r.steps.forEach((s, i) => g.setNode(String(i), { width: 156, height: 56 }));
    const edges = r.steps.flatMap((s, i) =>
      s.next.map((n) => {
        g.setEdge(String(i), String(n));
        return {
          id: i + "-" + n,
          source: String(i),
          target: String(n),
          markerEnd: { type: MarkerType.ArrowClosed },
        };
      }),
    );
    dagre.layout(g);
    return {
      edges,
      nodes: r.steps.map((s, i) => {
        const { x, y } = g.node(String(i));
        return {
          id: String(i),
          position: { x: x - 78, y: y - 28 },
          data: { label: s.name },
          sourcePosition: "right" as any,
          targetPosition: "left" as any,
          className: active === i ? "active" : "",
        };
      }),
    };
  }, [r, active]);
  return (
    <div className="graph">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodeClick={(_, n) => onPick(Number(n.id))}
        nodesDraggable={false}
        nodesConnectable={false}
        fitView
        fitViewOptions={{ maxZoom: 1.15 }}
        zoomOnScroll={false}
      >
        <Background gap={18} color="#9da9c055" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
const labels = [
  "功能概述",
  "实现流程",
  "代码变更",
  "核心源码",
  "设计决策",
  "影响范围",
  "边界情况",
  "技术问答",
];
const status = {
  queued: "待分析",
  working: "分析中",
  held: "等待后续修改",
  failed: "分析失败",
  ready: "已生成",
};
function Heading({ i }: { i: number }) {
  return (
    <h2 id={"s" + i}>
      <em>0{i + 1}</em>
      {labels[i]}
    </h2>
  );
}
function Reader({ t, list, act }: { t: Task; list: Task[]; act: Function }) {
  const [mode, M] = useState(1),
    [step, S] = useState(0),
    [ref, F] = useState(0);
  const r = t.report,
    p = pieces(t),
    src = p[ref] || p[0];
  const jump = (i: number) => {
    M(2);
    F(i);
    setTimeout(() => document.getElementById("s3")?.scrollIntoView(), 50);
  };
  const fact = (f: Report["impact"][number], i: number) => (
    <p key={i}>
      <b className="badge">{f.confidence}</b> {f.text}{" "}
      {f.refs.map((n) => (
        <button key={n} className="link" onClick={() => jump(n)}>
          #{n + 1}
        </button>
      ))}
    </p>
  );
  return (
    <>
      <div className="row">
        <a href="#">
          <ArrowLeft /> 开发手记
        </a>
        {r && (
          <a href={t.id === "sample" ? "/sample.md" : "/api/export/" + t.id}>
            <Download /> 导出 Markdown
          </a>
        )}
      </div>
      <div className="layout">
        <aside>
          {labels.map(
            (s, i) =>
              (mode > 0 || i < 2) && (
                <a
                  key={s}
                  onClick={() =>
                    document.getElementById("s" + i)?.scrollIntoView()
                  }
                >
                  0{i + 1}　{s}
                </a>
              ),
          )}
        </aside>
        <article>
          <small>
            <GitBranch /> {t.root.split(/[\\/]/).pop()}　/　
            {t.id === "sample" ? "示例报告" : status[t.status]}
          </small>
          <h1 id="s0">{title(t)}</h1>
          {t.error && <p>{t.error}</p>}
          {r && (
            <>
              {r.quality && (
                <p className="tip">
                  模型报告未通过检查（{r.quality.reasons.join("、")}
                  ）。以下为源码静态分析，仅覆盖请求取消路径。
                </p>
              )}
              <p className="intro">{r.summary}</p>
              <div className="tabs">
                {["30 秒速览", "3 分钟掌握", "深入源码"].map((s, i) => (
                  <button
                    className={mode === i ? "chosen" : ""}
                    key={s}
                    onClick={() => M(i)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {t.turns.some((x) => x.limited) && (
                <p>部分变更因大小限制或文件类型未收录。</p>
              )}
              <Heading i={1} />
              {!!r.before.length && (
                <p className="old">原流程　{r.before.join(" → ")}</p>
              )}
              <Diagram
                r={r}
                active={step}
                onPick={(n) => {
                  S(n);
                  F(r.steps[n].ref);
                }}
              />
              <div className="tip">
                <strong>{r.steps[step].name}</strong>　{r.steps[step].detail}{" "}
                <button
                  className="link"
                  onClick={() => jump(r.steps[step].ref)}
                >
                  查看源码 ↗
                </button>
              </div>
              {mode === 0 ? (
                <Button onClick={() => M(1)}>
                  继续了解实现 <ArrowRight />
                </Button>
              ) : (
                <>
                  <Heading i={2} />
                  <div className="box">
                    {p.map((x, i) => (
                      <button key={i} className="file" onClick={() => jump(i)}>
                        <CodeXml /> {x.file}:{x.start} <small>#{i + 1}</small>
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                  <Heading i={3} />
                  <div className="code">
                    <div>
                      {src.file}:{src.start} ·{" "}
                      {src.removed ? "删除前" : "变更时"}快照
                    </div>
                    <Source file={src.file} text={src.code} />
                  </div>
                  {mode === 2 && (
                    <>
                      <pre>{src.patch}</pre>
                      {r.steps.map((s, i) => (
                        <p key={i}>
                          <button className="link" onClick={() => jump(s.ref)}>
                            {s.name} ↗
                          </button>
                          　{s.detail}
                        </p>
                      ))}
                    </>
                  )}
                  {[r.decisions, r.impact, r.risks].map((fs, i) => (
                    <React.Fragment key={i}>
                      <Heading i={i + 4} />
                      {fs.length ? fs.map(fact) : "暂无可确认信息"}
                    </React.Fragment>
                  ))}
                  <Heading i={7} />
                  {r.questions.map(({ q, a, unknown }, i) => (
                    <details key={i}>
                      <summary>{q}</summary>
                      {fact(a, i)}
                      {unknown && (
                        <p>
                          <b className="badge">未知</b> {unknown}
                        </p>
                      )}
                    </details>
                  ))}
                </>
              )}
            </>
          )}
          {t.id !== "sample" && t.status !== "working" && (
            <div className="actions">
              <button onClick={() => act("retry")}>重新生成</button>
              <select value="" onChange={(e) => act("merge", e.target.value)}>
                <option value="">合并另一需求…</option>
                {list
                  .filter((x) => x.root === t.root && x.id !== t.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {title(x)}
                    </option>
                  ))}
              </select>
              {t.turns.length > 1 && (
                <select
                  value=""
                  onChange={(e) => act("split", undefined, +e.target.value)}
                >
                  <option value="">拆分轮次…</option>
                  {t.turns.slice(1).map((x, i) => (
                    <option key={i} value={i + 1}>
                      从第 {i + 2} 轮开始 · {x.prompt.slice(0, 24)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </article>
      </div>
    </>
  );
}
function App() {
  const [list, L] = useState<Task[]>([]),
    [item, I] = useState<Task>(),
    [query, Q] = useState(""),
    [root, R] = useState(""),
    [error, E] = useState(""),
    [provider, P] = useState(""),
    [dark, D] = useState(localStorage.theme === "dark");
  async function act(action: string, other?: string, index?: number) {
    if (
      ["merge", "split"].includes(action) &&
      !confirm("将按新分组重新生成报告，继续吗？")
    )
      return;
    const res = await fetch("/api/tasks/" + location.hash.slice(1), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, other, index }),
    });
    if (!res.ok) alert(await res.text());
    else if (action !== "seen") location.reload();
  }
  useEffect(() => {
    async function load() {
      try {
        const id = location.hash.slice(1);
        const { tasks, config } = await (await fetch("/api/tasks")).json();
        L(tasks);
        P(config.provider + (config.model ? " · " + config.model : ""));
        const t = !id
          ? undefined
          : id === "sample"
            ? sample
            : await (await fetch("/api/tasks/" + id)).json();
        if (location.hash.slice(1) !== id) return;
        I((prev) =>
          prev &&
          t &&
          prev.id === t.id &&
          prev.status === t.status &&
          prev.time === t.time
            ? prev
            : t,
        );
        E("");
        if (t && !t.seen && t.status === "ready") await act("seen");
      } catch {
        E("未能读取报告，请返回首页或检查本地服务。");
      }
    }
    const nav = () => {
      scrollTo(0, 0);
      I(undefined);
      void load();
    };
    nav();
    addEventListener("hashchange", nav);
    const timer = setInterval(load, 4500);
    return () => {
      clearInterval(timer);
      removeEventListener("hashchange", nav);
    };
  }, []);
  useEffect(() => {
    document.body.className = dark ? "dark" : "";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  const shown = list.filter(
    (t) =>
      (!root || t.root === root) &&
      (title(t) + t.report?.summary)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <header>
        <nav>
          <a href="#" className="logo">
            <Layers />
            AfterCode
          </a>
          <span />
          <a href="#sample">
            <BookOpen /> 示例报告
          </a>
          <button aria-label="切换主题" onClick={() => D(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </nav>
      </header>
      <main>
        {error && <p>{error}</p>}
        {item ? (
          <Reader
            key={item.id + item.status + item.time}
            t={item}
            list={list}
            act={act}
          />
        ) : (
          <>
            <small className="brand">WORKSPACE　 /　 {provider}</small>
            <h1>开发手记</h1>
            <p>回顾每次需求的实现流程、关键源码与设计选择。</p>
            <div className="filters">
              <label>
                <Search />
                <input
                  placeholder="搜索需求或实现…"
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
              <select value={root} onChange={(e) => R(e.target.value)}>
                <option value="">全部项目</option>
                {[...new Set(list.map((x) => x.root))].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
            {!list.length && (
              <div className="empty">
                <Workflow />
                <h2>从第一份讲解开始</h2>
                <p>
                  在 Git 项目中运行 <code>aftercode init</code>，在 Codex 中信任
                  Hooks。
                  <br />
                  已有变更可以直接运行 <code>aftercode analyze</code>。
                </p>
                <Button asChild>
                  <a href="#sample">
                    阅读示例报告
                    <ArrowRight />
                  </a>
                </Button>
              </div>
            )}
            {list.length > 0 && !shown.length && <p>没有匹配的需求</p>}
            {shown.map((t) => (
              <a key={t.id} className="card" href={"#" + t.id}>
                <small>
                  <GitBranch />
                  {t.root.split(/[\\/]/).pop()} ·{" "}
                  {new Date(t.time).toLocaleString()}　{status[t.status]}
                  {!t.seen && " · 未读"}
                </small>
                <h3>{title(t)}</h3>
                <p>{t.report?.summary || t.error}</p>
                <small>
                  <Clock3 /> {t.turns.length} 轮修改　
                  {t.report && "约 3 分钟阅读"}
                </small>
                <ArrowRight />
              </a>
            ))}
            <p className="foot">
              分析范围 · 选定项目的对话摘录、文件路径与脱敏补丁将发给 {provider}
              。自动脱敏可能遗漏敏感数据。
            </p>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
