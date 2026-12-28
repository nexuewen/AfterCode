# AfterCode

[English](README.en.md) · [下载 v0.1.0](https://github.com/nexuewen/AfterCode/releases/tag/v0.1.0) · [示例报告](examples/report.md) · [贡献指南](CONTRIBUTING.md)

[AfterCode Bench · 30 个代码讲解评测案例与离线回放](benchmark/README.md)（需从当前源码构建）

**AI 写完代码之后，你能讲清楚它是怎么实现的吗？**

AfterCode 是面向 Codex 开发者的开源、需求级实现讲解工具。它将一次需求中的相关 Git 变更整理成可以点进源码的中文报告，帮助你理解 AI 写出的代码、准备技术评审，以及沉淀可复用的开发手记。

**[立即体验在线演示（免安装）](https://nexuewen.github.io/AfterCode/?lang=zh) · [直接下载安装包（.tgz）](https://github.com/nexuewen/AfterCode/releases/download/v0.1.0/aftercode-0.1.0.tgz) · [免安装阅读示例报告](examples/report.md)**

> v0.1.0 技术预览版 · MIT · 目标平台 Windows 10/11 原生桌面。当前本地产品界面和生成的报告均为中文。真实 Codex Desktop、账号额度及付费模型仍待实机验证。

![AfterCode 演示：在交互式流程图、源码快照和技术问答之间切换](examples/demo.gif)

## 快速体验：无需模型、无需自己的项目

不想先安装？[打开在线交互演示](https://nexuewen.github.io/AfterCode/?lang=zh)，点击流程图、查看源码快照、展开技术问答。无需安装、登录或模型调用；演示使用合成示例，不读取你的项目或账户，也不生成新报告。也可以观看上面的 GIF 或阅读 [完整示例 Markdown](examples/report.md)。

想体验本地工作台？只需先安装 Node.js（最低 22.13，推荐 24 LTS），按以下步骤在 Windows 10/11 试用。

1. 从 [v0.1.0 Release](https://github.com/nexuewen/AfterCode/releases/tag/v0.1.0) 下载 Assets 中的 [`aftercode-0.1.0.tgz`](https://github.com/nexuewen/AfterCode/releases/download/v0.1.0/aftercode-0.1.0.tgz)。
2. 在下载目录打开 PowerShell，安装并启动：

   ```powershell
   npm install -g ./aftercode-0.1.0.tgz
   aftercode open
   ```

3. 浏览器会打开本地工作台（`http://127.0.0.1:48321`）。点击“示例报告”，选择流程图节点、点击“查看源码”，再试试技术问答与“导出 Markdown”。也可以直接访问 [本地示例报告](http://127.0.0.1:48321/#sample)（服务启动后可用）。

首次体验内置示例不需要 Git 项目、Codex 登录、Hooks、API Key 或模型调用。安装依赖可能需要网络；`aftercode open` 会同时启动后台队列，如果已有待处理的真实任务，可能触发模型分析。仅想免模型体验时，请在没有待处理任务的新安装环境进行，或使用 [在线演示](https://nexuewen.github.io/AfterCode/?lang=zh)、阅读静态示例。

当前提供的是 GitHub Release 的 npm 安装归档，不需要从源码编译；这里不假定 npm Registry 已发布同名包。

## 为什么用 AfterCode？

Codex 可以帮你完成代码，但一份 diff 很难直接回答：这个功能如何运行、为什么这么实现、会影响哪里？AfterCode 关注的是代码写完之后的**理解与复盘**，而不是再写一遍代码。

| 你需要解决的问题 | AfterCode 的做法 |
|---|---|
| AI 一次修改了多个文件，不知道从哪里读起 | 把功能流程整理为可交互的流程图，每个步骤与保存的代码变更片段关联 |
| 一个需求经过多轮补充和修复，很难回顾 | 用 Git 前后快照比较本轮变更，尝试将同一会话中的相关轮次归并为需求级报告 |
| 想区分事实与模型的推测 | 为设计决策、影响范围、边界情况和问答标注“已确认 / 推断 / 未知”，并链接可用的代码引用 |
| 解释完就忘了，难以交接 | 保留本地报告历史，导出含 Mermaid 流程图和补丁的 Markdown |

区别在于：普通 Git diff 展示的是变了什么；一次性的 AI 对话解释往往需要你自己选择上下文；AfterCode 尝试将**需求上下文、变更证据、交互式讲解和持久化报告**连起来。它不替代 Git、测试、代码审查或人工判断。

## 看看一份报告是什么样

以仓库自带的合成示例“[AI 对话的实时流式输出](examples/report.md)”为例：

- **实现流程**：对比原来的等待完整回答流程，展示发起请求、SSE 逐段推送、增量渲染及停止生成的分支。
- **源码引用**：从“逐段推送”跳到示例中的 `api/stream.ts:42`，查看 SSE 事件如何写出；从停止生成跳到 `AbortController` 对应片段。
- **设计决策与边界**：为什么选择 SSE？这只是基于片段的推断。取消浏览器请求后，模型端是否停止计费？仅凭片段无法确认，标记为“未知”。
- **技术问答与导出**：回答分段边界、停止按钮、自动重连等问题；可将报告导出为带代码补丁的 Markdown。

在本地阅读器里，可按“30 秒速览 → 3 分钟掌握 → 深入源码”切换阅读层次，按需查看证据。这些是阅读模式名称，不是已验证的学习时间或效果承诺。

## 用在真实 Codex 项目中

**启用自动分析前，请先阅读下方[数据边界与隐私](#数据边界与隐私)。** 自动分析会将指定范围内的数据发送给所选模型，并可能消耗额度或产生费用。

### 1. 检查环境

除 Node.js 22.13+（推荐 24 LTS）外，需要 Git 和支持 Hooks 的 Codex Desktop。默认模型还需要最新版、可在 PATH 中调用且已登录的 Codex CLI。

```powershell
aftercode doctor
codex login status
# 如果尚未登录
codex login
```

默认 Codex 分析通过独立的只读 CLI 任务执行，可能消耗订阅额度。

### 2. 启用一个信任的 Git 工作树

在目标 Git 项目目录打开 PowerShell：

```powershell
aftercode init
```

在 Codex Desktop 的 Settings → Hooks 中审核并信任本工具的两个命令。每个工作树分别启用；默认写入 `%USERPROFILE%\.codex\hooks.json`，遵守 `CODEX_HOME`。如果安装后桌面端找不到 Node 或 Git，重启桌面端以刷新 PATH。

### 3. 完成一次有实质代码变更的需求

```mermaid
flowchart LR
    A["UserPromptSubmit：记录 Git 基线"] --> B["Codex 修改代码"]
    B --> C["Stop：比较变更片段"]
    C --> D["后台队列：模型判断与归并"]
    D --> E["本地交互式报告"]
    E --> F["Markdown 导出"]
```

- 有变更的回合默认等待约两分钟再进行判断，提交时可提前处理；之后还需等待模型分析。
- 同会话的补充、修复可归并，未解决的错误可能暂缓报告，无实质改动可能不生成报告。
- 运行 `aftercode open` 查看历史、待处理队列或失败原因。在报告底部可重新生成、合并同一项目的报告，或按轮次拆分。Windows 通知依赖系统通知权限，仍待真机验证。

### 4. 回顾已有提交（不依赖 Hooks）

如果已有代码变更，希望主动生成报告，在信任的 Git 项目中执行以下任一命令（**会使用所选模型**）：

```powershell
aftercode analyze --commit HEAD
# 或分析工作区相对 HEAD 的所有可读改动（包含启用前的修改）
aftercode analyze
```

## 常用命令

| 命令 | 行为 |
|---|---|
| `aftercode open` | 打开本地工作台并启动后台队列 |
| `aftercode doctor` | 检查 Node、Git、CLI 登录、Hooks 配置和已启用项目 |
| `aftercode init` | 启用当前 Git 工作树的 Hooks 集成 |
| `aftercode analyze` | 主动分析当前工作区相对 HEAD 的可读改动，包含原有修改 |
| `aftercode analyze --commit HEAD` | 分析指定提交相对第一父提交的变更（初始提交没有父提交） |
| `aftercode history` | 列出报告 ID、状态和标题 |
| `aftercode export ID` | 在当前目录导出 `aftercode-ID.md`，含 Mermaid 和补丁 |
| `aftercode uninstall` | 停用当前工作树，保留历史；最后一个项目停用后移除本工具的 Hooks |

## 可选模型配置

默认使用 Codex CLI。配置对当前用户的所有项目生效；模型失败时不会自动切换到收费 API。如果希望显式使用 OpenAI 兼容 API（含 DeepSeek）或 Claude API，可在 PowerShell 中设置：

```powershell
$env:AFTERCODE_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'API Key' -AsSecureString)).Password

# 以下三条选一条，使用对应服务的有效密钥和可用模型
aftercode config openai --model gpt-4.1-mini --save-key
aftercode config openai --base https://api.deepseek.com/v1 --model deepseek-chat --save-key
aftercode config claude --model claude-sonnet-4-6 --save-key

Remove-Item Env:AFTERCODE_API_KEY
# 切回默认 Codex CLI 时运行
aftercode config codex
```

模型名是配置示例，不是付费服务实机验证结果。指定的 Base URL 应包含版本路径；远程 API 需使用 HTTPS。使用 `--save-key` 时，密钥按提供方和地址写入系统凭据库。若不保存、仅临时使用环境变量，启动 AfterCode 的进程必须继承该变量。

## 数据边界与隐私

- **本地存储不等于纯本地推理。** 仅在你允许模型处理的仓库启用。输入摘录、助手回复、文件路径及变更补丁会发送给选定模型，自动分类也会使用模型。Codex 模式遵守本机 Codex 的模型与工具配置。AfterCode 没有额外遥测，但不代表模型服务不处理这些数据。
- **本地数据为明文。** Git 基线（可能含可读脏文件内容）、对话摘录、源码片段及报告以明文存于 `%LOCALAPPDATA%\AfterCode` 下的 SQLite 文件，可通过 `AFTERCODE_HOME` 更改目录。其他本机进程可访问运行中的回环服务。在共享电脑上请谨慎使用，导出前检查敏感内容。
- **脱敏只是尽力而为。** 默认跳过 .env、常见密钥文件、二进制和生成目录等，并对常见凭证模式做遮盖。无法保证识别任意凭证，敏感项目不建议启用。
- **采集范围有限。** 每个快照最多 100 个脏文件，单文件约 150 KB，每轮最多 60 个片段，每片段最多 4000 字符。报告使用收录的变更片段而非完整代码库；长需求可能超出模型上下文。
- **结论仍需人工核对。** 流程与问答由模型生成，代码引用经过范围检查，不代表语义必然正确。已存在的脏文件按前后差异比较，但同一工作树中其他人或工具的并发修改仍可能混入。仅改空白、忽略文件或无变更咨询可能不出报告。

## 技术预览版：已经验证什么？

- [v0.1.0 发布流程](https://github.com/nexuewen/AfterCode/actions/runs/51880903977) 已成功构建、测试、打包并上传预览版归档。
- [CI](https://github.com/nexuewen/AfterCode/actions/runs/51880903717) 在 Windows 和 Ubuntu 运行 Node 24 构建、类型检查、测试、浏览器冒烟测试和打包。内置示例仍是合成数据，不是真实 Codex 会话验证。
- **尚待 Windows 实机验证**：真实 Codex Desktop Hooks、账号额度、系统凭据库、通知与集成流程，以及真实付费模型。当前不是生产稳定版，也不宣称 macOS / Linux 桌面集成已验证。

安装路径更新后重新运行 `aftercode init`。卸载前在每个已启用工作树中依次运行 `aftercode uninstall`，再执行 `npm uninstall -g aftercode`。历史、已排队任务和系统凭据不会自动清空。

## 从源码构建

使用 Node 24 和 pnpm 11。不要移动开发目录后继续使用原有 Hooks。

```sh
git clone https://github.com/nexuewen/AfterCode.git
cd AfterCode
pnpm install --frozen-lockfile
pnpm build
pnpm check
pnpm test
npm pack
```

更多测试步骤见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 一起完善 AfterCode

如果你也希望 AI 写完代码后，能更轻松地理解、复盘并讲给别人，欢迎 **Star 本仓库**，关注后续迭代。

技术预览尤其需要真实使用反馈：

- 试用内置示例，告诉我们哪部分讲解最有用、哪部分仍难理解。
- 在 Windows 的非敏感测试仓库验证 Hooks、账号额度、通知和卸载流程；见[实机验证清单](CONTRIBUTING.md#windows-release-checklist)。
- 在 [GitHub Issues](https://github.com/nexuewen/AfterCode/issues) 报告 bug 或提出需求，附操作系统、Node 版本、AfterCode 版本、复现步骤及经过脱敏的错误信息。请不要附真实会话日志、数据库文件、密钥或私有源码。
- 欢迎通过 [贡献指南](CONTRIBUTING.md) 参与代码、测试和文档改进。

## License

[MIT](LICENSE)

### 报告质量检查（当前源码）

模型返回的报告会检查重复问答、无效流程边、自环、同一文本的冲突置信度，以及显式文件行号是否在引用范围内。检查失败时通常会提示重试。单轮取消请求任务如果能从 JS/TS 代码识别清晰的信号传递路径，工作台和 Markdown 会改为展示注明来源的静态分析，并列出模型报告被拒绝的原因。此路径只解释取消操作，不会自动追加模型调用。它无法验证运行时行为，也不能发现所有语义错误。[测试范围和评分方法](benchmark/stop-button/README.md)
