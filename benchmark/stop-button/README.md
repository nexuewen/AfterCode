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
