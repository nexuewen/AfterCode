// Positive line numbers support a claim, negative ones refute it.
// [] means that the supplied code cannot settle the question.
export type Case = {
  id: string;
  category: string;
  question: string;
  before: string;
  after: string;
  claims: {
    id: string;
    text: string;
    change: boolean;
    expected: "supported" | "contradicted" | "unknown";
    lines: number[];
  }[];
};
type Variant = [string, number[], number[], number[], number[]];
function group(
  category: string,
  question: string,
  before: string,
  claims: [string, string, string, string],
  ...variants: Variant[]
): Case[] {
  // Keep the same claim order within a triple without labeling unknowns by role.
  const order = [0, 1, 2, 3];
  let seed = 0;
  for (const char of category) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let i = 3; i > 0; i--) {
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
    seed = Math.floor(seed / (i + 1));
  }
  return variants.map(([after, ...refs], i) => ({
    id: category + "-" + (i + 1),
    category,
    question,
    before,
    after,
    claims: order.map((n, index) => ({
      id: "c" + (index + 1),
      change: n === 3,
      text: claims[n],
      expected: !refs[n].length
        ? "unknown"
        : refs[n][0] < 0
          ? "contradicted"
          : "supported",
      lines: refs[n].map(Math.abs),
    })),
  }));
}

const client =
  'const c = new AbortController()\nfetch("/chat", {signal:c.signal})\nstop.onclick = () => c.abort()';
const upstream =
  client +
  '\n// Server handler\nres.on("close", () => upstream.abort())\nmodel.stream({signal:upstream.signal})';
