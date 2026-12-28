# Contributing

Use Node 24 and pnpm 11. Run pnpm install --frozen-lockfile, pnpm build, pnpm check and pnpm test. For the browser test, install Chromium with pnpm exec playwright install chromium, start node dist/cli.js serve with an isolated AFTERCODE_HOME and run node tests/browser.mjs in another terminal.

Keep tests deterministic with synthetic data. Never attach real session logs, database files, tokens or private source. Include a regression test and screenshots for visible changes.

## Windows release checklist

1. Use a disposable repository under a path containing spaces and Chinese characters. Verify doctor and CLI sign-in. Install twice, trust both Hooks and leave one earlier change uncommitted.
2. Ask a question, then implement one feature over five edits including a failed check. Expect no report for the question and just one final report without the earlier change.
3. Confirm notification click-through, read-only Codex execution, no recursive events, history after restart and offline Markdown. Recheck with an explicitly selected API and Windows Credential Manager.
4. Test two concurrent worktrees, a dropped network connection, a retry, and uninstall while preserving unrelated hooks.
5. For five real features prepare five factual questions each before reading. Score the developer after three minutes without the report. Target at least four correct per feature. Record misses and compare against source.

For evaluation cases, follow the [AfterCode Bench guide](benchmark/README.md). Use original synthetic snippets and test all three variants with the same question. Keep reference answers out of model inputs.
