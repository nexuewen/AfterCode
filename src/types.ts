import { z } from "zod";
import type { Piece } from "./git.js";
const s = z.string();
const fact = z.object({
  text: s,
  confidence: z.enum(["已确认", "推断", "未知"]),
  refs: z.array(z.number().int()),
});
export const schema = z.object({
  title: s,
  summary: s,
  before: z.array(s),
  steps: z
    .array(
      z.object({
        name: s,
        detail: s,
        ref: z.number().int(),
        next: z.array(z.number().int()),
      }),
    )
    .min(1),
  decisions: z.array(fact),
  impact: z.array(fact),
  risks: z.array(fact),
  questions: z
    .array(z.object({ q: s, a: fact, unknown: s.nullable() }))
    .min(5)
    .max(8),
});
export type Report = z.infer<typeof schema> & {
  quality?: { source: "static"; reasons: string[] };
};
export type Turn = {
  prompt: string;
  last: string;
  pieces: Piece[];
  limited: boolean;
};
export type Task = {
  id: string;
  root: string;
  session: string;
  turns: Turn[];
  status: "queued" | "working" | "ready" | "held" | "failed";
  time: number;
  due: number;
  archived: boolean;
  seen: boolean;
  report?: Report;
  error?: string;
  force?: boolean;
};
export const pieces = (t: Task) => t.turns.flatMap((x) => x.pieces);
export const title = (t: Task) =>
  t.report?.title || t.turns[0].prompt.slice(0, 54) || "工作区变更";
