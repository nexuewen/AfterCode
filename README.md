# AfterCode

[English](README.en.md) · [示例报告](examples/report.md) · [贡献指南](CONTRIBUTING.md)

一次需求，一份可以点进源码的实现讲解。AfterCode 监听 Codex 的用户输入与结束事件，比较 Git 工作区快照，将相关修改归到同一篇中文报告中。

![在流程图、源码和技术问答之间切换](examples/demo.gif)

## Windows 快速开始

预览版，目标平台为 Windows 10/11 原生桌面。安装 Node.js 22.13+（推荐 24 LTS）、Git 和支持 Hooks 的 Codex Desktop。默认分析还需可在 PATH 中调用的最新版 Codex CLI，先运行 `codex login status`，按需执行 `codex login`。CLI 使用独立的只读任务，可能消耗订阅额度。

在安装包所在目录打开 PowerShell。

```powershell
npm install -g .\aftercode-0.1.0.tgz
aftercode doctor
aftercode open
```

打开示例报告无需注册或模型。随后切换到你信任的 Git 项目目录，确认下方数据范围后执行以下命令。

```powershell
aftercode init
```

在 Codex Desktop 的 Settings → Hooks 中审核并信任两个命令。安装后若找不到 Node 或 Git，重启桌面端以刷新 PATH。每个工作树分别启用。默认写入 %USERPROFILE%\.codex\hooks.json，遵守 CODEX_HOME。

使用 Codex 修改代码。每个有实质变更的回合默认等待两分钟再判断，提交时提前处理。同一会话中的补充修改可合并，未解决的错误会暂缓报告。打开工作台查看队列或失败原因，在报告底部重新生成、合并、按轮拆分。Windows 通知依赖系统通知权限。

| 命令 | 行为 |
|---|---|
| aftercode open | 打开 http://127.0.0.1:48321 和后台队列 |
| aftercode analyze | 主动分析当前工作区相对 HEAD 的全部可读改动，包含原有修改 |
| aftercode analyze --commit HEAD | 分析一次提交相对第一父提交的变更 |
| aftercode history | 列出 ID、状态和标题 |
| aftercode export ID | 在当前目录导出带 Mermaid 和补丁的 Markdown |
| aftercode doctor | 检查 Node、Git、CLI 登录、Hooks 配置和已启用项目 |
| aftercode uninstall | 停用当前工作树，保留历史；最后一个项目停用后移除本工具的 Hooks |

## 可选模型配置

默认使用 codex。配置对当前用户的所有项目生效，不会因失败自动切换到收费 API。指定的 Base URL 应包含版本路径。API 密钥按提供方与地址写入系统凭据库。仅临时使用环境变量时，启动 AfterCode 的进程也必须继承该变量。

```powershell
$env:AFTERCODE_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'API Key' -AsSecureString)).Password
# 选择以下一条，对应服务须使用自己的密钥和可用模型
aftercode config openai --model gpt-4.1-mini --save-key
aftercode config openai --base https://api.deepseek.com/v1 --model deepseek-chat --save-key
aftercode config claude --model claude-sonnet-4-6 --save-key
Remove-Item Env:AFTERCODE_API_KEY
# 切回 Codex 时运行
aftercode config codex
```

## 数据边界和已知限制

- 仅启用你允许模型处理的仓库。输入摘录、助手回复、文件路径及变更补丁会发送到选定模型，自动分类也使用模型。Codex 模式遵守本机 Codex 的模型与工具配置。没有额外遥测。
- Git 基线、对话摘录、源码片段和报告以明文存于 %LOCALAPPDATA%\AfterCode 下的 SQLite 文件。可通过 AFTERCODE_HOME 更改目录。其他本机进程可访问运行中的回环服务。在共享电脑上请谨慎使用。导出前检查敏感内容。
- 默认跳过 .env、常见密钥文件、二进制、生成目录等，并对常见凭证模式做尽力遮盖。无法保证识别任意凭证，敏感项目不建议启用。每个快照最多 100 个脏文件，单文件约 150 KB，每轮最多 60 个片段，每片段最多 4000 字符。长需求可能超出模型上下文。
- 仅保存变更片段。流程与问答由模型生成，引用经过范围检查，语义仍需人工核对。已存在的脏文件按前后差异比较，同一工作树同时有其他人或工具编辑仍可能混入。仅改空白、忽略文件、无变更咨询可能不出报告。
- Windows 实机、账号额度、系统凭据和通知需要在目标电脑验证。没有测试真实付费模型。更新安装路径后重新运行 init。卸载前逐项目停用集成，再执行 npm uninstall -g aftercode。历史、已排队任务和系统凭据不会自动清空。

## 从源码构建

Node 24，pnpm 11。不要将开发目录移动到其他位置后继续使用原 Hooks。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
pnpm test
npm pack
```

MIT License
