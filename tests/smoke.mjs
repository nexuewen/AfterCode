import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:48321";
const home = mkdtempSync(join(tmpdir(), "aftercode-browser-"));
const proc = spawn(
  process.execPath,
  [resolve(process.env.TEST_CLI || "dist/cli.js"), "serve"],
  {
    cwd: home,
    env: { ...process.env, AFTERCODE_HOME: home },
    stdio: "inherit",
  },
);
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(base + "/health").catch(() => false)) break;
    await pause(200);
  }
  assert.equal(proc.exitCode, null);
  assert.match(await (await fetch(base + "/sample.md")).text(), /mermaid/);
  assert.equal(
    (
      await fetch(base + "/api/tasks/a", {
        method: "POST",
        headers: { Origin: "https://example.org" },
      })
    ).status,
    403,
  );
  await import("./browser.mjs");
} finally {
  proc.kill();
}
