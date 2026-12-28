# AfterCode Bench · v1

独立双案例 · [停止按钮与取消信号](stop-button/README.md) 使用五项人工评分标准。运行 `node dist/cli.js bench stop-button` 离线查看输入，加 `--live` 调用模型生成两份报告，可能消耗额度。该组不计入 v1 统计。

[English quick start](#english-quick-start)

用相同的问题追踪代码证据的变化。每组包含一个共同的修改前片段、三个修改后版本和四个命题。首版共 10 组、30 个独立编写的合成案例、120 次判断。没有使用第三方评测服务、真实对话或私有代码。

## 两分钟离线体验

从当前源码构建，旧版 v0.1.0 安装包尚无 bench 命令。需要 Node 24 和 pnpm 11。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build
node dist/cli.js bench list
node dist/cli.js bench run
node dist/cli.js bench run --mode replay --category streaming --file benchmark/streaming-replay.json
```

打开终端打印的 index.html。报告完全离线，点击案例查看修改前后源码、命题、参考证据、回答与偏差。旁边的 result.json 保存本次输入、数据集指纹、设置、输出、耗时与分项计数。预览安装包用户可用 aftercode 替换 node dist/cli.js。回放时从仓库下载 [示例 JSON](streaming-replay.json) 并指定它的本地路径。

- fixture 对全部命题回答 unknown。识别未知 100%，已知事实判断 0%，对照命题整组正确 0/18。它是刻意设计的负对照。
- replay 使用人编的模拟输出。第一个案例把浏览器取消等同于供应商停止计费，第三行不足以支持该结论。第二个案例只引用第 5 行，漏掉了第 6 行的信号传递。第三个案例把应用记账与供应商收费区分开。预期逐案偏差数为 2、1、0。

## 案例与证据

| 分类 | 固定问题的焦点 |
|---|---|
| streaming | 浏览器取消、上游信号与供应商计费 |
| promises | 并发、错误与取消 |
| cache | 显式 TTL 与一致性 |
| retry | 重试与去重 |
| optimistic | 乐观更新与回滚 |
| timeouts | 超时与真正中断 |
| uploads | 进度、处理和审核 |
| errors | 异常捕获与传播 |
| transactions | 事务句柄与隔离级别 |
| events | 事件监听器的移除 |

`node dist/cli.js bench export > questions.json` 导出 UTF-8 题目，不含参考结论、参考行号或权重。传给模型的是单题的 question、before、带行号的 after 和中性编号命题。不得把完整结果或参考集放进被测模型的上下文。

回放格式为按案例 ID 索引的 JSON 对象。每个值包含 claims 数组，各元素需要 id、verdict、lines 和非空 explanation。verdict 取 supported、contradicted、unknown。只引用 after 的一基行号，未知项留空数组。未给出的案例按漏答计分，未知 ID 的案例拒绝导入。请指定与输入匹配的分类。

## 真实评测（显式选择）

先通过 aftercode doctor 确认供应商。默认使用当前 Codex CLI，亦可通过现有 config 指定 OpenAI 兼容或 Claude 接口。--model 只在本次运行覆盖模型名。首轮建议指定 streaming，只有三个案例。

```sh
node dist/cli.js bench run --mode model --category streaming --prompt v1 --live
node dist/cli.js bench run --mode model --category streaming --prompt v2 --live
node dist/cli.js bench run --mode report --category streaming --live
```

- model 每题一次调用，用相同题目比较模型或 v1/v2 提示词。
- report 每题两次调用。先用生产生成器写完整报告，再由同一模型从讲解正文抽取明确结论，逐字引文必须出现在正文中。抽取阶段看不到原补丁与参考答案。没有提到的命题算漏答。这是模型辅助的产品检查，可能有自评偏差，引用原文也不能证明语义判断正确。
- --judge 在以上两种模式下每题再增加一次调用。可读性 1～5 分与理由独立列出。完整产品评测加可读性评审最多调用 90 次，可能产生费用。首个接口或结构错误会终止后续调用，保存部分结果，返回非零退出码。
- live 使用配置的模型服务发送合成片段与回答。没有自动跨供应商切换。不要把真实凭证或敏感样本加入案例。模型默认版本可能变化，请显式指定模型名，保留 Git 提交、配置和多次运行记录。

## 读分与回归

| 指标 | 分母和规则 |
|---|---|
| 已知事实判断 | 非变更类、有明确证据或反证的命题。额外编造的命题计错 |
| 引用行匹配 | 有参考行或实际引用的命题。行号集合需精确匹配，缺行、多行与重复行均扣分。产品报告按补丁引用，故此项显示 N/A |
| 识别未知 | 参考结论为 unknown 的非变更命题中，明确答未知的比例 |
| 命题覆盖 | 预期命题中恰好出现一次且有解释的比例。产品模式另检查原文 |
| 理解变更 | 专门询问修改前后差别的命题准确率 |
| 对照命题整组正确 | 只考察三个版本间参考结论有变化的命题。三个版本的结论都正确计一分，与引用独立 |

按命题汇总，不对场景取平均。暂无人工校准过的综合权重或模型排行榜。严格行号匹配可能低估其他合理引用，样例只覆盖短片段，需人工复核争议项。

```sh
node dist/cli.js bench report path/to/result.json --out review.html
node dist/cli.js bench compare old/result.json new/result.json --fail-on-regression
```

比较要求双方运行完整、模式和可读性开关一致、数据集与规则版本一致。显示百分点评分变化与新增偏差案例。开启回归门禁后，出现新偏差或任何指标下降都会以非零码退出。比较命令仅适用于可信本地结果，没有验证第三方成绩真实性。常规 CI 只运行离线控制组，上传 HTML 与 JSON 供复查，保留 14 天。

## 添加案例

在 [cases.ts](../src/benchmark/cases.ts) 追加 group。为四条命题分别列出每个版本的最小行号集合，正数表示支持，负数表示反证，空数组表示无法判定。第四条考察变更。命题导出时按场景固定打乱顺序。保持题目和修改前片段相同，尽量只改一个条件。更新案例数量及测试，改评分语义时提升版本。禁止复制未经授权的用户反馈代码。

## English quick start

Build from main with Node 24 and pnpm 11. Run the offline commands above. The first run always abstains. The replay deliberately includes unsupported billing claims and missing evidence. These controls measure scorer behavior only. Tasks and the reader are currently in Chinese. Use bench export for blind inputs, then submit a UTF-8 JSON mapping case IDs to claim arrays as in the replay example. The three verdicts are supported, contradicted and unknown. Lines are one-based in the revised snippet. No live calls occur by default. Live model, report and optional readability runs cost up to one, two and one additional call per case respectively.
