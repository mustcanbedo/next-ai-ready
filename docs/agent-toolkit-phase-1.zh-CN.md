# Next AI Ready 2.0 第一阶段验收

本阶段交付一个可安装的 [Coding Agent Skill](../skills/next-ai-ready/SKILL.md) 和一项能重复核验的业务任务。任务使用 [Demo Shop](../examples/ecommerce/) 的公开商品目录。输入 `merch`，预期有两条结果，分别是 `mug`（18 美元）与 `stickers`（9 美元）。这些是本地演示数据。

## 运行验收

在本分支的仓库根目录使用 Node.js 20.20.1 或兼容版本，以及仓库指定的 pnpm 9.12.0。初次运行或业务代码更新后，安装依赖并构建示例。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter '@next-ai-ready/example-ecommerce...' -r build
corepack pnpm verify:agent-task
```

验收程序临时启动本机生产构建，用 MCP 客户端发现和调用 `search_products`，然后用 HTTP Action 核对业务结果。它还会换一个搜索词、查一个不存在的商品，并检查无凭据、凭据错误和空查询的响应。成功时输出 `catalog.search.v1 PASS` 和两行商品。失败或缺少运行条件时返回非零退出码。要保存本次实际结果，可运行 `node scripts/verify-agent-task.mjs --json > catalog-result.json`。

手工核对时，在仓库根目录运行以下命令，再打开 [本地商品查询](http://127.0.0.1:3043/?q=merch)。试试 `hoodie`（一件，49 美元）或一个不存在的商品。完成后按 Ctrl+C 关闭本地服务。

```sh
corepack pnpm --filter @next-ai-ready/example-ecommerce start --hostname 127.0.0.1 --port 3043
```

## 在自己的项目试用 Skill

将此分支的整个 `skills/next-ai-ready` 目录复制到目标项目的以下位置之一。保留其中的 `references/`，重新打开客户端会话。试用结束后，删除此次复制的目录即可卸载。若目标已有同名 Skill，先比较版本。

| 客户端 | 项目内位置 | 调用 |
| --- | --- | --- |
| Codex | `.agents/skills/next-ai-ready/` | `$next-ai-ready` |
| Claude Code | `.claude/skills/next-ai-ready/` | `/next-ai-ready` |

可以从一个具体请求开始，例如「分析我的商品目录。客服需要按标签查询公开商品和价格。找出已有查询函数、当前调用权限和一条能验证结果的测试，先给我接入建议。」如果项目已经有适用工具，直接验证它。需要改代码时，先看 Skill 给出的变更范围，再决定是否实施。真实项目验收使用该项目的数据、调用者权限和预期结果。

用 Codex 手工试用时，按示例说明配置本地 MCP 服务，在交互会话里确认客户端对商品查询的授权。需要人工确认的调用在无人值守的 `codex exec` 中可能被取消，报告应记录阻塞原因。

完成上述构建后，也可以从本仓库根目录启动一次临时配置的 Codex 会话，直接让模型查演示商品。

```sh
codex -c 'mcp_servers.catalog.command="node"' \
  -c 'mcp_servers.catalog.args=["../../packages/meta/dist/cli.js","mcp","--no-resources"]' \
  -c "mcp_servers.catalog.cwd='$PWD/examples/ecommerce'"
```

输入「请用本地 catalog MCP 查找标签为 merch 的公开商品，列出 ID 和美元价格」，核对客户端显示的工具调用和最终答案。

## 2026-12-07 实测记录

| 验收项 | 观察结果 |
| --- | --- |
| 业务结果与权限 | [当次 JSON 报告](./evals/catalog-task.phase-1.json)记录了 9 项通过的断言、商品明细、运行时间和版本。Chrome 在本地页面实际渲染了相同的两行商品。 |
| Codex CLI 0.174.0-alpha.17 | 在临时项目中发现 Skill。修复 SDK 的 stdio 命令过早退出后，Codex 客户端成功调用 `search_products` 并返回预期商品。这个修复在本分支中。 |
| GPT‑6.2‑Sol 极高推理 | 模型读取 Skill，自行选择本地 MCP 工具，并答出 `mug` 18 美元、`stickers` 9 美元。三次试跑依次为连接超时、非交互确认受阻、启用客户端自动审批后成功。[任务、回包与模型原答](./evals/catalog-task.codex.phase-1.json) |
| Claude Code 2.1.308 | 临时项目安装后列出该 Skill，移除后重新启动，列表中对应项消失。此次检查覆盖安装与发现。 |
| 已有原生工具的项目 | 在一份独立的临时文档搜索项目里，Skill 判定可复用原生 MCP 工具。实际查询命中预期页面，空输入被拒绝，复测后工作区干净。 |
| 仓库回归 | 空目录从锁文件安装、构建和任务复测通过，6 项专项回归通过。`pnpm lint` 和 `pnpm verify:release` 也已通过，包含用本地打包产物安装到 Next.js 15 项目后执行生产构建。 |

## 后续阶段

各阶段交付前执行 [Owner 自省验收](./agent-toolkit-owner-review.zh-CN.md)。第一阶段已完成反例测试和网页复核，更新后的任务验收含 13 项断言。

| 阶段 | 交付与验收条件 |
| --- | --- |
| 1 · 本地任务 | 从干净安装运行上述命令，核对网页、HTTP 和 MCP 的商品结果，检查错误与拒绝请求的报告。 |
| 2 · 外部接入 | 找到一位有当前任务的 Next.js 维护者。记录其现有方式、接入耗时、手工改动和受阻步骤。由对方独立重跑自己的任务，保存获准分享的结果。分开记录仓库内示例和外部采用。 |
| 3 · 应用入口与对照 | 根据试点暴露的问题，接入 Index Triage 的 Agent 诊断与改造简报。在同一任务、模型、权限和数据上比较 GUI 与工具调用，记录原始成功次数、失败原因和耗时。原索引检查与咨询流程需要回归。 |

首月目标与继续投入的条件见[原始评审稿](./Next-AI-Ready-2.0-PRD.md)。生产发布、外部项目采用和模型成本收益各自使用实际证据。
