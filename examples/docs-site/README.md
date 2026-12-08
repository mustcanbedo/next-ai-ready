# next-ai-ready documentation site

Dogfood example for the [next-ai-ready](https://github.com/next-ai-ready/next-ai-ready) framework. This Next.js app demonstrates Knowledge + Capability planes with bilingual docs (en/zh).

## Quick start

From the monorepo root:

```bash
pnpm install
pnpm build
cd examples/docs-site
pnpm dev
```

**Production URL:** [nextaiready.com](https://nextaiready.com/en)

Optional env (Vercel → Settings → Environment Variables):

| Variable | Purpose |
|----------|---------|
| `SITE_URL` | Override `baseUrl` for llms/openapi metadata (defaults to `https://nextaiready.com`) |
| `NEXT_PUBLIC_AGENT_APP_ORIGIN` | Set before building to point the rendered Agent Readiness links at a preview (defaults to `https://next-ai-ready-agent.vercel.app`). |
| `NEXT_PUBLIC_AGENT_APP_QA` | Set to `1` when linking to the Netlify QA preview. English and Chinese Agent links include `?qa=1` so testers can submit a check in that environment. |
| `NEXT_AI_READY_MCP_TOKEN` | Bearer token for `/api/mcp` in production |

AI endpoints (after `next-ai-ready build` / prebuild):

- `/llms.txt`, `/openapi.json`, `/tools.json`
- `POST /api/actions/<name>` — demo actions: `search_docs`, `get_page_content`, `list_api_methods`
- `/api/mcp` — MCP HTTP transport

## Structure

| Path | Purpose |
|------|---------|
| `content/{en,zh}/docs/` | MDX scanned by `next-ai-ready build` (routes match `/en/docs/...` UI paths) |
| `ai-ready.config.mjs` | Framework config |
| `app/%5Fai-ready/**` | Thin handler re-exports |
| `actions/` | Demo Capability-plane actions |
| `instrumentation.ts` | Edge-safe entry — loads Node hooks when `NEXT_RUNTIME === "nodejs"` |
| `instrumentation-node.ts` | `registerAiHooks` via `next-ai-ready/hooks` |

Site UI reads MDX via `lib/docs.ts` (dual-track); AI artifacts come from the framework build pipeline.

## Dual-track architecture

This site intentionally uses **two pipelines** from the same MDX files:

| Track | Code | What it powers |
|-------|------|----------------|
| **UI** | `lib/docs.ts` + `MdxContent` | Sidebar, doc pages, marketing layout |
| **AI** | `next-ai-ready build` → graph + `public/*` | `/llms.txt`, JSON-LD, OpenAPI, MCP, actions |

Important:

- **UI rendering is not full MDX.** `MdxContent` is a lightweight Markdown subset (headings, lists, code, tables). It does not execute MDX exports or React components.
- **AI extraction uses the framework compiler** (`@next-ai-ready/mdx`). Frontmatter fields like `summary`, `questions`, and `tags` feed the semantic graph.
- Content lives under `content/{locale}/docs/**` so scanner routes (`/en/docs/introduction`) match App Router URLs.

When editing docs, verify both:

1. `pnpm dev` — page looks correct in the browser
2. `node ../../packages/meta/dist/cli.js build && node ../../packages/meta/dist/cli.js doctor --score` — AI artifacts stay healthy

Curated FAQ for all pages lives in `scripts/faq-curated.mjs`. Re-apply after adding pages:

```bash
pnpm faq:apply
```

## Build artifacts policy

This example **commits** AI artifacts under `public/` and `.next-ai-ready/` so Vercel and clones see consistent files. After editing MDX or framework packages:

```bash
node ../../packages/meta/dist/cli.js build
node scripts/check-artifacts-drift.mjs   # fails if git diff on tracked artifacts
```

Tracked paths (in git): `public/llms.txt`, `public/llms-full.txt`, `public/openapi.json`, `public/tools.json`, `public/.well-known/ai-plugin.json`. Graph lives in `.next-ai-ready/` (gitignored; checked by smoke).

Alternative for new projects: gitignore these paths and rely on `prebuild` only — see [docs/ga-readiness.md](../../docs/ga-readiness.md).

## Smoke test

From `examples/docs-site`:

```bash
node scripts/docs-site-smoke.mjs
```

Runs build artifact checks (URLs, OpenAPI route hints, curated FAQ in graph + llms-full) and prints doctor score.

```bash
pnpm check:artifacts   # after build — no committed drift
```

See [`docs/pre-docs-site-checklist.md`](../../docs/pre-docs-site-checklist.md) for the full dogfood checklist.
