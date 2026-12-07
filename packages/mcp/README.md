# @next-ai-ready/mcp

MCP adapter: actions → tools, graph pages → `airead://page/*` resources and read-only discovery tools.

Transport (HTTP/stdio) lives in `@next-ai-ready/next`. Peer deps: `mcp-handler`, `@modelcontextprotocol/sdk`.

## Action results and read-only hints

The development version supports two optional settings on `defineAction` when the MCP server provides `registerTool`. Set `mcp.readOnlyHint` to describe the tool's effects. Keep authorization in the action's `auth` hook. Set `mcp.structuredOutput` to publish a JSON-compatible Zod v4 object `output` as the tool's `outputSchema`. A successful call then returns both `structuredContent` and the same JSON in a text block.

```ts
const search = defineAction({
  name: "search_books",
  description: "Find books in the public catalogue",
  public: true,
  input: z.object({ query: z.string().min(1) }),
  output: z.object({ titles: z.array(z.string()) }),
  mcp: { readOnlyHint: true, structuredOutput: true },
  handler: ({ query }) => catalog.searchTitles(query),
})
```

In this example, `catalog.searchTitles` returns an object such as `{ titles: ["A Wizard of Earthsea"] }`. A result that violates the advertised object contract produces a tool error. Legacy `tool()` registrations and actions without the structured output option use the existing text format.

## Graph-backed page tools

Passing a `SemanticGraph` to `registerAiReady(server, { graph })` automatically registers:

| Tool | Input | Limits |
|---|---|---|
| `list_pages` | `{ cursor?, limit? }` | `limit` defaults to 20 and is capped at 50; `cursor` is an absolute site route up to 512 characters. |
| `get_page` | `{ route }` | `route` is a safe absolute site route from 1 to 512 characters; returns metadata and full AI-ready Markdown. |
| `search_pages` | `{ query, locale?, limit? }` | `query` is 1–200 characters; `locale` narrows multilingual graphs; `limit` defaults to 5 and is capped at 20. |

`search_pages` uses the shared `PageSearchProvider` from `@next-ai-ready/semantic`. The default provider performs deterministic local lexical ranking over the pre-built graph, including CJK-aware tokenization, bounded Latin prefix matching, inverse-document-frequency weighting, and site-name suppression when a query contains more specific task terms. It does not call an external API or require a vector database. Omit `graph` to register action tools without page tools or resources.

```ts
const result = registerAiReady(server, { graph })
// result.tools includes action tools plus list_pages, get_page, and search_pages.
```

To use a runtime index, pass a provider while keeping the MCP contract unchanged:

```ts
registerAiReady(server, { graph, searchProvider })
```

Part of [next-ai-ready](../../README.md). Pre-alpha.
