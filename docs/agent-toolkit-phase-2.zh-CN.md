# 第二阶段 · Best of JS 外部接入

**状态：我方接入通过 Owner 自验，等待维护者独立复跑。** 2026 年 11 月 29 日，Best of JS 维护者 Michael Rambeau 提出，希望 Agent 能查询哪些开源项目在一段时间内涨星最快，并要求标签和周排序与网站一致。12 月 7 日，我们把其中一项工具 `search_projects` 做成可检出的草稿 PR，并请他用自己的开发目录或预览环境运行。[维护者原始需求 #559](https://github.com/bestofjs/bestofjs/issues/559) · [接入和复跑邀请 #568](https://github.com/bestofjs/bestofjs/pull/568)

## 本次接入

Agent 可以按关键词和标签查项目，读取总星数、日周月年增量和项目链接。工具与原有 HTML 和 Markdown 页面共用查询解析、数据库查询及缓存。主站通过 `/mcp` 提供只读访问，No AI 配置返回 404。我们用第一阶段的 Skill 指导实现，按上游选型采用官方 MCP Server SDK v2 和 `mcp-handler`。这个试点验证 Skill 在现有项目上的接入方法，不能据此推算 Next AI Ready npm 包的安装量。

上游 issue 还列有项目详情、标签列表和月榜。本 PR 只交付项目搜索。上游基线为 `bf4bf3f`，提交复跑的版本为 `d3e6940`。[受测代码](https://github.com/mustcanbedo/bestofjs/tree/d3e69401b6a5b1246b28c4bcd2d035b74057a4a3)

## Owner 实际看到的结果

使用真实 Next.js 16.4.5 服务和临时 PostgreSQL。公开页面在采样时共列出 69 个匹配项目，我们取当页 30 行的名称、描述、星数和增量构建样本，其余关联数据在本地补齐。应用账户仅有查询权限。以下排名限于该样本和采样时间。[公开榜单](https://bestofjs.org/projects.md?tags=react&tags=component&sort=weekly)

| 输入 | 本地匹配数 | HTML 和官方 MCP 客户端返回的前五名 |
| --- | ---: | --- |
| React + Component，按周排序 | 30 | astryx、shadcnui、magic-ui、radix、canvas-ui |
| 相同标签，增加关键词 `shadcn` | 7 | shadcnui、cult-ui、reui、tweakcn、shadcnspace |
| 相同标签，增加一个不存在的词 | 0 | 空列表 |

首行前五名的周增量依次为 1,352、638、366、152 和 141，与公开页面采样一致。我还让第二次 MCP 调用丢掉关键词，保留页面的真实查询。验收脚本在第一组通过，在第二组报排名不符并以 1 退出。53 项 Web 测试、TypeScript、Biome 均通过。No AI 实例的 `POST /mcp` 和 `GET /projects.md` 均实测返回 404。[运行记录](./evals/bestofjs.owner-review.phase-2.json)

## 等待维护者的回执

**上游 CI 尚未通过。** 在提交 `d3e6940` 上，Actions 的 `PR check` 为 `action_required`，当次作业数为 0。三个 Vercel 预览均显示 `FAILURE`，原因都是需要上游团队授权部署。提交账号在上游只有读取权限。Owner 在干净 Linux/amd64 容器里用 Node 24.23.0、pnpm 12.3.4 运行此提交的 CI 命令。类型检查 6/6、lint 6/6、Web 单测 53/53 全部通过。已请维护者批准 Actions，并可使用自己的开发数据库完成下列业务复跑。[Actions 运行](https://github.com/bestofjs/bestofjs/actions/runs/47808596156) · [本地 Linux 回执](./evals/bestofjs-ci.phase-6.json) · [维护者跟进](https://github.com/bestofjs/bestofjs/pull/568#issuecomment-7486321237)

维护者在上述 PR 分支安装依赖，用现有且含周趋势的开发数据库启动 `pnpm -F web dev`，然后在仓库根目录运行以下命令。脚本也支持 `--url` 指向运行此分支的预览站。主站默认地址为 `http://localhost:3000`。[上游复跑说明](https://github.com/mustcanbedo/bestofjs/blob/d3e69401b6a5b1246b28c4bcd2d035b74057a4a3/docs/features/markdown-for-agents.md#verify-project-search-over-mcp)

```sh
node apps/web/scripts/verify-mcp-search.mjs
```

PR 已请求对方回贴两行有序结果或首个失败，方便时附上准备耗时。真实排名允许随日期变化。验收依据是同一环境下工具与页面是否一致。Vercel 机器人提示预览需要上游团队授权，本地复跑路径已验证。收到维护者回执后记录其链接、版本、运行环境、实际结果和可获得的耗时，再更新阶段结论。[PR 讨论](https://github.com/bestofjs/bestofjs/pull/568)
