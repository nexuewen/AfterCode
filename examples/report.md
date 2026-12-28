# AI 对话的实时流式输出

用户发送消息后，可以边生成边阅读回答，也能随时停止接收回答。服务端通过 SSE 逐段推送内容，前端把每一段追加到当前消息。



## 实现流程

发送消息 → 等待完整回答 → 一次性渲染

```mermaid
flowchart TD
s0["发起请求"]
s0 --> s1
s0 --> s3
s1["逐段推送"]
s1 --> s2
s2["增量渲染"]
s3["停止生成"]
```

发起请求 · #1 — 前端为这次请求创建独立的控制器，并把取消信号传给 fetch。

逐段推送 · #2 — 服务端异步读取模型输出。每个片段都带有 data 前缀，用两个换行符标记一条事件的结束。

增量渲染 · #3 — 客户端解析事件中的 JSON，仅把新文本追加到聊天视图。

停止生成 · #4 — 用户点击停止时取消浏览器请求，读取响应的循环也会随之中止。

## 设计决策

[推断] 选择 SSE 可能是因为回答仅需单向持续推送。 [#2](#ref-2)

## 影响范围

[已确认] 请求需要支持分段读取，原来一次性解析响应的调用方需要适配。 [#2](#ref-2) [#3](#ref-3)

## 边界情况

[未知] 仅凭浏览器端的代码，无法确认服务端是否停止生成，也无法判断是否继续计费。 [#4](#ref-4)

## 技术问答

### 第一段回答何时出现？

[已确认] 客户端收到第一条完整事件并追加文本后。 [#3](#ref-3)

### 分段边界在哪里？

[已确认] 每条 SSE 事件以空行结束。 [#2](#ref-2)

### 停止按钮如何工作？

[已确认] 停止按钮调用 controller.abort()，中断 fetch 请求，浏览器随即停止读取响应。 [#1](#ref-1) [#4](#ref-4)

[未知] 仅凭浏览器端的代码，无法确认服务端是否停止生成，也无法判断是否继续计费。

### 会自动重连吗？

[未知] 片段中没有重连逻辑。

### 其他客户端需要改动吗？

[推断] 依赖单一 JSON 响应的客户端需要更新解析方式。 [#2](#ref-2)

## 代码变更与核心源码

### ref-1

src/chat.ts:12

```diff
+const controller = new AbortController()
+const res = await fetch("/api/chat", {
+  method: "POST", signal: controller.signal,
+  body: JSON.stringify({ message })
+})
```

### ref-2

api/stream.ts:42

```diff
+for await (const chunk of model.stream(message)) {
+  res.write("data: " + JSON.stringify(chunk) + "\n\n")
+}
+res.end()
```

### ref-3

src/chat.ts:21

```diff
+for await (const event of readSSE(res.body)) {
+  appendText(JSON.parse(event.data).text)
+}
```

### ref-4

src/chat.ts:34

```diff
+function stopGeneration() {
+  controller.abort()
+}
```
