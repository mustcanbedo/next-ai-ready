# E-commerce example (R-09)

Minimal **Capability + Knowledge** demo without a full Next.js UI.

## Actions

- `search_products` — keyword search over a static catalog
- `get_product_page` — read product MDX from `content/products/`

## Try it

Start at the repository root with Node.js 20+ and pnpm 9.12.0. On a fresh
checkout, pnpm may warn that it cannot link `next-ai-ready` before the local
CLI has been compiled. The filter below builds the SDK dependencies first,
then runs this example's build script.

```bash
pnpm install --frozen-lockfile
pnpm --filter '@next-ai-ready/example-ecommerce...' run build
cd examples/ecommerce
node ../../packages/meta/dist/cli.js doctor --score
```

Look for `2 routes, 2 actions, 9 files written`. The graph in
`.next-ai-ready/graph.json` contains `/products/hoodie` and `/products/mug`.
Both actions appear in `public/openapi.json`. This example generates files
without starting an HTTP server.

`doctor` can report warnings for this minimal example. Its build check looks
for `next-ai-ready build` in the package scripts and can miss the direct
`node ../../packages/meta/dist/cli.js build` invocation used here. If the build
completed and the files above were generated, skip that suggestion. Adding
a second build step would run the same CLI twice.
