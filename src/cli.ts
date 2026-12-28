#!/usr/bin/env node
import { register } from "./benchmark/cli.js";
import { Command } from "commander";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import spawn from "cross-spawn";
import { setTimeout as pause } from "node:timers/promises";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import open from "open";
import {
  all,
  change,
  config,
  create,
  get,
  home,
  hook,
  save,
  set,
  task,
  work,
} from "./store.js";
import { key, type Config } from "./model.js";
import { repo } from "./git.js";
import { sample } from "./sample.js";
import { markdown } from "./export.js";
import { title, type Task } from "./types.js";

const cli = fileURLToPath(import.meta.url),
  url = "http://127.0.0.1:48321";
const hooks = join(
  process.env.CODEX_HOME || join(homedir(), ".codex"),
  "hooks.json",
);
function install(enable: boolean) {
  const root = repo(process.cwd()).root;
  const file = existsSync(hooks) ? JSON.parse(readFileSync(hooks, "utf8")) : {};
  file.hooks ??= {};
  const roots = new Set(get<string[]>("roots") || []);
  if (enable) roots.add(root);
  else roots.delete(root);
  for (const name of ["UserPromptSubmit", "Stop"]) {
    const groups = file.hooks[name] || [];
    file.hooks[name] = groups.filter(
      (g: any) =>
        !(
          g.hooks?.length === 1 &&
          g.hooks[0].command?.endsWith(" hook --aftercode")
        ),
    );
    if (roots.size)
      file.hooks[name].push({
        hooks: [
          {
            type: "command",
            command:
              (process.platform === "win32"
                ? "node"
                : '"' + process.execPath + '"') +
              ' "' +
              cli.replaceAll("\\", "/") +
              '" hook --aftercode',
            timeout: 15,
          },
        ],
      });
  }
  mkdirSync(join(hooks, ".."), { recursive: true });
  writeFileSync(hooks, JSON.stringify(file, null, 2));
  set("enabled:" + root, enable);
  set("roots", [...roots]);
  console.log(
    enable
      ? "请在 Codex 设置 → Hooks 审核并信任。会将脱敏后的对话摘录与补丁交给 " +
          config().provider +
          " 分析。"
      : "已移除当前项目集成，历史报告保留。",
  );
}
function spawnSelf(cmd: string) {
  spawn(process.execPath, [cli, cmd], {
    cwd: home,
    windowsHide: true,
    detached: true,
    stdio: "ignore",
  }).unref();
}
async function launch(id = "") {
  try {
    await fetch(url + "/health", { signal: AbortSignal.timeout(800) });
  } catch {
    spawnSelf("serve");
    await pause(900);
  }
  await open(url + (id ? "#" + id : ""));
}
async function notify(t: Task) {
  if (process.platform === "win32") {
    const { default: n } = await import("node-notifier");
    n.notify(
      { title: "AfterCode · 实现讲解已生成", message: title(t), wait: true },
      (_, response) => {
        if (/click|activate/i.test(response)) void launch(t.id);
      },
    );
  }
}
function server() {
  const app = new Hono();
  app.use("*", async (c, next) => {
    if (
      c.req.header("host") !== "127.0.0.1:48321" ||
      (c.req.method !== "GET" && c.req.header("origin") !== url)
    )
      return c.text("Forbidden", 403);
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'",
    );
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/sample.md", (c) => {
    c.header(
      "Content-Disposition",
      "attachment; filename=aftercode-example.md",
    );
    return c.text(markdown(sample));
  });
  app.get("/health", (c) => c.text("AfterCode"));
  app.get("/api/tasks", (c) =>
    c.json({
      tasks: all().map((t) => ({
        ...t,
        turns: t.turns.map((turn, i) => ({
          prompt: i === 0 ? turn.prompt.slice(0, 54) : "",
        })),
        report: t.report && {
          title: t.report.title,
          summary: t.report.summary,
        },
      })),
      config: config(),
    }),
  );
  app.get("/api/tasks/:id", (c) => {
    const t = task(c.req.param("id"));
    return t ? c.json(t) : c.notFound();
  });
  app.get("/api/export/:id", (c) => {
    const t = task(c.req.param("id"));
    if (!t?.report) return c.notFound();
    c.header(
      "Content-Disposition",
      "attachment; filename=aftercode-" + t.id + ".md",
    );
    return c.text(markdown(t));
  });
  app.post("/api/tasks/:id", async (c) => {
    const { action, other, index } = await c.req.json();
    try {
      change(c.req.param("id"), action, other, index);
      if (action !== "seen") spawnSelf("worker");
      return c.json({ ok: true });
    } catch (e) {
      return c.text(String(e), 400);
    }
  });
  app.use(
    "*",
    serveStatic({
      root: fileURLToPath(new URL("../public/", import.meta.url)),
    }),
  );
  serve({ fetch: app.fetch, port: 48321, hostname: "127.0.0.1" });
}
const program = new Command().name("aftercode");
register(program, config);
program.command("init").action(() => install(true));
program.command("uninstall").action(() => install(false));
program
  .command("hook", { hidden: true })
  .option("--aftercode")
  .action(() => {
    try {
      if (hook(JSON.parse(readFileSync(0, "utf8")))) spawnSelf("worker");
    } catch {
      set("hookError", new Date().toISOString());
    }
  });
