# AfterCode

[中文](README.md) · [Download v0.1.0](https://github.com/nexuewen/AfterCode/releases/tag/v0.1.0) · [Sample report](examples/report.md) · [Contributing](CONTRIBUTING.md)

[AfterCode Bench · 30 synthetic cases and offline replay](benchmark/README.md#english-quick-start) (build from source)

**Your AI wrote the code. Can you explain how it works?**

AfterCode is an open-source, feature-level implementation walkthrough tool for Codex developers. It turns related Git changes into a Chinese-language report with clickable source references, helping you understand AI-written code, prepare for reviews, and keep a reusable engineering journal.

**[Try the live demo (no installation)](https://nexuewen.github.io/AfterCode/?lang=en) · [Download the installable archive (.tgz)](https://github.com/nexuewen/AfterCode/releases/download/v0.1.0/aftercode-0.1.0.tgz) · [Read the sample without installing](examples/report.md)**

> v0.1.0 technical preview · MIT · Targets native Windows 10/11 desktop. The current local product UI and generated reports are in Chinese. Real Codex Desktop integration, account quotas, and paid model providers still need hands-on validation.

![AfterCode demo: switch between an interactive flowchart, source snapshots, and technical Q&A](examples/demo.gif)

## Quick tour: no model or project required

Not ready to install? [Open the interactive demo](https://nexuewen.github.io/AfterCode/?lang=en) to explore the flowchart, source snapshots, and technical Q&A. No installation, sign-in, or model calls are required. The demo uses a synthetic sample, does not read your project or account, and does not generate new reports. You can also watch the GIF above or read the [complete sample Markdown](examples/report.md).

To try the local workspace on Windows 10/11, install Node.js first (22.13 or later; 24 LTS recommended).

1. Download [`aftercode-0.1.0.tgz`](https://github.com/nexuewen/AfterCode/releases/download/v0.1.0/aftercode-0.1.0.tgz) under Assets on the [v0.1.0 release page](https://github.com/nexuewen/AfterCode/releases/tag/v0.1.0).
2. Open PowerShell in the download directory, install, and launch:

   ```powershell
   npm install -g ./aftercode-0.1.0.tgz
   aftercode open
   ```

3. Your browser opens the local workspace (`http://127.0.0.1:48321`). Click “示例报告” (Sample report), select a flowchart node, click “查看源码” (View source), expand the technical Q&A, and try “导出 Markdown” (Export Markdown). You can also open the [local sample report](http://127.0.0.1:48321/#sample) once the service is running.

The built-in sample needs no Git project, Codex login, Hooks, API key, or model call on a first run. Installing dependencies may require internet access. Because `aftercode open` also starts the background queue, existing pending real tasks may trigger model calls. For a model-free tour, use a fresh installation environment with no pending tasks, try the [online demo](https://nexuewen.github.io/AfterCode/?lang=en), or read the static example.

This is an npm-installable archive published on GitHub Releases; no source build is required. These instructions do not assume that a package of the same name has been published to the npm registry.

## Why AfterCode?

Codex can implement a feature, but a diff alone rarely answers how it works, why it was built that way, or what else might be affected. AfterCode focuses on **understanding and revisiting the code after it has been written**, rather than generating more code.

| The problem | How AfterCode helps |
|---|---|
| An AI changed several files; where should I start reading? | An interactive implementation flowchart links each step to saved changed code snippets. |
| A feature took several rounds of fixes and follow-ups. | Git before-and-after snapshots capture turn-level changes; related rounds within a session can be grouped into a feature-level report. |
| I need to distinguish evidence from model guesses. | Design decisions, impact, edge cases, and answers use confidence labels (confirmed / inferred / unknown) and link to available code references. |
| I need to revisit or hand off the implementation later. | Keep a local report history and export Markdown with a Mermaid diagram and patches. |

A Git diff shows what changed. A one-off AI explanation usually requires you to select the context yourself. AfterCode aims to connect **feature context, change evidence, interactive explanations, and durable reports**. It is not a replacement for Git, tests, code review, or human judgment.

## What a report looks like

The repository includes a synthetic example: [Real-time streaming for an AI chat](examples/report.md).

- **Implementation flow:** compare the previous wait-for-the-full-response flow with the request, SSE streaming, incremental rendering, and stop-generation paths.
- **Source references:** jump from the streaming step to the example's `api/stream.ts:42` snapshot to see how SSE events are written, or from the stop step to the `AbortController` snippet.
- **Design decisions and limits:** why SSE? That is an inference from the snippets. Does canceling a browser request stop model-side billing? The snippets cannot establish that, so it is marked unknown.
- **Technical Q&A and export:** explore event boundaries, cancellation, reconnection, and other questions, then export the report as Markdown with code patches.

The local reader offers three reading modes: “30-second overview,” “3-minute understanding,” and “Dive into source.” These are interface labels, not validated promises about learning time or outcomes.

## Use it with a real Codex project

**Before enabling automatic analysis, read [Data boundaries and privacy](#data-boundaries-and-privacy).** Analysis sends selected data to your configured model and may consume quota or incur charges.

### 1. Check your environment

In addition to Node.js 22.13+ (24 LTS recommended), install Git and Codex Desktop with Hooks support. Default analysis also requires an up-to-date, authenticated Codex CLI on your PATH.

```powershell
aftercode doctor
codex login status
# If not signed in
codex login
```

Default Codex analysis uses a separate read-only CLI task and may consume subscription quota.

### 2. Enable one trusted Git worktree

Open PowerShell in your Git project directory:

```powershell
aftercode init
```

Review and trust both commands in Codex Desktop → Settings → Hooks. Enable each worktree separately. The tool writes to `%USERPROFILE%\.codex\hooks.json` by default and respects `CODEX_HOME`. If the desktop app cannot find Node or Git after installation, restart it to refresh PATH.

### 3. Complete a feature that changes code

```mermaid
flowchart LR
    A["UserPromptSubmit: Git baseline"] --> B["Codex edits code"]
    B --> C["Stop: compare changed snippets"]
    C --> D["Queue: model classification and grouping"]
    D --> E["Local interactive report"]
    E --> F["Markdown export"]
```

- Turns with changes are normally queued for about two minutes before classification; committing can bring processing forward. Model analysis then takes additional time.
- Related follow-ups and fixes in the same session can be grouped. Unresolved errors may hold a report; turns without meaningful changes may produce no report.
- Run `aftercode open` to see history, queued tasks, or failures. Retry, merge reports from the same project, or split by turn at the bottom of the reader. Windows notifications depend on OS notification permissions and still need native validation.

### 4. Review existing changes without Hooks

To generate a report for existing changes in a trusted Git project, run either command (**uses your selected model**):

```powershell
aftercode analyze --commit HEAD
# Or analyze all readable worktree changes against HEAD, including pre-existing edits
aftercode analyze
```

## Commands

| Command | What it does |
|---|---|
| `aftercode open` | Open the local workspace and start the background queue. |
| `aftercode doctor` | Check Node, Git, CLI login, Hooks configuration, and enabled projects. |
| `aftercode init` | Enable Hooks integration for the current Git worktree. |
| `aftercode analyze` | Analyze readable worktree changes against HEAD, including pre-existing edits. |
| `aftercode analyze --commit HEAD` | Analyze a specified commit against its first parent (an initial commit has no parent). |
| `aftercode history` | List report IDs, statuses, and titles. |
| `aftercode export ID` | Write `aftercode-ID.md` with Mermaid and patches in the current directory. |
| `aftercode uninstall` | Disable the current worktree, preserving history; remove AfterCode's Hooks when the last project is disabled. |

## Optional model configuration

The default provider is Codex CLI. Configuration applies to all projects for the current user. There is no automatic fallback to a paid API if analysis fails. To explicitly use an OpenAI-compatible API (including DeepSeek) or Claude API, configure it in PowerShell:

```powershell
$env:AFTERCODE_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'API Key' -AsSecureString)).Password

# Choose one of the following, using the provider's valid key and an available model
aftercode config openai --model gpt-4.1-mini --save-key
aftercode config openai --base https://api.deepseek.com/v1 --model deepseek-chat --save-key
aftercode config claude --model claude-sonnet-4-6 --save-key

Remove-Item Env:AFTERCODE_API_KEY
# To switch back to the default Codex CLI
aftercode config codex
```

The model names are configuration examples, not evidence of live paid-provider testing. A custom Base URL must include the version path; remote APIs require HTTPS. With `--save-key`, the key is stored in the system credential store by provider and base URL. If you use the environment variable without saving the key, the process that starts AfterCode must inherit it.

## Data boundaries and privacy

- **Local storage does not mean entirely local inference.** Enable only repositories you allow your selected model to process. Prompt excerpts, assistant replies, file paths, and patches are sent to the selected model; automatic classification also uses a model. Codex mode follows your local Codex model and tool configuration. AfterCode adds no telemetry of its own, but this does not mean a model provider does not process that data.
- **Local data is plaintext.** Git baselines (which can contain readable dirty-file contents), conversation excerpts, code snippets, and reports are stored in a SQLite file under `%LOCALAPPDATA%\AfterCode`. Override the storage path with `AFTERCODE_HOME`. Other local processes can access the running loopback service. Be careful on shared computers and inspect exports for sensitive content.
- **Redaction is best effort.** The collector skips .env, common key files, binaries, generated directories, and other excluded files; it masks common credential patterns. It cannot guarantee that all secrets are detected. Avoid sensitive repositories.
- **Collection is bounded.** Each snapshot includes at most 100 dirty files, with a file size limit of approximately 150 KB; each turn includes up to 60 snippets, capped at 4,000 characters per snippet. Reports use captured change snippets rather than the entire codebase. Large features can exceed the model context.
- **Check conclusions yourself.** Models generate the flows and Q&A; reference bounds are validated, but semantic accuracy requires human review. Existing dirty files are compared before and after a turn, yet concurrent edits by other users or tools in the same worktree can still be mixed in. Whitespace-only changes, ignored files, or conversations without changes may not produce a report.

## Technical preview: what has been validated?

- The [v0.1.0 publishing workflow](https://github.com/nexuewen/AfterCode/actions/runs/51880903977) succeeded, building, testing, packing, and uploading the preview archive.
- [CI](https://github.com/nexuewen/AfterCode/actions/runs/51880903717) runs the Node 24 build, type checks, tests, browser smoke test, and package build on Windows and Ubuntu. The built-in example uses synthetic data, not a real Codex session.
- **Still needs hands-on Windows validation:** real Codex Desktop Hooks, account quotas, system credentials, notifications, integration flows, and live paid model providers. This is not a production-stable release, and macOS/Linux desktop integration is not claimed to be validated.

After changing the installation path, rerun `aftercode init`. Before removing AfterCode, run `aftercode uninstall` in every enabled worktree, then `npm uninstall -g aftercode`. History, pending tasks, and system credentials are not automatically cleared.

## Build from source

Use Node 24 and pnpm 11. Do not move the development directory and continue using the old Hooks.

```sh
git clone https://github.com/nexuewen/AfterCode.git
cd AfterCode
pnpm install --frozen-lockfile
pnpm build
pnpm check
pnpm test
npm pack
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for additional testing steps.

## Help improve AfterCode

If you want a better way to understand, revisit, and explain code after AI has written it, **star this repository** to follow the project.

The technical preview especially needs real-world feedback:

- Try the built-in sample and tell us which explanations help, and which are still confusing.
- Validate Hooks, account quotas, notifications, and uninstall in a non-sensitive test repository on Windows. See the [hands-on release checklist](CONTRIBUTING.md#windows-release-checklist).
- Report bugs or propose features in [GitHub Issues](https://github.com/nexuewen/AfterCode/issues). Include your OS, Node version, AfterCode version, reproduction steps, and redacted error details. Never attach real session logs, database files, tokens, or private source code.
- Contributions to code, tests, and documentation are welcome; start with the [contributing guide](CONTRIBUTING.md).

## License

[MIT](LICENSE)

### Report checks (source build)

Repeated Q&A, invalid graph edges, conflicting confidence on identical claims and out-of-range source lines can block a report. For supported cancellation snippets, the reader and Markdown can show a clearly labeled static trace instead. No extra model call is made. See [scope and evaluation rules](benchmark/stop-button/README.md).
