import { expect, it, beforeEach, vi } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { repo } from "../src/git";
import { sample } from "../src/sample";
import { markdown } from "../src/export";
import { ask, generate } from "../src/model";
import { schema } from "../src/types";
const home = mkdtempSync(join(tmpdir(), "ac-"));
process.env.AFTERCODE_HOME = home;
process.env.AFTERCODE_API_KEY = "test-only";
const { hook, all, set, save, work, change, task } =
  await import("../src/store");
const root = mkdtempSync(join(tmpdir(), "ac repo 中文 "));
const git = (...a: string[]) => execFileSync("git", a, { cwd: root });
const write = (file: string, code: string) =>
  writeFileSync(join(root, file), code);
git("init", "-q");
write("main.ts", "original");
git("add", ".");
git(
  "-c",
  "user.name=Test",
  "-c",
  "user.email=test@example.org",
  "commit",
  "-qm",
  "first",
);
const g = repo(root);
set("enabled:" + g.root, true);
const cfg = {
  provider: "openai" as const,
  base: "https://example.org/v1",
  model: "test",
};
set("config", cfg);
const event = (name: string) =>
  hook({
    cwd: root,
    session_id: "a",
    hook_event_name: name,
    prompt: "实现流式对话",
    last_assistant_message: "已验证",
  });
function mock(reply: any) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: JSON.stringify(reply) } }],
        content: [{ text: JSON.stringify(reply) }],
      }),
    ),
  );
}
beforeEach(() => vi.unstubAllGlobals());
it("excludes earlier changes, redacts credentials, compares root commit", () => {
  write("old.ts", "old");
  write("main.ts", "dirty");
  const before = g.snapshot();
  write("main.ts", "dirty\nnew code");
  write(".env.local", "API_KEY=secret");
  write("app.ts", 'password="private"');
  const d = g.compare(before, g.snapshot());
  expect(d.pieces.map((x) => x.file).sort()).toEqual(["app.ts", "main.ts"]);
  expect(JSON.stringify(d)).not.toMatch(/private|original/);
  expect(g.manual("HEAD").pieces[0].code).toBe("original");
});
it("ignores consultation and recursive hooks", () => {
  event("UserPromptSubmit");
  event("Stop");
  process.env.AFTERCODE_INTERNAL = "1";
  event("UserPromptSubmit");
  write("other.ts", "42");
  event("Stop");
  delete process.env.AFTERCODE_INTERNAL;
  expect(all()).toHaveLength(0);
});
it("groups five turns, validates sources, supports split and merge", async () => {
  for (let i = 0; i < 5; i++) {
    event("UserPromptSubmit");
    write("main.ts", "change " + i);
    event("Stop");
  }
  expect(all()).toHaveLength(5);
  for (const t of all()) save({ ...t, due: 0 });
  const responses = [
    ...Array(5).fill({ same: true, state: "done" }),
    sample.report,
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: JSON.stringify(responses.shift()) } }],
      }),
    ),
  );
  for (let i = 0; i < 5; i++) await work(() => {});
  expect(all()).toHaveLength(1);
  const t = all()[0];
  expect(t.status).toBe("ready");
  expect(t.turns.length).toBe(5);
  expect(markdown(t)).toContain("mermaid");
  change(t.id, "split", undefined, 2);
  expect(task(t.id)?.turns.length).toBe(2);
  change(t.id, "merge", all().find((x) => x.id !== t.id)!.id);
  expect(task(t.id)?.turns.length).toBe(5);
  mock({});
  await work(() => {});
  expect(task(t.id)?.status).toBe("failed");
  change(t.id, "retry");
  mock(sample.report);
  await work(() => {});
  expect(task(t.id)?.status).toBe("ready");
});
it("Claude and compatible providers return valid structured output", async () => {
  mock(sample.report);
  expect(await generate({ ...cfg, provider: "claude" }, sample)).toEqual(
    sample.report,
  );
  expect(await ask(cfg, schema, "", {})).toEqual(sample.report);
  mock({
    ...sample.report,
    steps: [{ name: "x", detail: "", next: [], ref: 99 }],
  });
  await expect(generate(cfg, sample)).rejects.toThrow(/引用/);
});
it("preserves unrelated hooks and user data through uninstall", () => {
  const dir = mkdtempSync(join(tmpdir(), "codex-")),
    file = join(dir, "hooks.json");
  const run = (arg: string) =>
    execFileSync(process.execPath, [join(process.cwd(), "dist/cli.js"), arg], {
      cwd: root,
      env: { ...process.env, CODEX_HOME: dir },
    });
  writeFileSync(
    file,
    JSON.stringify({
      hooks: { Stop: [{ hooks: [{ command: "hello", type: "command" }] }] },
    }),
  );
  run("init");
  run("init");
  expect(JSON.parse(readFileSync(file, "utf8")).hooks.Stop.length).toBe(2);
  run("uninstall");
  expect(
    JSON.parse(readFileSync(file, "utf8")).hooks.Stop[0].hooks[0].command,
  ).toBe("hello");
  expect(all().length).toBe(1);
});
it("runs a stub Codex CLI subprocess with isolated read-only options", async () => {
  const dir = mkdtempSync(join(tmpdir(), "fake-codex-"));
  const { chmodSync } = await import("node:fs");
  const bin = join(dir, process.platform === "win32" ? "codex.cmd" : "codex");
  writeFileSync(
    join(dir, "stub.cjs"),
    `const fs=require('fs');const args=process.argv.slice(2);const input=fs.readFileSync(0,'utf8');if(!args.includes("read-only")||!args.includes("--output-schema")||!process.env.AFTERCODE_INTERNAL||!input.includes("patches"))process.exit(1);fs.writeFileSync("result.json",JSON.stringify(${JSON.stringify(sample.report)}))`,
  );
  writeFileSync(
    bin,
    process.platform === "win32"
      ? '@node "%~dp0stub.cjs" %*\r\n'
      : '#!/bin/sh\nexec node "$(dirname "$0")/stub.cjs" "$@"\n',
  );
  chmodSync(bin, 0o755);
  const old = process.env.PATH;
  process.env.PATH = dir + (process.platform === "win32" ? ";" : ":") + old;
  try {
    expect(await generate({ provider: "codex" }, sample)).toEqual(
      sample.report,
    );
  } finally {
    process.env.PATH = old;
  }
}, 15000);

