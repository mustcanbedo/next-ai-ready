# Read-only catalog example

The Demo Shop shows one catalog search through a Next.js page, an HTTP Action, and MCP. They share the same fixed products and search function in `lib/catalog.mjs`. The `search_products` action accepts a keyword of 1–80 characters after trimming, matches names and tags case-insensitively, and returns product IDs, names, and prices in USD.

## Run locally

From the repository root, install with the workspace's pinned pnpm version, build the example and its SDK dependencies, and start the production server on loopback.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm --filter '@next-ai-ready/example-ecommerce...' -r build
NEXT_AI_READY_MCP_TOKEN=catalog-fixture-mcp-token \
  corepack pnpm --filter @next-ai-ready/example-ecommerce start --hostname 127.0.0.1 --port 3043
```

Open [the catalog](http://127.0.0.1:3043/?q=merch) to find products tagged `merch`. The expected rows are LLM Mug at USD 18 and Sticker Pack at USD 9, in that order.

## Call the same search

```bash
curl --fail-with-body http://127.0.0.1:3043/api/actions/search_products \
  -H 'Content-Type: application/json' \
  --data '{"q":"merch"}'
```

The HTTP Action returns `{"ok":true,"data":{"results":[{"id":"mug","name":"LLM Mug","price":18},{"id":"stickers","name":"Sticker Pack","price":9}]}}`. HTTP Actions serve this public fixture data anonymously. Discovery files are available at `/openapi.json` and `/tools.json`. The OpenAPI document uses the example shop domain and the local server accepts the same action paths.

For MCP Streamable HTTP, configure the client with `http://127.0.0.1:3043/api/mcp/mcp` and `Authorization: Bearer catalog-fixture-mcp-token`. The production MCP endpoint requires the bearer token configured at startup. List tools, then call `search_products` with `{"q":"merch"}` to receive the same results as JSON in an MCP text response.

This source example also opts in to the unreleased SDK candidate's `mcp.readOnlyHint` and `mcp.structuredOutput`. With modern MCP registration, `tools/list` includes `annotations.readOnlyHint: true` and an `outputSchema` for `{ results: [...] }`. The successful call includes the same object in `structuredContent` alongside the JSON text. The previously packaged catalog download and npm alpha.22 use the text payload.

For local MCP stdio, use the command below from the repository root as the client subprocess. The local process reads this same fixture without a running Next.js server.

```bash
corepack pnpm --dir examples/ecommerce exec node ../../packages/meta/dist/cli.js mcp --no-resources
```

The example also retains `get_product_page` for the two checked-in Markdown product pages. It accepts a product ID and only reads content for those fixed pages.
