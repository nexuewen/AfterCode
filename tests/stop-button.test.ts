import { Command } from "commander";
import { afterEach, expect, it, vi } from "vitest";
import { register } from "../src/benchmark/cli";
import * as model from "../src/model";
import { sample } from "../src/sample";

afterEach(() => vi.restoreAllMocks());

async function runPair(...args: string[]) {
  const program = new Command();
  const cfg = { provider: "codex" as const };
  const config = vi.fn(() => cfg);
  const generate = vi
    .spyOn(model, "generate")
    .mockResolvedValue(sample.report!);
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  register(program, config);
  await program.parseAsync(["bench", "stop-button", ...args], { from: "user" });
  return { config, generate, pair: JSON.parse(log.mock.calls[0][0]) };
}

it("exports the same Stop question and client, with forwarding only in B", async () => {
  const {
    config,
    generate,
    pair: [a, b],
  } = await runPair();
  expect(config).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
  expect([a.id, b.id]).toEqual(["A", "B"]);
  expect(a.prompt).toBe("How does the Stop button work?");
  expect(b.prompt).toBe(a.prompt);
  expect(a.pieces).toEqual([b.pieces[0]]);
  expect(b.pieces).toHaveLength(2);
  const [client, route] = b.pieces;
  expect(client.file).toBe("src/chat.ts");
  const lines = client.code.split("\n");
  expect(lines[3]).toContain('addEventListener("click"');
  expect(lines[4]).toContain("active?.abort()");
  expect(lines[12]).toContain('fetch("/api/reply"');
  expect(lines[15]).toContain("signal: controller.signal");
  expect(route.file).toBe("app/api/reply/route.ts");
  expect(route.code.split("\n")[2]).toContain("await fetch(");
  expect(route.code.split("\n")[5]).toContain("signal: request.signal");
});

it("runs separate report tasks without including the scoring guide", async () => {
  const { generate, pair } = await runPair("--live");
  expect(generate).toHaveBeenCalledTimes(2);
  for (const [i, [cfg, task]] of generate.mock.calls.entries()) {
    expect(cfg.provider).toBe("codex");
    const { id, report, ...turn } = pair[i];
    expect(report).toEqual(sample.report);
    expect(task.turns).toEqual([turn]);
    expect(turn.last).toBe("");
    for (const piece of turn.pieces)
      expect(piece.patch).toBe(
        piece.code
          .split("\n")
          .map((line: string) => "+" + line)
          .join("\n"),
      );
  }
});