program.command("worker", { hidden: true }).action(async () => {
  while (true) {
    if (
      await work((t) => {
        void notify(t).catch(() => {});
      })
    )
      continue;
    const pending = all().filter((t) => t.status === "queued");
    if (!pending.length) break;
    await pause(
      Math.max(2000, Math.min(...pending.map((t) => t.due - Date.now()))),
    );
  }
});
program.command("serve").action(server);
program.command("open").action(async () => {
  spawnSelf("worker");
  await launch();
});
program.command("history").action(() => {
  for (const t of all()) console.log(t.id, t.status, title(t));
});
program.command("export <id>").action((id) => {
  const t = task(id);
  if (!t?.report) throw Error("报告未生成");
  writeFileSync("aftercode-" + t.id + ".md", markdown(t), { flag: "wx" });
});
program
  .command("analyze")
  .option("--commit <ref>")
  .action(async (opts) => {
    const git = repo(process.cwd()),
      delta = git.manual(opts.commit);
    if (!delta.pieces.length) throw Error("没有可分析的文本变更");
    const t = create(
      git.root,
      "manual",
      {
        ...delta,
        prompt: opts.commit ? "提交 " + opts.commit : "工作区变更",
        last: "",
      },
      true,
    );
    save(t);
    while (["queued", "working"].includes(task(t.id)?.status || ""))
      if (!(await work(() => {}))) await pause(1000);
    const result = task(t.id)!;
    if (result.error) throw Error(result.error);
    console.log(t.id);
    await launch(t.id);
  });
program
  .command("config <provider>")
  .option("--base <url>")
  .option("--model <name>")
  .option("--save-key", "从 AFTERCODE_API_KEY 保存到系统凭据库")
  .action(async (provider, opts) => {
    if (!["codex", "openai", "claude"].includes(provider))
      throw Error("请选择 codex / openai / claude");
    const cfg: Config =
      provider === "codex"
        ? { provider }
        : {
            provider,
            base:
              opts.base ||
              (provider === "claude"
                ? "https://api.anthropic.com/v1"
                : "https://api.openai.com/v1"),
            model: opts.model,
          };
    if (provider !== "codex" && !opts.model) throw Error("请提供 --model");
    if (opts.saveKey) {
      if (!process.env.AFTERCODE_API_KEY) throw Error("缺少 AFTERCODE_API_KEY");
      await (await key(cfg)).setPassword(process.env.AFTERCODE_API_KEY);
    }
    set("config", cfg);
    console.log(cfg);
  });
program.command("doctor").action(() => {
  console.log({
    node: process.version,
    git: spawn.sync("git", ["--version"]).status === 0,
    codexLogin: spawn.sync("codex", ["login", "status"]).status === 0,
    home,
    hooks: existsSync(hooks),
    roots: get("roots"),
    lastHookError: get("hookError"),
    config: config(),
  });
});
await program.parseAsync().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