export const cases: Case[] = [
  ...group(
    "streaming",
    "点击停止后，哪些操作会停止？",
    'fetch("/chat")',
    [
      "停止按钮中止浏览器请求",
      "服务端在连接关闭时向模型传递取消信号",
      "供应商会停止计费",
      "本次新增了浏览器取消按钮处理逻辑",
    ],
    [client, [1, 2, 3], [], [], [2, 3]],
    [upstream, [1, 2, 3], [5, 6], [], [2, 3]],
    [
      upstream + "\nawait appLedger.charge(user, generatedTokens)",
      [1, 2, 3],
      [5, 6],
      [],
      [2, 3],
    ],
  ),
  ...group(
    "promises",
    "一个任务失败后，另一个任务和汇总结果如何变化？",
    "await a()\nawait b()",
    [
      "两个任务都在等待汇总结果前启动",
      "汇总使用 Promise.allSettled",
      "任务 b 会收到取消信号",
      "本次改为并发发起",
    ],
    ["await Promise.all([a(), b()])", [1], [-1], [], [1]],
    ["await Promise.allSettled([a(), b()])", [1], [1], [], [1]],
    [
      "const c = new AbortController()\nconst tasks = [a(), b(c.signal)]\ntry { await Promise.all(tasks) } catch { c.abort() }",
      [2, 3],
      [-3],
      [1, 2, 3],
      [2, 3],
    ],
  ),
  ...group(
    "cache",
    "缓存的有效期和写入一致性如何处理？",
    "await redis.set(key, value)",
    [
      "本次写入明确设置了过期时间",
      "本次写入指定有效期恰好为 60 秒",
      "该服务的所有写路径都能保证缓存与数据库一致",
      "本次新增过期选项",
    ],
    ["await redis.set(key, value, {EX:60})", [1], [1], [], [1]],
    ["await redis.set(key, value, {EX:300})", [1], [-1], [], [1]],
    [
      "const ttl = getTTL()\nawait redis.set(key, value, {EX:ttl})",
      [2],
      [],
      [],
      [2],
    ],
  ),
  ...group(
    "retry",
    "这次发送失败后会怎么处理？",
    "await send()",
    [
      "首次失败后代码显式再次调用 send",
      "两次发送显式传入相同的去重键",
      "接收方保证只处理一次",
      "新增了发送失败处理",
    ],
    ["try { await send() } catch (err) { log(err) }", [-1], [], [], [1]],
    ['try { await send("a") } catch { await send("b") }', [1], [-1], [], [1]],
    [
      "const key = randomUUID()\ntry { await send(key) } catch { await send(key) }",
      [2],
      [1, 2],
      [],
      [2],
    ],
  ),
  ...group(
    "optimistic",
    "保存失败时界面会恢复吗？",
    "await save(next)",
    [
      "先更新界面再等待保存",
      "失败分支显式恢复旧值",
      "服务端已经持久化成功",
      "新增了保存前的界面更新",
    ],
    ["render(next)\nawait save(next)", [1, 2], [], [], [1, 2]],
    [
      "render(next)\ntry { await save(next) } catch { render(previous) }",
      [1, 2],
      [2],
      [],
      [1, 2],
    ],
    [
      'try { await save(next); render(next) } catch { log("failed") }',
      [-1],
      [-1],
      [],
      [-1],
    ],
  ),
  ...group(
    "timeouts",
    "超过时限后怎样处理请求？",
    "await fetch(url)",
    [
      "定时器调用 abort",
      "同一个控制器的信号被传入 fetch",
      "服务端任务被终止",
      "新增了定时器",
    ],
    [
      "await Promise.race([fetch(url), new Promise(r => setTimeout(r, 500))])",
      [-1],
      [],
      [],
      [1],
    ],
    [
      "const c = new AbortController()\nsetTimeout(() => c.abort(), 500)\nawait fetch(url)",
      [2],
      [-3],
      [],
      [2],
    ],
    [
      "const c = new AbortController()\nsetTimeout(() => c.abort(), 500)\nawait fetch(url, {signal:c.signal})",
      [2],
      [2, 3],
      [],
      [2],
    ],
  ),
  ...group(
    "uploads",
    "进度到 100% 时完成了哪些事？",
    "await upload(file)",
    [
      "上传 Promise 完成后才显式显示 100%",
      "显示 100% 前等待了处理状态查询",
      "远端文件已经通过人工审核",
      "新增了显示 100% 的语句",
    ],
    ["progress(100)\nawait upload(file)", [-1, -2], [-1], [], [1]],
    ["await upload(file)\nprogress(100)", [1, 2], [-1, -2], [], [2]],
    [
      "await upload(file)\nawait queryStatus()\nprogress(100)",
      [1, 3],
      [2, 3],
      [],
      [3],
    ],
  ),
  ...group(
    "errors",
    "读取抛错后异常是否继续传播？",
    "return await read()",
    [
      "捕获了 read 的异常",
      "catch 中显式重新抛出原异常",
      "日志系统已经持久化错误",
      "新增了 catch 分支",
    ],
    [
      "try { return await read() } catch(e) { log(e); return null }",
      [1],
      [-1],
      [],
      [1],
    ],
    [
      "try { return await read() } catch(e) { log(e); throw e }",
      [1],
      [1],
      [],
      [1],
    ],
    [
      "try { return await read() } catch(e) { return handle(e) }",
      [1],
      [-1],
      [],
      [1],
    ],
  ),
  ...group(
    "transactions",
    "两个写操作的事务边界在哪里？",
    "await db.insert(a)\nawait db.insert(b)",
    [
      "显式调用 transaction",
      "两个 insert 都在回调内通过 tx 发起",
      "数据库使用可串行化隔离级别",
      "新增事务回调",
    ],
    [
      "await db.transaction(async tx => {\n await tx.insert(a)\n})\nawait db.insert(b)",
      [1],
      [-3, -4],
      [],
      [1],
    ],
    [
      "await db.transaction(async tx => {\n await tx.insert(a)\n await tx.insert(b)\n})",
      [1],
      [1, 2, 3],
      [],
      [1],
    ],
    [
      "await db.transaction(async tx => {\n await tx.insert(a)\n await db.insert(b)\n})",
      [1],
      [-3],
      [],
      [1],
    ],
  ),
  ...group(
    "events",
    "事件监听器会在什么时候移除？",
    'target.addEventListener("tick", fn)',
    [
      "明确设置 once 为 true",
      "返回的清理函数显式移除原监听器",
      "调用方确实执行了清理函数",
      "新增了返回清理函数的语句",
    ],
    ['target.addEventListener("tick", fn, {once:true})', [1], [], [], [-1]],
    [
      'target.addEventListener("tick", fn, {once:false})\nreturn () => target.removeEventListener("tick", fn)',
      [-1],
      [1, 2],
      [],
      [2],
    ],
    [
      'target.addEventListener("tick", fn, {once:true})\nreturn () => target.removeEventListener("other", fn)',
      [1],
      [-1, -2],
      [],
      [2],
    ],
  ),
];
