# Next AI Ready 2.0 转型验收表

2026-12-08 盘点。原始 [PRD](./Next-AI-Ready-2.0-PRD.md) 保留目标和优先级，本表按实际运行证据更新。

| PRD | 已有证据 | 达到验收还缺什么 |
| --- | --- | --- |
| M01 基线与埋点 · P0 | 11 月 30 日至 12 月 6 日（UTC），原应用记录 43 个标签页会话，启动索引检查 0 次，npm 主包下载 84 次。文档站 Vercel Analytics 未返回访客数或浏览量。[同周基线与口径](./evals/traffic-baseline.phase-5.json)。Agent 检测、简报导出、指南点击和接入咨询点击在预览独立计数，QA 流量会被排除。 | 补取文档站同周期的真实访问量，待 Agent 页面上线后按合格访问建立漏斗。咨询点击只表示有意打开邮件，实际询问、安装、采用及付费分别需要真实回执。 |
| M02 Skill · P0 | 有 Analyze、Enable、Verify、Repair 四种模式。Codex 完成实际商品查询，也对应用站导出的简报执行了 Repair，在文档样例中核对已存在的原生工具并判定无需改造。独立图书目录从冻结计划到首次通过 13 分 19 秒，连续两次各通过 11 项，Owner 已复跑。[Enable 与重复验证](./evals/skill-enable-library.phase-5.json)。Claude Code 完成过安装与发现。 | 静态 HTML 项目的停止案例在固定 Skill 修正后由两次全新 Codex 会话通过，项目摘要一致。[修正前后四次运行](./evals/skill-static-analysis.phase-5.json)。待第二种客户端完成业务断言并取得真实外部接入耗时。Cursor Desktop 3.27.22 已在独立配置中打开 Skills 设置，首次登录界面挡住清单，实际发现仍待验证。[客户端与 Repair 回执](./evals/skill-repair.phase-4.json) |
| M03 SDK · P0 | 网页、HTTP 和 MCP 共享并验证了同一商品服务，含拒绝及空结果。本地 alpha.23 候选 `472c596` 修复了帮助命令误写文件、Webpack 传输加载失败及严格入参被剥离的问题，通过完整发布门禁、仓库外 npm/pnpm × Next.js 14/15/16 六组安装与生产构建，以及两次独立离线安装。两次冻结安装各通过 26 项，实际 stdio 验证商品与图书查询。Webpack 与 Turbopack 的 HTTP 业务和入参验收各通过 15 项。[两种打包器实测](./evals/sdk-http-bundlers.phase-5.json)。[版本化候选回执](./evals/sdk-release-candidate.phase-5.json)。HTTP Action 保留原请求，内置 MCP 的共享 bearer 无法提供各调用者的用户或租户身份。[独立打包回执](./evals/sdk-packed-consumer.phase-5.json) | npm 的 alpha.22 仍会在 stdio 握手时退出。修复版本待公开发布并从 registry 复验。新开发提交 `dd2bd05` 已支持显式只读提示和结构化对象输出。以同一图书查询对照旧候选，stdio 14 项、Webpack HTTP 17 项、Turbopack HTTP 17 项均符合预期，原有文本逐字一致。此功能尚待进入下一份版本化发布候选。[两版逐项对照](./evals/mcp-structured-output.phase-6.json)。个人及多租户数据需使用已验证的项目原生身份路径。通用脚手架的根页 Markdown 协商仍返回 404，应用站已单独修复。通用修正需要保留实际的 `/index` 页面并验证缓存协商。[独立 fixture 实测](./evals/markdown-frontmatter.phase-5.json) |
| M04 应用站 · P0 | 中英文入口、公开 URL 检测、结果、Markdown/JSON 简报、试点咨询和本地 Repair 已走通。页面按 HTML 链接、HTTP Link 头或响应元数据说明依据，支持 tools.json。两个真实公开 URL 已在浏览器核验，旧索引与咨询路径通过回归。[双站实测](./evals/integration-sites.phase-5.json) | Vercel 应用预览已开放。桌面英文和手机中文均从指南完成公开页面检测、下载含任务目标的 JSON，再回到原语言指南。QA 事件返回 `recorded:false`。发起人已验收双站预览。12 月 8 日正式发布被 Netlify 以账户额度用尽拒绝（HTTP 403），旧站仍在线。已封存正式包，应用上线后须复跑两个语言流程并开始测量真实访客漏斗。[预览验收](./evals/hosted-dual-vercel.phase-6.json) · [正式发布回执](./evals/netlify-production.phase-6.json)。公开检测只观察声明，业务执行仍由本地 Skill 核验。报告可在当前浏览器导出，托管分享及其保留期仍待决定。旧 Worker 的在线检测返回 503。 |
| M05 对照实验 · P0 | 固定源码、同一 Codex 配置，2 项任务 × 2 种方式 × 每组 10 次，共 40 次全部结束。商品 GUI/MCP 通过 10/10、10/10，耗时中位数 130.0/126.8 秒；文档通过 8/10、10/10，149.7/137.7 秒。两套程序独立复算一致，双语页面、Markdown 和下载已核对。[正式 40 份回执](./evals/benchmark-ten-pairs.phase-5.json) · [重跑和汇总命令](../scripts/agent-benchmark/README.md) | 本环境的两个任务均未达到耗时降低 ≥30% 的目标。模型费用未知。PRD 要求的两个可复现收益案例仍待取得。 |
| M06 文档与分发 · P0 | 12 月 8 日文档站已发布至 `nextaiready.com`。中英文首页、任务指南 HTML 和 Markdown 均返回 200。六处应用链接指向对应语言的正式入口，Skill 与演示包从正式域下载后 SHA-256 均匹配。指南覆盖业务函数复用、简报 Repair、权限、HTTP 与 stdio 的适用范围。[正式域名验收](./evals/docs-production.phase-6.json) · [双站预览验收](./evals/hosted-dual-vercel.phase-6.json) | 英文桌面与中文手机浏览器从指南点击进入应用时，`/agent` 和 `/zh/agent` 均返回 404。应用上线后复跑检测与导出。新指南已具备抓取条件，实际收录、分发带来的有效访问与外部收益案例待验证。 |
| 市场验证 · P0 | 共核实 30 个项目，已联系 4 个，另有 26 个待联系。hackbrief 已收到复用现有活动查询的试点邀请。Best of JS 收到接入 PR 和复跑请求。shadcn/ui 与 MUI 各收到一份上游原生工具的实测结果，已请他们用原客户端验证。[试点名单与已发评论](./agent-toolkit-pilot-candidates.zh-CN.md) | 目前尚未取得上游独立复跑回执。首月目标还包括 30 个精准触达、5 个确认需求、3 个外部接入、2 个可复现收益案例、至少一次重复使用和一个付费试点意向。候选、咨询点击、自家运行各自单独记录。 |
| M07–M10 · P1/P2 | PRD 已列出 WebMCP、持续回归、受控写操作、跨框架等方向。 | M07 在外部接入证据后评估实验浏览器。M08、M09 先验证需求与付费意愿，M10 保留观察。 |

