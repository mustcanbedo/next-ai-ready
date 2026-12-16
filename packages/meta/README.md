# next-ai-ready

Generate `llms.txt`, per-page Markdown and structured data from existing content in a Next.js App Router project, without replacing its UI.

Currently alpha. The default setup is Knowledge-only; agent actions and MCP are opt-in.

## MCP transport migration / MCP 传输迁移

**This version supports only Streamable HTTP for network MCP.** Local stdio and REST stay unchanged. If you use legacy SSE, upgrade to a client that supports Streamable HTTP, select that transport and keep your authentication settings. Replace `/api/mcp/sse` and `/api/mcp/message` with one URL on the same origin, `/api/mcp/mcp` by default or `<basePath>/mcp` for a custom prefix.

Discard the old `sessionId` and message URL. Reconnect, find the expected tool with `tools/list`, then verify the output of a side-effect-free `tools/call` with known input. After authentication, old paths return HTTP 410 with `legacy_sse_removed` and the new path in `endpoint`. Some clients hide this response. The published `0.1.0-alpha.25` lacks this notice. A `text/event-stream` response is still valid with Streamable HTTP.

**此版本的 MCP 网络入口只支持 Streamable HTTP。** stdio 和 REST 用法不变。旧 SSE 用户请升级到支持 Streamable HTTP 的客户端，切换传输方式并保留鉴权设置。将旧地址 `/api/mcp/sse` 和 `/api/mcp/message` 改为同一站点的单一地址，默认使用 `/api/mcp/mcp`，自定义前缀使用 `<basePath>/mcp`。

丢弃旧 `sessionId` 和消息地址。重新连接，用 `tools/list` 核对工具名，再用 `tools/call` 给无副作用的测试工具传入已知输入，核对实际返回值。鉴权通过后，旧地址返回 HTTP 410，错误码为 `legacy_sse_removed`，`endpoint` 给出新路径。部分客户端不会显示错误正文。已发布的 `0.1.0-alpha.25` 不含这项提示。Streamable HTTP 仍可返回 `text/event-stream`。

```bash
pnpm add next-ai-ready@alpha
npx next-ai-ready init
```

**Install and verify:** [English](https://nextaiready.com/en/docs/installation) | [中文](https://nextaiready.com/zh/docs/installation)

**Next.js llms.txt walkthrough:** [English](https://nextaiready.com/en/docs/guides/nextjs-llms-txt) | [中文](https://nextaiready.com/zh/docs/guides/nextjs-llms-txt)

[Luvattu](https://luvattu.com/#check) checks a public page’s initial HTML for readable text. No installation required. To use Luvattu’s open-source SDK with Next.js, see the [next-ai-ready README](https://github.com/mustcanbedo/next-ai-ready/blob/main/README.md).

在 [Luvattu 官网](https://luvattu.com/zh#check) 可以检查公开网页的初始 HTML 中是否有可读正文，无需安装。要在 Next.js 中使用 Luvattu 的开源 SDK，请看 [next-ai-ready 中文说明](https://github.com/mustcanbedo/next-ai-ready/blob/main/README.zh-CN.md)。

## Public entrypoints

Consumer apps should install only this package. Use focused subpaths in Next.js runtime and configuration files:

```js
// next.config.mjs
import { withAiReady } from "next-ai-ready/config"
```

Choose one source for `/robots.txt`. The default SDK build writes
`public/robots.txt` and can overwrite your own file. Back up existing rules and
sitemap directives before making changes. `next-ai-ready init` sets up the
build step without writing robots.txt.

If you manage a static file or a dynamic route, disable SDK output **before
the first SDK or project build, or before starting a development command
that generates files**. `next-ai-ready dev` runs a build immediately. Set `robots: false` in the existing `emit`
object or add `emit: { robots: false }` to the SDK config. This preserves an
existing file. Keep your current source if you cannot migrate every directive.

For the optional dynamic route below, adapt and verify the policy separately.
The example does not merge your rules or sitemap directives. Move the backed-up
static file out of `public/` before enabling the route. Never serve both at
the same path.

Keep AI search visible while opting out of model-training crawlers:

```ts
// app/robots.ts
import { aiRobots } from "next-ai-ready/robots"

export default function robots() {
  return aiRobots(
    { name: "Acme", baseUrl: "https://acme.com" },
    {
      aiBots: {
        search: "allow",
        training: "disallow",
        user: "allow",
        other: "disallow",
      },
    },
  )
}
```

- `next-ai-ready` — authoring and build-time helpers
- `next-ai-ready/config` — `withAiReady()`
- `next-ai-ready/robots` — dynamic robots helpers
- `next-ai-ready/hooks` — runtime observability
- `next-ai-ready/handlers/*` — App Router handlers
- `next-ai-ready/audit` — programmatic deployment audit

Focused subpaths keep CLI and content-scanning dependencies out of Next.js runtime bundles.
