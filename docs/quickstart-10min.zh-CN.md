# 10 分钟上手

在本机新建 Next.js 应用，验证索引能找到一篇真实的 Markdown 文档，同时首页仍返回 HTML。
依赖下载和生产构建需要额外时间。基础流程无需账号、密钥、Actions 或 MCP。

已有项目？先看[已有应用](#已有应用)。任何一步遇阻，都可以跳到[自愿反馈](#自愿反馈)。

## 1. 新建应用

准备 Node.js 20 或更高版本和 npm。在其他项目之外打开 POSIX 终端，确保 `my-app`
尚不存在。若 npm 询问是否安装脚手架，确认包名和版本后继续。

```bash
npm create next-ai-ready@0.1.0-alpha.14 my-app
cd my-app
npm install --save-exact next-ai-ready@0.1.0-alpha.26
npm ls --depth=0 next-ai-ready next react react-dom zod
npx next-ai-ready init
```

脚手架和 SDK 分别发布。模板使用会变动的 SDK 标签 `alpha`。上面的安装命令固定 SDK
版本，同时安装 Next.js 15、React 19、Zod 4 等项目依赖。保留生成的锁文件。
本次验证生产构建，先跳过脚手架提示的开发服务器命令。

## 2. 核对生成文件

脚手架提供 `app/layout.tsx`、`app/page.tsx` 和 `content/index.mdx`，请保留初始页面。
这个 TypeScript 应用执行 `init` 后会新增 `ai-ready.config.ts`、路由处理文件和
包含 `withAiReady({ agentReadable: true })` 的 `next.config.mjs`。

本地验证先保留默认站点地址 `https://example.com` 和内容匹配规则
`content/**/*.{md,mdx}`。部署前在已有配置中填入实际站点名称、描述和不带尾斜杠的生产域名，
替换示例内容后重新构建。不要另建第二份配置。

## 3. 核对构建脚本

打开 `package.json`。新应用的 `scripts` 中应已有下面的 `build` 项。

```json
{"build": "next-ai-ready build && next build"}
```

保留 `dev`、`start`、`typecheck` 和其他已有脚本。不要另加 `prebuild` 或单独再跑
SDK 构建。已有项目请先阅读文末说明，再决定如何执行 `init`。

## 4. 添加内容并构建一次

在示例项目中创建新文件。引号可以保留正文中的反引号。

```bash
mkdir -p content/docs
cat > content/docs/intro.mdx <<'MDX'
---
title: 简介
summary: 安装示例项目依赖。
---

# 简介

在项目根目录运行 `npm install` 安装依赖。
MDX
npm run build
npx next-ai-ready doctor --score
npm run start -- --hostname 127.0.0.1 --port 3000
```

确认 SDK 只生成一次，随后才开始 Next.js 构建。检查 `.next-ai-ready/graph.json`、
`public/llms.txt` 和 doctor 的 **退出码为 0 且错误数为 0**。遇到错误请停下并查看第 6 步。
保持生产服务运行，继续第 5 步。

## 5. 验证响应

打开第二个终端，访问本机服务。

```bash
curl -i http://127.0.0.1:3000/llms.txt
curl -i http://127.0.0.1:3000/llms-full.txt
curl -i http://127.0.0.1:3000/docs/intro.md
curl -i -H 'Accept: text/html' http://127.0.0.1:3000/
```

四个请求都应返回 HTTP 200，还需核对正文。

- 默认配置下，索引包含 `https://example.com/docs/intro`，全文包含安装依赖的说明。
- 单页返回 `text/markdown`、标题“简介”和在项目根目录运行 `npm install` 安装依赖的句子。
  如果 200 响应含 `document_status: "not_found"`，拿到的是恢复文档。检查文件名、
  内容匹配规则和构建输出，停止服务后重新构建并启动。
- 首页返回 `text/html` 并显示 **My AI-ready app**。新增 MDX 不会创建网页路由，
  直接以 HTML 访问 `/docs/intro` 可能返回 404。请用上面的本机 `.md` 地址验收正文。

完成后按 Ctrl+C 停止服务。

## 6. 解读 doctor

SDK `0.1.0-alpha.26` 的 doctor 可能显示 `Found ai-ready.config.mjs`，
即使本例实际只生成了 `ai-ready.config.ts`。请以实际文件为准，不要为了匹配提示另建配置。

先修复错误，再检查告警。高分无法代替 HTTP 验证。

纯知识模式下缺少 OpenAPI 的误报修复已随 alpha.22 发布。仍在使用 alpha.21 的用户请升级。
OpenAPI 是可选能力，无需为消除此告警启用。

| 检查项 | 处理方法 |
|---|---|
| 缺少构建接线或内容图 | 核对第 3 步，在应用根目录执行一次项目构建。 |
| 缺少 robots 文件 | 检查生成的 `public/robots.txt`，或配合 `emit.robots: false` 使用 `app/robots.ts`。 |
| 缺少作者、日期或 JSON-LD | 补充真实的 `author`、`updatedAt` 和相关结构化数据。 |

### 自愿反馈

有原讨论时，成功或失败都可优先回原帖。有疑问可到 [GitHub Q&A](https://github.com/mustcanbedo/next-ai-ready/discussions/categories/q-a) 提问。
没有原讨论也没有疑问？如果你亲自跑完这些步骤，doctor 退出码为 0 且零错误，第 5 步四项响应均符合预期，可在 [General](https://github.com/mustcanbedo/next-ai-ready/discussions/categories/general) 自愿分享结果。
发帖需登录，内容公开。不会自动上传结果，无需申请接入协助。
只写 SDK、Next.js 和包管理器版本、步骤、预期与实得。勿贴网址、路径、输入原文、
命令日志、报告、密钥或个人与客户资料。不便公开就只留在本机。

## 7. 可选能力

默认应用未启用 OpenAPI、工具或 MCP 路由。示例中 `/openapi.json`、`/tools.json`
和 `/api/mcp/mcp` 返回 404 属于预期。

如需另外测试可调用能力，先停止服务，执行
`npm install @modelcontextprotocol/sdk@1.32.2 mcp-handler@1.0.6` 和
`npx next-ai-ready init --with-capabilities`，保留 Zod 4。检查生成的动作以及配置中
指向 `./actions/index.ts` 的引用，再重新构建。为服务端环境变量
`NEXT_AI_READY_MCP_TOKEN` 配置新生成的私密值。重启服务，让支持 Streamable HTTP 的客户端
使用 Bearer 认证连接 `http://127.0.0.1:3000/api/mcp/mcp`。确认初始化成功、
初始化完成通知返回 202，再用 `tools/list` 和只读 `ping` 调用验证结果。
详见 [MCP 说明](../packages/next/README.md)。

## 已有应用

**只有 `src/app`、没有根目录 `app`？请先停下。** 确认所用 SDK 版本能保留原路由之前，不要运行 `init`。实测 `next-ai-ready@0.1.0-alpha.26` 会新建根目录 `app`，可能遮住原有路由。关闭静态 robots 输出也无法避免。

**自行管理 robots.txt？** 安装或接入 SDK 前，先备份 `public/robots.txt` 和已有的 robots 路由。默认构建可能覆盖 `public/robots.txt` 或遮住路由。两者并存时，备份两处后只保留一个来源。

自管规则时，接线后在已有的 `ai-ready.config.*` 中将 `emit.robots` 设为 `false`。没有 `emit` 时添加 `emit: { robots: false }`。首次运行 `next-ai-ready dev`、`next-ai-ready build` 或触发 SDK 的项目构建前，务必完成这一步。关闭写入不会删除已有文件。构建后，请核对 `/robots.txt` 实际响应中的原有规则和 Sitemap 指令。

适用于 Next.js 14.2+ 的 App Router，路由使用 Node.js 运行时，需要服务端。
不支持静态导出或 Pages Router。先在干净副本里检查变更，保留原有命令和配置。
若已有钩子或 CI 负责生成，先核对谁会单独调用它。已发布的 SDK 在已有独立钩子时
仍可能给主脚本添加生成命令。确保框架构建前只生成一次，并检查禁用钩子时是否仍会生成。

可以保留 TSX 页面，参照[文档站](../examples/docs-site/README.md)并行维护 MDX。
另见[架构](./architecture.md)和[自定义内容源](./phase6-design.md)。
