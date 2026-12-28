import { stopButton } from "./stop-button.js";
import { Command, Option } from "commander";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { cases } from "./cases.js";
import { run, input, digest, type Options, type Result } from "./runner.js";
import { html, compare } from "./report.js";
import type { Config } from "../model.js";

function read(path: string): Result {
  const r = JSON.parse(readFileSync(path, "utf8")) as Result;
  const subset = cases.filter(
    (c) => r.category === "all" || r.category === c.category,
  );
  if (
    r.version !== 1 ||
    !subset.length ||
    r.dataset !== digest(subset) ||
    digest(r.inputs) !== r.dataset ||
    r.rows.length > subset.length ||
    r.rows.some((row, i) => row.id !== subset[i].id) ||
    (r.complete && r.rows.length !== subset.length)
  )
    throw Error("Incompatible benchmark result");
  return r;
}
export function register(program: Command, getConfig: () => Config) {
  const bench = program
    .command("bench")
    .description("AfterCode Bench · 默认离线");
  bench
    .command("stop-button")
    .description("停止按钮双案例 · 默认离线导出，按文档人工评分")
    .option("--live", "调用已配置模型生成两份报告，可能消耗额度")
    .action(async ({ live }) => {
      console.log(
        JSON.stringify(
          await stopButton(live ? getConfig() : undefined),
          null,
          2,
        ),
      );
    });
  bench.command("list").action(() => {
    for (const c of cases) console.log(c.id, c.question);
  });
  bench
    .command("export")
    .description("导出不含参考答案的合成题目")
    .action(() => {
      console.log(
        JSON.stringify(
          Object.fromEntries(cases.map((c) => [c.id, input(c)])),
          null,
          2,
        ),
      );
    });
  bench
    .command("run")
    .addOption(
      new Option("--mode <mode>")
        .choices(["fixture", "replay", "model", "report"])
        .default("fixture"),
    )
    .option("--category <name>")
    .option("--file <path>", "回放 JSON")
    .option("--model <name>")
    .option("--prompt <id>", "v1 / v2", "v2")
    .option("--judge", "增加可读性评审")
    .option("--live", "允许调用已配置模型并消耗额度")
    .option("--out <directory>", "输出目录", "bench-results")
    .action(async (o: Options & { live?: boolean; out: string }) => {
      if ((o.mode === "model" || o.mode === "report") && !o.live)
        throw Error("真实调用需要 --live，可能产生费用");
      const cfg = getConfig();
      const result = await run(o, cfg);
      const dir = join(
        o.out,
        result.created.replaceAll(":", "-") + "-" + result.mode,
      );
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "result.json"), JSON.stringify(result, null, 2));
      writeFileSync(join(dir, "index.html"), html(result));
      console.log(result.mode, result.model, result.category, result.metrics);
      console.log(
        "Contrast:",
        result.contrast.passed.length,
        "/",
        result.contrast.passed.length + result.contrast.missed.length,
      );
      console.log(join(dir, "index.html"));
      if (!result.complete)
        throw Error("评测中断，已保存部分结果，请检查登录、模型和响应格式");
    });
  bench
    .command("report <result>")
    .description("从 result.json 生成离线 HTML")
    .option("--out <path>", "HTML 文件", "bench-report.html")
    .action((file, o) => {
      const r = read(file);

      writeFileSync(o.out, html(r), { flag: "wx" });
      console.log(o.out);
    });
  bench
    .command("compare <baseline> <candidate>")
    .option("--fail-on-regression")
    .action((a, b, o) => {
      const { metrics, regressions, contrast } = compare(read(a), read(b));
      console.table(metrics);
      console.log("Contrast:", contrast);
      console.log("New discrepancies:", regressions);
      if (
        o.failOnRegression &&
        (regressions.length ||
          metrics.some((m) => m.delta !== null && m.delta < 0))
      )
        process.exitCode = 1;
    });
}
