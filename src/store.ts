import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { homedir } from "node:os";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { clean, repo, type Snapshot } from "./git.js";
import { ask, generate, type Config } from "./model.js";
import { title, type Task, type Turn } from "./types.js";

export const home =
  process.env.AFTERCODE_HOME ||
  join(process.env.LOCALAPPDATA || homedir(), "AfterCode");
mkdirSync(home, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(home, "data.db"));
db.exec(
  "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT)",
);
export function get<T>(k: string) {
  const row = db.prepare("SELECT v FROM kv WHERE k=?").get(k);
  return row ? (JSON.parse(String(row.v)) as T) : undefined;
}
export function set(k: string, v: unknown) {
  db.prepare("INSERT OR REPLACE INTO kv VALUES (?,?)").run(
    k,
    JSON.stringify(v),
  );
}
export const config = () =>
  get<Config>("config") || ({ provider: "codex" } as Config);
export function all(): Task[] {
  return db
    .prepare("SELECT v FROM kv WHERE k LIKE 'task:%'")
    .all()
    .map((row) => JSON.parse(String(row.v)))
    .sort((a, b) => b.time - a.time);
}
export function task(id: string) {
  return get<Task>("task:" + id);
}
export function save(t: Task) {
  set("task:" + t.id, t);
}
export function create(
  root: string,
  session: string,
  turn: Turn,
  immediate = false,
): Task {
  const now = Date.now();
  return {
    id: randomUUID(),
    root,
    session,
    turns: [turn],
    time: now,
    due: now + (immediate ? 0 : 120000),
    status: "queued",
    archived: immediate,
    seen: false,
    force: immediate,
  };
}
type Event = {
  cwd: string;
  session_id: string;
  hook_event_name: string;
  prompt?: string;
  last_assistant_message?: string;
};
export function hook(e: Event) {
  if (process.env.AFTERCODE_INTERNAL || !e.session_id || !e.cwd) return;
  const git = repo(e.cwd);
  if (!get("enabled:" + git.root)) return;
  const session = JSON.stringify([git.root, e.session_id]);
  const key = "base:" + session;
  type Base = { snap: Snapshot; prompt: string };
  const base = get<Base>(key);
  if (e.hook_event_name === "UserPromptSubmit") {
    set(key, {
      snap: git.snapshot(),
      prompt: clean((base?.prompt || "") + "\n" + (e.prompt || ""))
        .trim()
        .slice(-2500),
    });
    return;
  }
  if (!base?.snap || e.hook_event_name !== "Stop") return;
  const snap = git.snapshot(),
    delta = git.compare(base.snap, snap);
  const last = clean(e.last_assistant_message || "").slice(-2000);
  const committed = base.snap.head !== snap.head;
  set(
    key,
    delta.pieces.length
      ? null
      : { prompt: (base.prompt + "\n" + last).slice(-2000) },
  );
  if (!delta.pieces.length) {
    if (
      committed ||
      /任务完成|可以了|已提交|committed/i.test(last + base.prompt)
    ) {
      const prev = all().find((t) => t.session === session && !t.archived);
      if (prev) {
        for (const row of all())
          if (row.session === session && row.status === "queued") {
            row.due = Date.now();
            save(row);
          }
        prev.archived = true;
        if (prev.status === "held") {
          prev.force = true;
          prev.status = "queued";
          prev.error = undefined;
        }
        if (prev.status !== "working") prev.due = Date.now();
        save(prev);
        set(key, null);
        return true;
      }
    }
    return;
  }
  const t = create(git.root, session, { ...delta, prompt: base.prompt, last });
  // A prompt explicitly switching tasks should flush the previous batch.
  if (/接下来|另一个需求|new task/i.test(base.prompt)) {
    for (const row of all())
      if (row.session === session && row.status === "queued") {
        row.due = t.time;
        save(row);
      }
  }
  if (committed || /已提交|committed/i.test(last)) {
    for (const row of all())
      if (row.session === session && row.status === "queued") {
        row.due = t.time;
        save(row);
      }
    t.due = t.time;
    t.archived = true;
  }
  save(t);
  return true;
}
export function edit(
  id: string,
  action: string,
  other?: string,
  index?: number,
) {
  const t = task(id);
  if (!t) throw Error("报告不存在");
  if (action === "seen") {
    t.seen = true;
    save(t);
    return;
  }
  if (t.status === "working") throw Error("正在分析");
  if (action === "merge") {
    const b = task(other || "");
    if (!b || b.root !== t.root || b.id === id || b.status === "working")
      throw Error("无法合并");
    t.turns =
      b.time < t.time ? [...b.turns, ...t.turns] : [...t.turns, ...b.turns];
    db.prepare("DELETE FROM kv WHERE k=?").run("task:" + b.id);
  } else if (action === "split") {
    if (
      !index ||
      !Number.isInteger(index) ||
      index >= t.turns.length ||
      index < 1
    )
      throw Error("请指定拆分轮次");
    const tail = t.turns.splice(index);
    save({ ...create(t.root, t.session, tail[0], true), turns: tail });
  } else if (action !== "retry") throw Error("未知操作");
  save({
    ...t,
    report: undefined,
    error: undefined,
    status: "queued",
    force: true,
    due: Date.now(),
  });
}
function transaction<T>(fn: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export const change = (...args: Parameters<typeof edit>) =>
  transaction(() => edit(...args));
const decision = z.object({
  same: z.boolean(),
  state: z.enum(["done", "pending", "trivial"]),
});
export async function work(notify: (t: Task) => void) {
  const t = transaction(() => {
    const list = all();
    for (const row of list)
      if (row.status === "working" && row.due < Date.now()) {
        row.status = "failed";
        row.error = "分析中断，请重试";
        save(row);
      }
    const next = list
      .reverse()
      .find(
        (row) =>
          row.status === "queued" &&
          row.due <= Date.now() &&
          !list.some(
            (x) => x.session === row.session && x.status === "working",
          ),
      );
    if (next) {
      next.status = "working";
      next.due = Date.now() + 600000;
      save(next);
    }
    return next;
  });
  if (!t) return false;
  try {
    const cfg = config();
    if (!t.force) {
      const prev = all().find(
        (x) =>
          x.session === t.session &&
          x.time < t.time &&
          !x.archived &&
          x.status !== "queued",
      );
      const turn = t.turns[0];
      const result = await ask(
        cfg,
        decision,
        "same 表示本轮是上一需求的补充修复或延续。state 指本轮是否已完成 done，仍有错误或等待确认 pending，仅格式或无意义修改 trivial。",
        {
          previous: prev && [title(prev), prev.turns.at(-1)?.last],
          prompt: turn.prompt,
          last: turn.last,
          files: turn.pieces.map((p) => p.file),
        },
      );
      if (result.state === "trivial" && (!prev || !result.same)) {
        if (prev?.error === "等待归并") change(prev.id, "retry");
        db.prepare("DELETE FROM kv WHERE k=?").run("task:" + t.id);
        return true;
      }
      if (prev)
        transaction(() => {
          const old = task(prev.id);
          if (!old || old.status !== prev.status || old.archived) return;
          if (result.same) {
            db.prepare("DELETE FROM kv WHERE k=?").run("task:" + t.id);
            t.id = old.id;
            t.turns.unshift(...old.turns);
            save(t);
          } else {
            old.archived = true;
            if (old.status === "held" && old.error === "等待归并") {
              old.force = true;
              old.status = "queued";
              old.due = Date.now();
            }
            save(old);
          }
        });
      if (result.state === "pending") {
        t.status = "held";
        save(t);
        return true;
      }
      if (
        !t.archived &&
        all().some(
          (x) =>
            x.session === t.session && x.status === "queued" && x.time > t.time,
        )
      ) {
        t.status = "held";
        t.error = "等待归并";
        save(t);
        return true;
      }
    }
    t.report = await generate(cfg, t);
    t.status = "ready";
    t.archived = task(t.id)?.archived || t.archived;
    save(t);
    notify(t);
  } catch (e) {
    t.status = "failed";
    t.error =
      e instanceof SyntaxError ? "模型返回无效 JSON" : String(e).slice(0, 160);
    save(t);
  }
  return true;
}
