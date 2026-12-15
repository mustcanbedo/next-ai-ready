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
| `NEXT_AI_READY_MCP_TOKEN` | Bearer token for `/api/mcp` in production |

AI endpoints after `pnpm run prebuild` in `examples/docs-site`:

- `/llms.txt`, `/openapi.json`, `/tools.json`
- `POST /api/actions/<name>` — demo actions: `search_docs`, `get_page_content`, `list_api_methods`
- `/api/mcp` — MCP HTTP transport

## Structure

| Path | Purpose |
|------|---------|
| `content/{en,zh}/docs/` | MDX scanned during `pnpm run prebuild` (routes match `/en/docs/...` UI paths) |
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
| **AI** | `pnpm run prebuild` → graph with aligned citations + `public/*` | `/llms.txt`, JSON-LD, OpenAPI, MCP, actions |

Important:

- **UI rendering is not full MDX.** `MdxContent` is a lightweight Markdown subset (headings, lists, code, tables). It does not execute MDX exports or React components.
- **AI extraction uses the framework compiler** (`@next-ai-ready/mdx`). Frontmatter fields like `summary`, `questions`, and `tags` feed the semantic graph.
- Content lives under `content/{locale}/docs/**` so scanner routes (`/en/docs/introduction`) match App Router URLs.

After building the workspace packages, run these checks from `examples/docs-site`:

1. Run `pnpm run prebuild && node ../../packages/meta/dist/cli.js doctor --score` to regenerate the AI files, align citations, and check the doctor score.
2. Run `pnpm dev`. For each citation URL on the edited page, copy the URL from the generated graph and replace only its origin with the local origin printed by `pnpm dev` (including the port). Keep the path, query string (if any), and fragment unchanged. Open the local URL and verify that the fragment lands on the intended heading in the updated page. Leave `SITE_URL` and the generated files unchanged.

`scripts/faq-curated.mjs` covers only the docs pages listed by locale and slug. For a new page, add its reviewed questions and answers to the matching locale in that file first. Applying the FAQ replaces the entire `questions` list on every mapped page in both languages. Unmapped pages are untouched.

In a clean working copy with the workspace CLI built, run these commands from `examples/docs-site`:

```bash
pnpm run faq:apply
git diff -- content/en/docs content/zh/docs
```

Review the diff for changes to the answers, question order, and formatting. Once the changes look right, run `pnpm run prebuild` to regenerate the graph and align citations. Then check the updated headings on the local site as described above.

## Build artifacts policy

After editing MDX or rebuilding framework packages, run both commands from `examples/docs-site` before staging generated files:

```bash
pnpm run prebuild
pnpm run check:artifacts
```

The prebuild script generates the files and then runs `scripts/align-citations.mjs`. Running the CLI build alone afterward can overwrite the aligned fragments in the ignored `.next-ai-ready/graph.json`. Rerun `pnpm run prebuild` to restore them. For example, a citation for the installation page title should land on `#doc-title` even if a different heading also matches the generated slug.

The drift check runs `git diff` against the index for five tracked files only: `public/llms.txt`, `public/llms-full.txt`, `public/openapi.json`, `public/tools.json`, and `public/.well-known/ai-plugin.json`. Review any differences before staging. Check staged changes separately with `git diff --cached`. The check excludes untracked files, `public/sitemap.md` (also tracked), the ignored graph, and rendered heading targets.

If a new project ignores generated files, run the full `prebuild` before deployment and adapt the Git check to your tracked files — see [docs/ga-readiness.md](../../docs/ga-readiness.md).

## Smoke test

From `examples/docs-site`:

```bash
node scripts/docs-site-smoke.mjs
```

Runs build artifact checks (URLs, OpenAPI route hints, curated FAQ in graph + llms-full) and prints doctor score.

```bash
pnpm run check:artifacts   # check the five files for unstaged changes
```

See [`docs/pre-docs-site-checklist.md`](../../docs/pre-docs-site-checklist.md) for the full dogfood checklist.