## 分阶段交付

1. **本地任务与 Skill。** 已完成第一阶段的 Owner 自验。Codex 的商品回包、第二客户端的覆盖范围及反例记录见[阶段一](./agent-toolkit-phase-1.zh-CN.md)。
2. **外部独立复跑。** Best of JS 上游 Actions 需要批准，三项 Vercel 预览需要部署授权。Owner 已在 Linux 上跑通同一套 PR 检查，并请维护者批准 Actions、在自己目录复跑。[检查详情](./evals/bestofjs-ci.phase-6.json)。如遇失败，根据受测提交和返回值复现，修复后请对方复跑。Owner 核实两组查询和版本，再交发起人验收。[试点记录](./agent-toolkit-phase-2.zh-CN.md) · [上游 PR](https://github.com/bestofjs/bestofjs/pull/568)
3. **自己的两个站。** 从双语首页进入诊断或本地 Skill，拿到证据，导出简报，再从干净目录复现商品查询。验收包括诊断错误态、旧索引入口、咨询入口、旧文档 URL 和部署产物。本地与 Vercel 双站预览均已完成检测与导出的 Owner 自验。正式文档验收通过，双语跨站流程等待 M04 的应用发布。[正式环境逐项回执](./evals/docs-production.phase-6.json) · [检测回包、错误状态和兼容性实测](./evals/sites.owner-review.phase-3.json)
4. **任务对照与客户端。** 两项只读任务、原生 CLI 两轮试跑、独立 Codex 子 agent 交叉验证、简报转本地 Repair 已完成。同协议扩样和仓库外安装矩阵见第五阶段。第二客户端的业务调用仍待验证。
5. **双站证据与接入验证。** 增加公开声明来源和独立试点咨询，修正中英文接入路径与权限说明，验证独立目录安装本地 SDK 包。同协议 40 次对照已完成，包含两次超出工具调用预算的失败样本。两站本地预览和最终 SDK 候选通过 Owner 自验。
6. **外部留存与决策。** shadcn/ui 与 MUI 两项上游任务已分别用固定版本完成我方复跑，并向各自项目发出一份验证邀请。等待开发者回传其客户端结果，再分别统计接入、重复使用、耗时与付费意向。[阶段六本地回执](./evals/upstream-reruns.phase-6.json)
