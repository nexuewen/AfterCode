import ts from "typescript";
import type { Piece } from "./git.js";
import type { Report } from "./types.js";

// Restrict the fallback to unambiguous syntax in a single coherent snapshot.
// Never execute snippets or load the repository's tsconfig/plugins.
function scan(piece: Piece, ref: number) {
  const file = ts.createSourceFile(
    piece.file,
    piece.code,
    ts.ScriptTarget.Latest,
    true,
  );
  const nodes: ts.Node[] = [];
  function walk(n: ts.Node) {
    nodes.push(n);
    ts.forEachChild(n, walk);
  }
  walk(file);
  const span = (n: ts.Node) => {
    const line = (pos: number) =>
      piece.start + file.getLineAndCharacterOfPosition(pos).line;
    const a = line(n.getStart(file)),
      b = line(n.end - 1);
    return piece.file + ":" + a + (b === a ? "" : "-" + b);
  };
  const calls = nodes.filter(ts.isCallExpression);
  const vars = nodes.filter(ts.isVariableDeclaration);
  const writes = nodes
    .filter(ts.isBinaryExpression)
    .filter((n) => n.operatorToken.kind === ts.SyntaxKind.EqualsToken);
  const unique = (name: string) =>
    nodes.filter(
      (n) =>
        (ts.isVariableDeclaration(n) ||
          ts.isParameter(n) ||
          ts.isBindingElement(n)) &&
        n.name.getText() === name,
    ).length === 1;
  const clients = [];
  const routes = [];
  // Avoid treating a local replacement for the web APIs as a native API.
  if (
    nodes.some(
      (n) =>
        (ts.isVariableDeclaration(n) ||
          ts.isParameter(n) ||
          ts.isFunctionDeclaration(n) ||
          ts.isImportSpecifier(n) ||
          ts.isClassDeclaration(n)) &&
        ["fetch", "AbortController"].includes(n.name?.getText() ?? ""),
    )
  )
    return { clients: [], routes: [] };
  for (const call of calls) {
    if (!ts.isIdentifier(call.expression) || call.expression.text !== "fetch")
      continue;
    const [url, options] = call.arguments;
    if (
      !options ||
      !ts.isObjectLiteralExpression(options) ||
      options.properties.some(ts.isSpreadAssignment)
    )
      continue;
    const props = options.properties.filter(ts.isPropertyAssignment);
    const signals = props.filter((x) => x.name.getText() === "signal");
    if (
      signals.length !== 1 ||
      options.properties.some(
        (x) =>
          x.name &&
          (ts.isComputedPropertyName(x.name) ||
            (ts.isStringLiteral(x.name) && x.name.text === "signal")),
      )
    )
      continue;
    const signal = signals[0].initializer;
    if (
      !ts.isPropertyAccessExpression(signal) ||
      signal.name.text !== "signal" ||
      !ts.isIdentifier(signal.expression)
    )
      continue;
    const name = signal.expression.text;
    if (!unique(name) || writes.some((n) => n.left.getText() === name))
      continue;
    const fn = ts.findAncestor(call, ts.isFunctionDeclaration);
    if (
      fn &&
      ts.isFunctionDeclaration(fn) &&
      fn.parameters[0]?.name.getText() === name &&
      fn.parameters[0]?.type?.getText() === "Request"
    ) {
      if (fn.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
        routes.push({
          ref,
          call: span(call),
          signal: span(signal),
          expr: signal.getText(),
          method: fn.name?.text,
          path: piece.file,
        });
      continue;
    }
    const decl = vars.find((d) => d.name.getText() === name);
    if (
      !decl?.initializer ||
      !ts.isNewExpression(decl.initializer) ||
      decl.initializer.expression.getText() !== "AbortController"
    )
      continue;
    const method = props.find(
      (x) => x.name.getText() === "method",
    )?.initializer;
    for (const listener of calls) {
      const [event, handler] = listener.arguments;
      if (
        !ts.isPropertyAccessExpression(listener.expression) ||
        listener.expression.name.text !== "addEventListener" ||
        !event ||
        !ts.isStringLiteral(event) ||
        event.text !== "click" ||
        !handler ||
        !(ts.isArrowFunction(handler) || ts.isFunctionExpression(handler))
      )
        continue;
      for (const abort of calls) {
        if (
          !ts.isPropertyAccessExpression(abort.expression) ||
          abort.expression.name.text !== "abort" ||
          !ts.isIdentifier(abort.expression.expression)
        )
          continue;
        if (ts.findAncestor(abort.parent, ts.isFunctionLike) !== handler)
          continue;
        const handle = abort.expression.expression.text;
        if (!unique(handle) || !vars.some((v) => v.name.getText() === handle))
          continue;
        const aliases = writes.filter(
          (n) =>
            n.left.getText() === handle &&
            n.right.getText() !== "undefined" &&
            n.right.getText() !== "null",
        );
        const link = aliases[0];
        if (
          handle !== name &&
          (aliases.length !== 1 ||
            link.right.getText() !== name ||
            link.end > call.getStart() ||
            link.pos < decl.pos ||
            ts.findAncestor(link, ts.isFunctionLike) !==
              ts.findAncestor(call, ts.isFunctionLike))
        )
          continue;
        clients.push({
          ref,
          call: span(call),
          listener: span(listener),
          abort: span(abort),
          controller: span(decl),
          alias: handle === name ? null : span(link),
          signal: span(signal),
          method: !method
            ? "GET"
            : ts.isStringLiteral(method)
              ? method.text.toUpperCase()
              : undefined,
          url: ts.isStringLiteral(url) ? url.text : undefined,
        });
      }
    }
  }
  return { clients, routes };
}
export function traceCancellation(p: Piece[]) {
  if (
    p.some((x) => x.removed || !/[.][cm]?[jt]sx?$/.test(x.file)) ||
    new Set(p.map((x) => x.file)).size !== p.length
  )
    return;
  const scans = p.map(scan);
  const clients = scans.flatMap((x) => x.clients);
  const routes = scans.flatMap((x) => x.routes);
  if (clients.length !== 1 || routes.length > 1) return;
  const c = clients[0];
  // A matching App Router path and method are evidence of wiring, not runtime behavior.
  const route = routes.find(
    (r) =>
      r.method &&
      r.method === c.method &&
      c.url?.startsWith("/") &&
      r.path
        .replace(/^(?:src\/)?app\//, "/")
        .replace(/\/route\.[jt]sx?$/, "") === c.url,
  );
  if (p.length > (route ? 2 : 1)) return;
  const clientRefs = [c.ref],
    refs = route ? [c.ref, route.ref] : clientRefs;
  const binding = c.alias
    ? "当前请求使用的控制器被保存到点击处理器读取的变量（" + c.alias + "）。"
    : "点击处理器和请求使用同一个控制器。";
  const handler =
    "点击处理器（" +
    c.listener +
    "）调用 abort()（" +
    c.abort +
    "），中止浏览器中仍在进行的请求。";
  const request =
    "浏览器的 fetch（" +
    c.call +
    "）通过 " +
    c.signal +
    " 绑定了控制器的 signal。";
  const server = route
    ? "服务端的上游 fetch（" +
      route.call +
      "）使用入站请求的 " +
      route.expr +
      "（" +
      route.signal +
      "）。如果入站请求被中止，取消信号会传给上游 fetch。"
    : "";
  const unknown =
    (route
      ? "无法确认浏览器中止是否传到了服务端。"
      : "服务端如何处理取消请求未知。") +
    "无法确认上游是否实际停止生成、何时停止生成，也无法确认是否继续计费。";
  const fact = (
    text: string,
    refs: number[],
    confidence: "已确认" | "未知" = "已确认",
  ) => ({ text, refs, confidence });
  return {
    check(r: Report) {
      const q = r.questions.find((x) =>
        /abort|取消|停止|中止|stop|cancel/i.test(x.q),
      );
      const answer = q?.a.text || "";
      const caveat = q?.unknown || "";
      if (
        !refs.every((i) => q?.a.refs.includes(i)) ||
        ![c.listener, c.call, ...(route ? [route.call] : [])].every((s) =>
          answer.includes(s),
        )
      )
        return "取消路径缺少对应的源码证据";
      if (
        !/未知|无法|不确定|不能确认/.test(caveat) ||
        !/生成/.test(caveat) ||
        !/何时|时间|时机/.test(caveat) ||
        !/计费|费用|收费/.test(caveat) ||
        (!route && !/服务端|服务器/.test(caveat))
      )
        return "取消操作的影响未明确说明";
      if (!/请求/.test(answer) || !/取消|中止|终止|abort/i.test(answer))
        return "未解释请求取消";
      if (route && !/传递|传给|转发/.test(answer)) return "未说明上游信号传递";
      const statements = [
        r.summary,
        ...r.steps.map((x) => x.detail),
        ...r.questions.map((x) => x.a.text),
        ...[...r.decisions, ...r.risks, ...r.impact].map((x) => x.text),
      ];
      if (
        statements.some((s) =>
          /(立即|马上|一定|保证|同步|已经|不会再|立刻).{0,6}(停止生成|停止计费|扣费|计费)|stops? generation immediately/i.test(
            s,
          ),
        )
      )
        return "可能把取消信号误作上游结果";
    },
    explain(): Report {
      return {
        title: "浏览器请求的取消路径",
        summary: handler + server + unknown,
        before: [],
        steps: [
          {
            name: "创建控制器",
            detail:
              "代码创建 AbortController（" + c.controller + "）。" + binding,
            ref: c.ref,
            next: [1],
          },
          { name: "绑定请求", detail: request, ref: c.ref, next: [2] },
          {
            name: "点击取消",
            detail: handler,
            ref: c.ref,
            next: route ? [3] : [],
          },
          ...(route
            ? [
                {
                  name: "若入站请求中止",
                  detail: server,
                  ref: route.ref,
                  next: [],
                },
              ]
            : []),
        ],
        decisions: [
          fact(
            "使用 AbortController 将点击处理器与请求关联。" + binding,
            clientRefs,
          ),
        ],
        impact: [
          fact(request + handler, clientRefs),
          ...(route ? [fact(server, [route.ref])] : []),
        ],
        risks: [fact(unknown, refs, "未知")],
        questions: [
          {
            q: "点击停止按钮会发生什么？",
            a: fact(handler + request + server, refs),
            unknown,
          },
          {
            q: "点击时如何定位请求？",
            a: fact(
              binding + "控制器创建位置为 " + c.controller + "。",
              clientRefs,
            ),
            unknown: null,
          },
          {
            q: "fetch 如何接收取消信号？",
            a: fact(request, clientRefs),
            unknown: null,
          },
          {
            q: "取消会传到服务端吗？",
            a: route
              ? fact(server, [route.ref])
              : fact("提供的变更未展示对应服务端的取消处理。", [], "未知"),
            unknown: route ? "入站请求是否实际触发取消取决于运行环境。" : null,
          },
          {
            q: "能确定生成停止和计费时间吗？",
            a: fact("不能从请求取消推断供应商的执行或结算结果。", refs, "未知"),
            unknown: "需要供应商的执行记录和计费凭据。",
          },
        ],
      };
    },
  };
}
