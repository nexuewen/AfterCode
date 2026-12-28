import { expect, it } from "vitest";
import { stopButton } from "../src/benchmark/stop-button";
import { traceCancellation } from "../src/cancellation";
import { issues, review } from "../src/quality";
import { sample } from "../src/sample";
import { pieces, schema } from "../src/types";
import { markdown } from "../src/export";
import { reportTask } from "../src/benchmark/runner";
function repeated() {
  const r = structuredClone(sample.report!);
  r.steps = [{ name: "停止", detail: "停止", ref: 0, next: [0] }];
  r.questions = Array.from({ length: 5 }, () => ({
    q: "怎么停止？",
    a: { text: "取消当前请求", refs: [0], confidence: "已确认" },
    unknown: "无",
  }));
  return r;
}
it("rejects schema-valid repetitions, self-links and conflicting confidence outside supported traces", async () => {
  const r = schema.parse(repeated());
  r.risks.push({ text: "取消当前请求", refs: [0], confidence: "未知" });
  expect(issues(r, pieces(sample))).toEqual(
    expect.arrayContaining([
      "答案重复",
      "问题重复",
      "流程节点指向自身",
      "同一结论同时标为已确认与未知",
    ]),
  );
  await expect(review(r, pieces(sample))).rejects.toThrow(/未通过质量检查/);
});
it("rejects citations on the wrong file or outside the attached hunk", () => {
  const r = structuredClone(sample.report!);
  for (const text of [
    "api/stream.ts:42",
    "src/chat.ts:12-99",
    "src/chat.ts:16-12",
  ]) {
    r.steps[0].detail = text;
    expect(issues(r, pieces(sample))).toContain("行号超出引用片段");
  }
});
it("explains a supported trace from syntax regardless of piece order, disclosing its provenance", async () => {
  for (const pair of await stopButton()) {
    const p = [...pair.pieces].reverse();
    const r = await review(repeated(), p);
    expect(r.quality?.source).toBe("static");
    expect(issues(r, p)).toEqual([]);
    expect(schema.safeParse(r).success).toBe(true);
    const { a, unknown } = r.questions[0];
    expect(a.text).toMatch(/src\/chat.ts:4-6.*中止浏览器.*src\/chat.ts:13-17/);
    expect(unknown).toMatch(/停止生成.*何时停止生成.*计费/);
    expect(p[a.refs[0]].file).toBe("src/chat.ts");
    if (pair.id === "A") {
      expect(unknown).toContain("服务端如何处理取消请求未知");
      expect(a.text).not.toContain("上游");
    } else {
      expect(a.text).toMatch(
        /route.ts:3-7.*route.ts:6.*如果入站请求被中止.*传给上游/,
      );
      expect(p[a.refs[1]].file).toContain("route.ts");
    }
    expect(markdown({ ...reportTask(pair.prompt, p), report: r })).toContain(
      "源码静态分析",
    );
  }
});
it("derives locations from renamed bindings and shifted lines, not fixture names", async () => {
  const [, b] = await stopButton();
  const p = b.pieces.map((x, i) => ({
    ...x,
    start: 11,
    file: i ? "app/stream/route.ts" : "web/client.ts",
    code: x.code
      .replaceAll("active", "inFlight")
      .replaceAll("controller", "ctrl")
      .replaceAll("request", "incoming")
      .replace("/api/reply", "/stream"),
  }));
  const r = await review(repeated(), p);
  expect(r.questions[0].a.text).toMatch(
    /web\/client.ts:14-16.*web\/client.ts:23-27.*app\/stream\/route.ts:13-17.*incoming.signal.*route.ts:16/,
  );
});
it("does not manufacture a trace for unrelated, deleted, or shadowed signals", async () => {
  const [a, b] = await stopButton();
  const [client, route] = b.pieces;
  for (const code of [
    client.code.replace("active = controller", "active = other"),
    client.code.replace("controller.signal", "unrelated.signal"),
    "const fetch = custom;\n" + client.code,
    client.code.replace("active?.abort()", "// active?.abort()"),
  ]) {
    expect(traceCancellation([{ ...client, code }])).toBeUndefined();
  }
  expect(
    traceCancellation([{ ...a.pieces[0], removed: true }]),
  ).toBeUndefined();
  expect(
    traceCancellation([client, { ...route, file: "app/else/route.ts" }]),
  ).toBeUndefined();
  expect(
    traceCancellation([
      client,
      { ...route, code: route.code.replace("request.signal", "other.signal") },
    ]),
  ).toBeUndefined();
});
it("does not accept an unsupported billing assertion beside an uncertainty statement", async () => {
  const [, b] = await stopButton();
  const r = traceCancellation(b.pieces)!.explain();
  r.summary += "服务端会立即停止计费。";
  expect((await review(r, b.pieces)).summary).not.toContain("立即停止计费");
});
it("never replaces a broad or incomplete task with a cancellation-only report", async () => {
  const [a] = await stopButton();
  await expect(review(repeated(), a.pieces, false)).rejects.toThrow(/重复/);
  const valid = traceCancellation(a.pieces)!.explain();
  expect(await review(valid, a.pieces)).toBe(valid);
});
