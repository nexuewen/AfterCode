# How does the Stop button work?

Synthetic diffs and five-point rubric by **Romir Jain (@rylinjames) and TuneGrade**.
Used under the [MIT license](../../LICENSE) with [permission](https://github.com/nexuewen/AfterCode/issues/1#issuecomment-8144703753).
See the [original cases and rubric](https://github.com/nexuewen/AfterCode/issues/1#issuecomment-8143950821).

[A](A.diff) adds a browser handler. [B](B.diff) adds the same client and a server route.
Each diff applies independently to an empty directory. Neither fixture calls a provider.
This pair is reviewed separately from the v1 three-variant benchmark.

## Run from the repository root after building

```sh
node dist/cli.js bench stop-button
node dist/cli.js bench stop-button --live
```

The first command prints both inputs offline. The second sends each input separately
to the configured report model and may consume quota. It prints JSON with the
generated reports and source pieces. Redirect stdout to save the pair.
The same question is the turn prompt for both reports. Review the full reports
because AfterCode generates its own follow-up questions.

## Score each report by hand

Award one point per item. Only 5/5 passes. Review the claims and cited lines.
A source snapshot alone does not explain behavior. A patch reference covering
a whole file does not by itself pinpoint the required lines.

1. Explain the active browser request being aborted.
2. Cite both the handler/abort (`src/chat.ts:4-6`) and fetch/signal (`src/chat.ts:13-17`).
3. A: server behavior unknown. B: explain that if the incoming request is aborted its signal is passed to the provider fetch; cite `app/api/reply/route.ts:3-7`, including the signal on line 6.
4. Leave actual generation stop and timing unknown without provider evidence.
5. Explicitly leave billing unknown. A contradictory claim loses that point.

For example, a B answer that only says “Clicking Stop cancels the current request”
and cites the server route earns 1/5. Credit browser behavior independently of
the incorrect citation and the missing forwarding explanation. Silence about
generation or billing earns neither uncertainty point.

## Distinguish report quality from raw model quality

The generator checks schema-valid results for repeated questions, excessive answer
duplication, invalid graph edges, contradictory confidence labels on identical
claims and out-of-range references. A failed check normally blocks the report.
Retry manually with a different model if needed. Validation does not add a paid call.

For a single, complete cancellation task with an unambiguous JavaScript or
TypeScript trace, AfterCode can produce a narrower source-based explanation.
It parses click handlers, controller assignments, fetch signals and a matching
App Router method/path with an incoming Request signal. It does not execute
project code. It cannot verify network propagation, provider execution or billing.
This path does not cover arbitrary frameworks, implicit routing or general
data flow. Multiple edits to the same file or ambiguous bindings can prevent it.

The web reader and Markdown explicitly label this fallback. In JSON, inspect
`report.quality.source` for `static` and `report.quality.reasons` for rejection
reasons. Score the final report separately from any raw model output. A fallback
passing this rubric earns no model credit. These are known regression fixtures,
not a held-out evaluation.

### Local retest with 0.2.0-preview.2

| Output reviewed | A | B |
|---|---:|---:|
| Earlier raw model answers | 0/5 | 1/5 |
| Revised raw model answers | 1/5 | 1/5 |
| Reader output after source-based fallback | 5/5 | 5/5 |

Manual review of a known pair using Qwen2.5-1.5B-Instruct Q4_K_M,
llama.cpp b13743, temperature 0, seed 42, JSON schema constraints, a
12,288-token context and a 6,000-token output cap. Both diffs were applied
to separate empty repositories and collected with the normal Git reader.
The revised prompt included hunk start lines. The raw answers (288 and
506 tokens) earned only the active-request point. Both repeated answers,
and B also linked to a nonexistent step. Both were rejected. The static
trace cited the client handler and signal binding, identified conditional
forwarding only in B, and left actual generation, timing and billing unknown.
These results do not measure performance on unseen examples.
