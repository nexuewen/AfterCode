import type { Task } from "./types.js";
const facts = (
  text: string,
  refs: number[],
  confidence: "已确认" | "推断" | "未知" = "已确认",
) => ({ text, refs, confidence });
const code = [
  'const controller = new AbortController()\nconst res = await fetch("/api/chat", {\n  method: "POST", signal: controller.signal,\n  body: JSON.stringify({ message })\n})',
  'for await (const chunk of model.stream(message)) {\n  res.write("data: " + JSON.stringify(chunk) + "\\n\\n")\n}\nres.end()',
  "for await (const event of readSSE(res.body)) {\n  appendText(JSON.parse(event.data).text)\n}",
  "function stopGeneration() {\n  controller.abort()\n}",
];
export const sample: Task = {
  id: "sample",
  session: "demo",
  time: 0,
  due: 0,
  root: "chat-studio",
  seen: true,
  archived: true,
  status: "ready",
  turns: [
    {
      prompt: "增加流式对话",
      last: "",
      limited: false,
      pieces: code.map((c, i) => ({
        file: ["src/chat.ts", "api/stream.ts", "src/chat.ts", "src/chat.ts"][i],
        code: c,
        start: [12, 42, 21, 34][i],
        removed: false,
        patch: c
          .split("\n")
          .map((l) => "+" + l)
          .join("\n"),
      })),
    },
  ],
  report: {
    title: "AI 对话的实时流式输出",
    summary:
      "用户发送消息后，可以边生成边阅读回答，也能随时停止接收回答。服务端通过 SSE 逐段推送内容，前端把每一段追加到当前消息。",
    before: ["发送消息", "等待完整回答", "一次性渲染"],
    steps: [
      {
        name: "发起请求",
        detail: "前端为这次请求创建独立的控制器，并把取消信号传给 fetch。",
        ref: 0,
        next: [1, 3],
      },
      {
        name: "逐段推送",
        detail:
          "服务端异步读取模型输出。每个片段都带有 data 前缀，用两个换行符标记一条事件的结束。",
        ref: 1,
        next: [2],
      },
      {
        name: "增量渲染",
        detail: "客户端解析事件中的 JSON，仅把新文本追加到聊天视图。",
        ref: 2,
        next: [],
      },
      {
        name: "停止生成",
        detail: "用户点击停止时取消浏览器请求，读取响应的循环也会随之中止。",
        ref: 3,
        next: [],
      },
    ],
    decisions: [
      facts("选择 SSE 可能是因为回答仅需单向持续推送。", [1], "推断"),
    ],
    impact: [
      facts(
        "请求需要支持分段读取，原来一次性解析响应的调用方需要适配。",
        [1, 2],
      ),
    ],
    risks: [
      facts(
        "仅凭浏览器端的代码，无法确认服务端是否停止生成，也无法判断是否继续计费。",
        [3],
        "未知",
      ),
    ],
    questions: [
      {
        unknown: null,
        q: "第一段回答何时出现？",
        a: facts("客户端收到第一条完整事件并追加文本后。", [2]),
      },
      {
        unknown: null,
        q: "分段边界在哪里？",
        a: facts("每条 SSE 事件以空行结束。", [1]),
      },
      {
        unknown:
          "仅凭浏览器端的代码，无法确认服务端是否停止生成，也无法判断是否继续计费。",
        q: "停止按钮如何工作？",
        a: facts(
          "停止按钮调用 controller.abort()，中断 fetch 请求，浏览器随即停止读取响应。",
          [0, 3],
        ),
      },
      {
        unknown: null,
        q: "会自动重连吗？",
        a: facts("片段中没有重连逻辑。", [], "未知"),
      },
      {
        unknown: null,
        q: "其他客户端需要改动吗？",
        a: facts("依赖单一 JSON 响应的客户端需要更新解析方式。", [1], "推断"),
      },
    ],
  },
};
