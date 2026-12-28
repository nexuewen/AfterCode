import { readFileSync } from "node:fs";
import { parsePatch } from "diff";
import { generate, type Config } from "../model.js";
import { reportTask } from "./runner.js";

export async function stopButton(cfg?: Config) {
  const results = [];
  for (const id of ["A", "B"]) {
    const url = new URL(
      `../../benchmark/stop-button/${id}.diff`,
      import.meta.url,
    );
    const pieces = parsePatch(readFileSync(url, "utf8")).map((file) => {
      const [hunk] = file.hunks;
      if (!file.newFileName || file.hunks.length !== 1 || hunk.oldLines !== 0)
        throw Error("Expected a single new-file hunk");
      return {
        file: file.newFileName.replace(/^b\//, ""),
        start: hunk.newStart,
        removed: false,
        code: hunk.lines.map((line) => line.slice(1)).join("\n"),
        patch: hunk.lines.join("\n"),
      };
    });
    const task = reportTask("How does the Stop button work?", pieces);
    const report = cfg ? await generate(cfg, task) : undefined;
    results.push({ id, ...task.turns[0], report });
  }
  return results;
}