it.each([false, true])(
  "keeps Stop evidence separate from unknowns through the provider and export (upstream=%s)",
  async (upstream) => {
    const input = structuredClone(sample);
    const report = input.report!;
    const qa = report.questions.find(
      (item) => item.q === "停止按钮如何工作？",
    )!;
    if (upstream) {
      const code = [
        "const upstream = new AbortController()",
        'res.once("close", () => upstream.abort())',
        "const stream = model.stream(message, { signal: upstream.signal })",
      ].join("\n");
      input.turns[0].pieces.push({
        file: "api/stream.ts",
        start: 42,
        removed: false,
        code,
        patch:
          "-for await (const chunk of model.stream(message)) {\n" +
          code
            .split("\n")
            .map((line) => "+" + line)
            .join("\n") +
          "\n+for await (const chunk of stream) {",
      });
      qa.a.text += " 服务端在连接关闭时向上游传递取消信号。";
      qa.a.refs.push(4);
      qa.unknown = "模型是否实际停止生成、是否继续计费，仍需上游证据。";
    }
    // This checks request and rendering fidelity, not a live model's reasoning.
    mock(report);
    const result = await generate(cfg, input);
    const request = JSON.parse(
      vi.mocked(fetch).mock.calls[0][1]!.body as string,
    ).messages[0].content;
    expect(request.includes("upstream.abort()")).toBe(upstream);
    expect(request).toContain("计费");
    const answer = markdown({ ...input, report: result })
      .split("### 停止按钮如何工作？")[1]
      .split("###")[0];
    expect(answer).toMatch(/已确认.*fetch.*#1.*#4/);
    expect(answer.includes("上游传递取消信号")).toBe(upstream);
    expect(answer.includes("#ref-5")).toBe(upstream);
    expect(answer).toMatch(/\[未知\].*停止生成.*计费/);
  },
);
