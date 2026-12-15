# @next-ai-ready/next

Next.js integration: `withAiReady()`, route handlers, and CLI (`build`, `init`, `doctor`, `audit`, `dev`, `mcp`). Missing Markdown pages return a noindex recovery document while browser HTML 404 behavior remains unchanged.

## MCP transport migration / MCP 传输迁移

**This version supports only Streamable HTTP for network MCP.** Local stdio and REST stay unchanged. If you use legacy SSE, upgrade to a client that supports Streamable HTTP, select that transport and keep your authentication settings. Replace `/api/mcp/sse` and `/api/mcp/message` with one URL on the same origin, `/api/mcp/mcp` by default or `<basePath>/mcp` for a custom prefix.

Discard the old `sessionId` and message URL. Reconnect, find the expected tool with `tools/list`, then verify the output of a side-effect-free `tools/call` with known input. After authentication, old paths return HTTP 410 with `legacy_sse_removed` and the new path in `endpoint`. Some clients hide this response. The published `0.1.0-alpha.25` lacks this notice. A `text/event-stream` response is still valid with Streamable HTTP.

**此版本的 MCP 网络入口只支持 Streamable HTTP。** stdio 和 REST 用法不变。旧 SSE 用户请升级到支持 Streamable HTTP 的客户端，切换传输方式并保留鉴权设置。将旧地址 `/api/mcp/sse` 和 `/api/mcp/message` 改为同一站点的单一地址，默认使用 `/api/mcp/mcp`，自定义前缀使用 `<basePath>/mcp`。

丢弃旧 `sessionId` 和消息地址。重新连接，用 `tools/list` 核对工具名，再用 `tools/call` 给无副作用的测试工具传入已知输入，核对实际返回值。鉴权通过后，旧地址返回 HTTP 410，错误码为 `legacy_sse_removed`，`endpoint` 给出新路径。部分客户端不会显示错误正文。已发布的 `0.1.0-alpha.25` 不含这项提示。Streamable HTTP 仍可返回 `text/event-stream`。

## Homepage Markdown

For a generated `app/%5Fai-ready/md/[...path]`, first check `routes` in a
fresh `.next-ai-ready/graph.json`. If only localized homepages exist, use
their Markdown URLs (for example, `/en.md`). A handler cannot add content for
`/`. Skip this step if a root handler or optional catch-all already serves it.

If `/` exists and needs a handler, try `pnpm exec next-ai-ready init` in
a disposable copy after upgrading. Review the diff. If your normal build
already generates the graph, keep your hooks and post-processing and take
only the new `app/%5Fai-ready/md/route.ts`. For JavaScript, use `route.js`
and remove the `: Request` annotation. Check that generation runs once and
`/.md` returns the expected page.

For a custom scaffold under `src/app/`, add the following handler next to the
existing required Markdown catch-all at `src/app/%5Fai-ready/md/route.ts`.
Projects with an optional Markdown catch-all already have a handler for zero
path segments.

```ts
import { GET as handlePageMarkdown } from "next-ai-ready/handlers/page-md"

export function GET(request: Request) {
  return handlePageMarkdown(request, { params: {} })
}

export const runtime = "nodejs"
```

Request `/.md` for the explicit homepage representation. With
`agentReadable` enabled, the homepage serves Markdown when the client gives
Markdown a positive weight and supplies no explicit HTML range, when it
gives Markdown full weight and reduces HTML's weight, or when it excludes
HTML. Competing fractional weights keep HTML. The `/index` and `/index.md`
paths keep their own routing. The negotiated homepage uses a no-store rule to
protect HTML on Next.js versions that replace the configured `Vary` header
during static rendering.

The deployment audit checks the stable homepage URL advertised via
`Content-Location: /.md`. It also recognizes sites that serve a homepage
Markdown variant at `/index.md`.

## Versioned deployment audit

`next-ai-ready audit <url>` defaults to report schema v1, preserving the existing JSON fields, score, and CI exit behavior. Audit v2 keeps its original five weighted dimensions. Use `next-ai-ready audit <url> --version 3 --json` for the opt-in `next-ai-ready.audit.v3` schema with independent Agent Readability, Semantic/AEO Quality, and Agent Capability planes. V3 is a local subset preflight with strict pass-only tier scoring; the official Vercel CLI remains the external source of truth.

Each v3 check includes `judgment.outcome` (`pass`, `fail`, or `unknown`), finite confidence, traceable evidence, and a `none`, `recommended`, or `required` review decision. This keeps scoring severity separate from what the available evidence can actually establish.

The programmatic API follows the same compatibility rule:

```ts
import { runAudit } from "next-ai-ready/audit"

const v1 = await runAudit(url)
const v2 = await runAudit(url, { version: "2" })
const v3 = await runAudit(url, { version: "3" })
```

Consumer apps should install **`next-ai-ready`** (meta) instead of this package directly.

Part of [next-ai-ready](../../README.md). Pre-alpha.
