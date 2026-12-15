# @next-ai-ready/mcp

## 0.1.0-alpha.22

### Patch Changes

- e2d6ec4: Hide absolute build paths and unsafe source identifiers in public page AI JSON. Preserve relative source paths, citations and the private graph. Update the MCP package to depend on the patched renderer.
- Updated dependencies [e2d6ec4]
  - @next-ai-ready/llms@0.1.0-alpha.22

## 0.1.0-alpha.21

### Patch Changes

- Publish the accepted alpha SDK through GitHub Actions Trusted Publishing with npm provenance.
- Updated dependencies
  - @next-ai-ready/actions@0.1.0-alpha.19
  - @next-ai-ready/core@0.1.0-alpha.19
  - @next-ai-ready/llms@0.1.0-alpha.21
  - @next-ai-ready/semantic@0.1.0-alpha.19

## 0.1.0-alpha.20

### Patch Changes

- dd2bd05: Actions can declare a read-only hint and opt into validated structured object results for modern MCP clients. Successful structured calls include both the object and its JSON text.
- Updated dependencies [dd2bd05]
  - @next-ai-ready/core@0.1.0-alpha.18
  - @next-ai-ready/actions@0.1.0-alpha.18
  - @next-ai-ready/llms@0.1.0-alpha.20
  - @next-ai-ready/semantic@0.1.0-alpha.18

## 0.1.0-alpha.19

### Patch Changes

- 3f374cb: Preserve strict, stripping, and passthrough Zod object input policies when registering tools with the modern MCP SDK. Keep raw-shape registration for legacy MCP servers.
- Updated dependencies [0d6f0e5]
- Updated dependencies [7e357b0]
  - @next-ai-ready/core@0.1.0-alpha.17
  - @next-ai-ready/semantic@0.1.0-alpha.17
  - @next-ai-ready/llms@0.1.0-alpha.19
  - @next-ai-ready/actions@0.1.0-alpha.17

## 0.1.0-alpha.18

### Patch Changes

- 980abbf: Publish the canonical nextaiready.com homepage metadata already present in the
  workspace manifests. The existing published versions of these seven packages
  still point to the previous Vercel origin. This is a metadata correction, not a
  runtime API change or a claim that all package dist-tags have been promoted.
- Updated dependencies [980abbf]
- Updated dependencies [fd5937d]
  - @next-ai-ready/actions@0.1.0-alpha.16
  - @next-ai-ready/core@0.1.0-alpha.16
  - @next-ai-ready/llms@0.1.0-alpha.18
  - @next-ai-ready/semantic@0.1.0-alpha.16

## 0.1.0-alpha.17

### Patch Changes

- 914e887: Improve deterministic page retrieval with CJK-aware tokenization, bounded
  Latin prefix matching, inverse-document-frequency term weighting, and
  site-name suppression for task queries. Add a bilingual, human-labeled search
  intent evaluation gate that measures Top-1, Top-3, and MRR against the
  documentation corpus.
- 886deef: Add a public, replaceable `PageSearchProvider` and make MCP and HTTP page
  search share the same deterministic graph ranking implementation.
- Updated dependencies [e0f93dd]
- Updated dependencies [886deef]
  - @next-ai-ready/core@0.1.0-alpha.15
  - @next-ai-ready/semantic@0.1.0-alpha.15
  - @next-ai-ready/actions@0.1.0-alpha.15
  - @next-ai-ready/llms@0.1.0-alpha.17

## 0.1.0-alpha.16

### Patch Changes

- Republish the MCP package with the updated `@next-ai-ready/llms` dependency so
  the public manifest remains aligned with the workspace release graph.

## 0.1.0-alpha.15

### Patch Changes

- 45b6c33: Discover Markdown and MDX from root or `src/` App Router and content directories by default, with correct routes for Nextra and Fumadocs projects. Add locale filtering to MCP page search and tested Nextra 4 and Fumadocs integration guides.
- Updated dependencies [45b6c33]
  - @next-ai-ready/core@0.1.0-alpha.14
  - @next-ai-ready/actions@0.1.0-alpha.14
  - @next-ai-ready/llms@0.1.0-alpha.15
  - @next-ai-ready/semantic@0.1.0-alpha.14

## 0.1.0-alpha.14

### Patch Changes

- b972b61: Add searchable npm metadata, repository links, and a release-time metadata gate for every public package. The alpha release workflow can now explicitly promote verified user-facing packages to the `latest` dist-tag.
- Updated dependencies [b972b61]
  - @next-ai-ready/actions@0.1.0-alpha.13
  - @next-ai-ready/core@0.1.0-alpha.13
  - @next-ai-ready/llms@0.1.0-alpha.14
  - @next-ai-ready/semantic@0.1.0-alpha.13

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies [5a45ab0]
  - @next-ai-ready/semantic@0.1.0-alpha.12
  - @next-ai-ready/core@0.1.0-alpha.12
  - @next-ai-ready/llms@0.1.0-alpha.13
  - @next-ai-ready/actions@0.1.0-alpha.12

## 0.1.0-alpha.12

### Minor Changes

- dd4eb8d: Add graph-backed `list_pages`, `get_page`, and deterministic local `search_pages` MCP tools. They register automatically when `registerAiReady` receives a SemanticGraph and enforce bounded pagination, query, result, and route inputs.

## 0.1.0-alpha.11

### Patch Changes

- f3d8a99: Adopter UX: llms-full FAQ sections, doctor robots.ts + emit.robots fix, Top fixes actionItems, docs hub and GA/post-GA guides.
- Updated dependencies [f3d8a99]
- Updated dependencies [db3a892]
  - @next-ai-ready/llms@0.1.0-alpha.11
  - @next-ai-ready/core@0.1.0-alpha.11
  - @next-ai-ready/semantic@0.1.0-alpha.11
  - @next-ai-ready/actions@0.1.0-alpha.11

## 0.1.0-alpha.9

### Patch Changes

- Fix npm publish: use pnpm publish so workspace:\* resolves to semver (alpha.8 was broken on registry).
- Updated dependencies
  - @next-ai-ready/core@0.1.0-alpha.9
  - @next-ai-ready/actions@0.1.0-alpha.9
  - @next-ai-ready/semantic@0.1.0-alpha.9
  - @next-ai-ready/llms@0.1.0-alpha.9

## 0.1.0-alpha.8

### Patch Changes

- 4aaaf1d: Phase 6 foundation: locale graph, content sources, embeddings, SemanticProvider hook, Edge fetch loader, recipes + tool preview. C-\* refactors complete.
- Updated dependencies [4aaaf1d]
  - @next-ai-ready/core@0.1.0-alpha.8
  - @next-ai-ready/semantic@0.1.0-alpha.8
  - @next-ai-ready/actions@0.1.0-alpha.8
  - @next-ai-ready/llms@0.1.0-alpha.8
