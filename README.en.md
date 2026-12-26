# AfterCode

[中文](README.md) · [Sample](examples/report.md) · [Contributing](CONTRIBUTING.md)

Turn a Codex feature into an interactive walkthrough with linked source snapshots, design tradeoffs, review questions and Mermaid Markdown exports. Reports and UI are in Chinese.

![Walkthrough](examples/demo.gif)

## Windows preview

Use Node 24, Git, Codex Desktop with Hooks, and an authenticated Codex CLI on PATH. Install the local archive with `npm install -g ./aftercode-0.1.0.tgz`. Run `aftercode doctor` and `aftercode open` for the built-in sample. From a trusted Git worktree run `aftercode init`, then review and trust the commands in Codex Settings → Hooks.

The collector captures a baseline on UserPromptSubmit and queues changed snippets on Stop. Allow two minutes plus model time. Follow-ups can merge in the same session. Retry, merge or split reports in the local reader. Use `aftercode analyze --commit HEAD` for an existing commit, `aftercode history` to find IDs and `aftercode export ID` for Markdown. Run `aftercode uninstall` per worktree before removing the package.

## Privacy

Prompt excerpts, assistant replies, paths and patches go to your chosen model. Codex CLI consumes quota. For an explicit alternative, set AFTERCODE_API_KEY and run `aftercode config openai --model gpt-4.1-mini --save-key` or `aftercode config claude --model claude-sonnet-4-6 --save-key`. Override the API root with --base. Clear the environment variable after saving. Switch back with `aftercode config codex`. No automatic provider fallback.

Snapshots and history remain in plaintext in %LOCALAPPDATA%/AfterCode. Other local processes can access the loopback web server. Redaction is best effort. Avoid sensitive repositories. Concurrent edits can mix, large files can be skipped and model conclusions can be wrong. Native Windows integrations and live providers still require validation.
