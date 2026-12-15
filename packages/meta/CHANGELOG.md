# next-ai-ready

## 0.1.0-alpha.26

### Patch Changes

- 6ec8cc5: Fix repeated MCP requests in Next.js routes, preserve the cause of HTTP adapter loading errors, and check existing action sources and route imports before the CLI writes missing capability files.

  **Breaking change for legacy SSE clients.** Switch to Streamable HTTP with your existing authentication. Replace the separate `/api/mcp/sse` and `/api/mcp/message` URLs with `/api/mcp/mcp` on the same origin, or `<basePath>/mcp` for a custom prefix. Discard the old session, reconnect, list tools, and call a known read-only tool to verify the result. Local stdio and REST remain available.

  Keep a workspace's existing direct CLI build when it resolves to the installed next-ai-ready entry point. The doctor command now explains what its script check can verify and asks you to check for an existing build step before adding one.

- Updated dependencies [e2d6ec4]
- Updated dependencies [6ec8cc5]
  - @next-ai-ready/llms@0.1.0-alpha.22
  - @next-ai-ready/mcp@0.1.0-alpha.22
  - @next-ai-ready/next@0.1.0-alpha.26

## 0.1.0-alpha.25

### Patch Changes

- Publish the accepted alpha SDK through GitHub Actions Trusted Publishing with npm provenance.
- Updated dependencies
  - @next-ai-ready/actions@0.1.0-alpha.19
  - @next-ai-ready/core@0.1.0-alpha.19
  - @next-ai-ready/llms@0.1.0-alpha.21
  - @next-ai-ready/mcp@0.1.0-alpha.21
  - @next-ai-ready/mdx@0.1.0-alpha.19
  - @next-ai-ready/next@0.1.0-alpha.25
  - @next-ai-ready/openapi@0.1.0-alpha.19
  - @next-ai-ready/semantic@0.1.0-alpha.19

## 0.1.0-alpha.24

### Patch Changes

- 0b87ff8: Serve the homepage Markdown through content negotiation and the explicit `/.md`
  route. Keep independent `/index` pages and their Markdown paths intact, honor
  unambiguous HTML and Markdown preferences at the homepage, and prevent shared caching
  of a homepage HTML response when Next.js drops the configured `Vary` values.
  Rerun `next-ai-ready init` to add the homepage handler to an existing required
  catch-all scaffold under the project-root `app/` directory.
  The deployment audit now checks the declared homepage variant at `/.md` and
  continues to support sites that publish it at `/index.md`.
- Updated dependencies [dd2bd05]
- Updated dependencies [0b87ff8]
  - @next-ai-ready/core@0.1.0-alpha.18
  - @next-ai-ready/mcp@0.1.0-alpha.20
  - @next-ai-ready/next@0.1.0-alpha.24
  - @next-ai-ready/actions@0.1.0-alpha.18
  - @next-ai-ready/llms@0.1.0-alpha.20
  - @next-ai-ready/mdx@0.1.0-alpha.18
  - @next-ai-ready/openapi@0.1.0-alpha.18
  - @next-ai-ready/semantic@0.1.0-alpha.18

## 0.1.0-alpha.23

### Patch Changes

- 25d9e38: Keep the MCP stdio CLI process alive after connecting so clients can initialize, discover tools, and call them.
- Updated dependencies [0d6f0e5]
- Updated dependencies [25d9e38]
- Updated dependencies [3f374cb]
- Updated dependencies [faf811d]
- Updated dependencies [7e357b0]
- Updated dependencies [3da8864]
  - @next-ai-ready/core@0.1.0-alpha.17
  - @next-ai-ready/semantic@0.1.0-alpha.17
  - @next-ai-ready/next@0.1.0-alpha.23
  - @next-ai-ready/mcp@0.1.0-alpha.19
  - @next-ai-ready/llms@0.1.0-alpha.19
  - @next-ai-ready/actions@0.1.0-alpha.17
  - @next-ai-ready/mdx@0.1.0-alpha.17
  - @next-ai-ready/openapi@0.1.0-alpha.17

## 0.1.0-alpha.22

### Patch Changes

- 7a9a133: Stop doctor from warning about missing OpenAPI artifacts in valid Knowledge-only
  projects or suggesting optional capability output in Top fixes. Keep the
  existing OpenAPI check ID, score weight, and missing-artifact warning when
  actions are configured or OpenAPI, AI plugin, Tools, Actions, or MCP route stubs are
  installed, including empty actions and action modules that fail to load.

  Recognize JavaScript and TypeScript route file variants and conservatively detect
  existing `.mjs` files for diagnostics, without claiming Next.js supports `.mjs`
  routes. Use the same file detection for MCP token checks so missing production
  credentials remain visible.

- Updated dependencies [980abbf]
- Updated dependencies [7a9a133]
- Updated dependencies [fd5937d]
  - @next-ai-ready/actions@0.1.0-alpha.16
  - @next-ai-ready/core@0.1.0-alpha.16
  - @next-ai-ready/llms@0.1.0-alpha.18
  - @next-ai-ready/mcp@0.1.0-alpha.18
  - @next-ai-ready/mdx@0.1.0-alpha.16
  - @next-ai-ready/openapi@0.1.0-alpha.16
  - @next-ai-ready/semantic@0.1.0-alpha.16
  - @next-ai-ready/next@0.1.0-alpha.22

## 0.1.0-alpha.21

### Patch Changes

- 27b4649: Expose the verified support and fixed-scope diagnostic page through npm funding metadata.
- 66ae9b5: Make `next-ai-ready init` scaffold the Knowledge Plane by default and add
  `--with-capabilities` for Actions, MCP, OpenAPI routes, and observability.
  Enable Agent Markdown negotiation in generated Next.js config and stop doctor
  from penalizing intentionally Knowledge-only projects for missing capability
  configuration or MCP credentials. Capability setup remains explicit about its
  Zod and MCP peer dependencies.
- Updated dependencies [66ae9b5]
  - @next-ai-ready/next@0.1.0-alpha.21

## 0.1.0-alpha.20

### Minor Changes

- 886deef: Add a public, replaceable `PageSearchProvider` and make MCP and HTTP page
  search share the same deterministic graph ranking implementation.

### Patch Changes

- e0f93dd: Add purpose-based AI crawler policies for search, training, user-requested,
  and other agents while preserving the existing all-or-nothing string form.
  Recognize Claude-SearchBot and Claude-User, and make `doctor` treat training
  opt-out as an intentional policy choice instead of a discoverability defect.
- 77dd188: Add bounded Audit v3 judgments with pass, fail, and unknown outcomes, finite
  confidence, traceable evidence, and explicit review decisions. Keep Audit v1
  and v2 output unchanged, and route network or credential-bound uncertainty to
  human review instead of treating it as a certain fact.
- Updated dependencies [914e887]
- Updated dependencies [e0f93dd]
- Updated dependencies [77dd188]
- Updated dependencies [886deef]
  - @next-ai-ready/mcp@0.1.0-alpha.17
  - @next-ai-ready/core@0.1.0-alpha.15
  - @next-ai-ready/next@0.1.0-alpha.20
  - @next-ai-ready/semantic@0.1.0-alpha.15
  - @next-ai-ready/actions@0.1.0-alpha.15
  - @next-ai-ready/llms@0.1.0-alpha.17
  - @next-ai-ready/mdx@0.1.0-alpha.15
  - @next-ai-ready/openapi@0.1.0-alpha.15

## 0.1.0-alpha.19

### Patch Changes

- Updated dependencies
  - @next-ai-ready/mcp@0.1.0-alpha.16
  - @next-ai-ready/next@0.1.0-alpha.19

## 0.1.0-alpha.18

### Patch Changes

- 37ca7b9: Derive the `llms.txt` freshness marker from page `updatedAt` metadata instead
  of the build timestamp, preventing committed AI artifacts from drifting when
  the same content is rebuilt on a later date.
- Updated dependencies [37ca7b9]
  - @next-ai-ready/llms@0.1.0-alpha.16
  - @next-ai-ready/next@0.1.0-alpha.18

## 0.1.0-alpha.17

### Patch Changes

- 45b6c33: Discover Markdown and MDX from root or `src/` App Router and content directories by default, with correct routes for Nextra and Fumadocs projects. Add locale filtering to MCP page search and tested Nextra 4 and Fumadocs integration guides.
- Updated dependencies [45b6c33]
  - @next-ai-ready/core@0.1.0-alpha.14
  - @next-ai-ready/mcp@0.1.0-alpha.15
  - @next-ai-ready/next@0.1.0-alpha.17
  - @next-ai-ready/actions@0.1.0-alpha.14
  - @next-ai-ready/llms@0.1.0-alpha.15
  - @next-ai-ready/mdx@0.1.0-alpha.14
  - @next-ai-ready/openapi@0.1.0-alpha.14
  - @next-ai-ready/semantic@0.1.0-alpha.14

## 0.1.0-alpha.16

### Patch Changes

- b972b61: Add searchable npm metadata, repository links, and a release-time metadata gate for every public package. The alpha release workflow can now explicitly promote verified user-facing packages to the `latest` dist-tag.
- Updated dependencies [b972b61]
  - @next-ai-ready/actions@0.1.0-alpha.13
  - @next-ai-ready/core@0.1.0-alpha.13
  - @next-ai-ready/llms@0.1.0-alpha.14
  - @next-ai-ready/mcp@0.1.0-alpha.14
  - @next-ai-ready/mdx@0.1.0-alpha.13
  - @next-ai-ready/next@0.1.0-alpha.16
  - @next-ai-ready/openapi@0.1.0-alpha.13
  - @next-ai-ready/semantic@0.1.0-alpha.13

## 0.1.0-alpha.15

### Patch Changes

- f75af1b: Add a CommonJS-compatible `next-ai-ready/config` export so `init` works with
  the `next.config.ts` files generated by current Next.js applications.
- Updated dependencies [f75af1b]
  - @next-ai-ready/next@0.1.0-alpha.15

## 0.1.0-alpha.14

### Patch Changes

- Updated dependencies [5a45ab0]
  - @next-ai-ready/semantic@0.1.0-alpha.12
  - @next-ai-ready/core@0.1.0-alpha.12
  - @next-ai-ready/llms@0.1.0-alpha.13
  - @next-ai-ready/mcp@0.1.0-alpha.13
  - @next-ai-ready/mdx@0.1.0-alpha.12
  - @next-ai-ready/next@0.1.0-alpha.14
  - @next-ai-ready/actions@0.1.0-alpha.12
  - @next-ai-ready/openapi@0.1.0-alpha.12

## 0.1.0-alpha.13

### Minor Changes

- dd4eb8d: Add an opt-in Audit v2 report with five independently weighted dimensions and targeted recommendations for every warning or failure. Audit v1 remains the default so its JSON shape, score, and CI exit behavior stay compatible.
- 9ea6e6c: Add opt-in Audit v3 with independent Agent Readability, Semantic/AEO Quality,
  and Agent Capability planes. Readability preflight checks use strict
  required/recommended tier scoring while the official Vercel CLI remains the
  external quality gate. Audit v1 and v2 remain unchanged.
  Vercel-compatible missing-page Markdown is scored separately from the stricter
  noindex and recovery-link quality enhancement.
  Generate dynamic route wrappers that pass Next.js 14, 15, and 16 production
  route validation.
  Freeze the 0.1 public entrypoints, runtime exports, TypeScript declarations,
  and CLI bins behind an explicit compatibility check.
  Report an unconfigured production MCP token as service unavailable and surface
  that deployment error separately from invalid client credentials in Audit v3.

### Patch Changes

- 5db1d14: Add focused Action and JSON-LD runtime entrypoints so applications can import public SDK helpers without pulling build-time scanners into the traced server dependency graph.
- dd4eb8d: Initialize the optional MCP HTTP adapter on the first request instead of at
  module evaluation time, so a default scaffold can build without installing
  `mcp-handler` until the MCP endpoint is actually used.
- dd4eb8d: Keep generated route handlers type-compatible across Next.js 14, 15, and 16
  while accepting both synchronous and Promise-based route params at runtime.
- fe966c1: Load TypeScript action modules consistently in build, doctor, and MCP stdio commands.
- dd4eb8d: Install `jiti` as a runtime dependency so `next-ai-ready init` can immediately
  load the generated `ai-ready.config.ts` in existing TypeScript Next.js apps.
  The external quickstart smoke now exercises this TypeScript configuration path.
- Updated dependencies [dd4eb8d]
- Updated dependencies [9ea6e6c]
- Updated dependencies [5db1d14]
- Updated dependencies [dd4eb8d]
- Updated dependencies [dd4eb8d]
- Updated dependencies [dd4eb8d]
- Updated dependencies [fe966c1]
- Updated dependencies [dd4eb8d]
  - @next-ai-ready/next@0.1.0-alpha.13
  - @next-ai-ready/mcp@0.1.0-alpha.12

## 0.1.0-alpha.12

### Patch Changes

- 8d0f5df: Return a noindex Markdown recovery document for missing agent-readable pages while
  preserving browser HTML 404 semantics. Harden the deployed audit so it verifies
  both paths independently and accepts standards-compatible negotiation metadata.
- Updated dependencies [8d0f5df]
  - @next-ai-ready/llms@0.1.0-alpha.12
  - @next-ai-ready/next@0.1.0-alpha.12

## 0.1.0-alpha.11

### Minor Changes

- 71cd7c4: Add `next-ai-ready audit <url>` to score the deployed HTML, discovery files,
  Markdown negotiation, response metadata, structured data, and real 404 behavior.
  The command supports human-readable and JSON output and exits non-zero for
  required check failures, making it suitable for post-deployment CI gates.

### Patch Changes

- f3d8a99: Adopter UX: llms-full FAQ sections, doctor robots.ts + emit.robots fix, Top fixes actionItems, docs hub and GA/post-GA guides.
- db3a892: Generate AI route handlers under `app/%5Fai-ready` so Next.js registers the `/_ai-ready/*` URL namespace instead of treating the directory as private. Add opt-in Markdown content negotiation, canonical Markdown response headers, and `sitemap.md` generation for agent-readable delivery.
- Updated dependencies [f3d8a99]
- Updated dependencies [71cd7c4]
- Updated dependencies [db3a892]
  - @next-ai-ready/llms@0.1.0-alpha.11
  - @next-ai-ready/next@0.1.0-alpha.11
  - @next-ai-ready/core@0.1.0-alpha.11
  - @next-ai-ready/mdx@0.1.0-alpha.11
  - @next-ai-ready/semantic@0.1.0-alpha.11
  - @next-ai-ready/actions@0.1.0-alpha.11
  - @next-ai-ready/openapi@0.1.0-alpha.11
  - @next-ai-ready/mcp@0.1.0-alpha.11

## 0.1.0-alpha.9

### Patch Changes

- Fix npm publish: use pnpm publish so workspace:\* resolves to semver (alpha.8 was broken on registry).
- Updated dependencies
  - @next-ai-ready/core@0.1.0-alpha.9
  - @next-ai-ready/next@0.1.0-alpha.9
  - @next-ai-ready/actions@0.1.0-alpha.9
  - @next-ai-ready/semantic@0.1.0-alpha.9
  - @next-ai-ready/mdx@0.1.0-alpha.9
  - @next-ai-ready/llms@0.1.0-alpha.9
  - @next-ai-ready/openapi@0.1.0-alpha.9
  - @next-ai-ready/mcp@0.1.0-alpha.9

## 0.1.0-alpha.8

### Patch Changes

- 4aaaf1d: Phase 6 foundation: locale graph, content sources, embeddings, SemanticProvider hook, Edge fetch loader, recipes + tool preview. C-\* refactors complete.
- Updated dependencies [4aaaf1d]
  - @next-ai-ready/core@0.1.0-alpha.8
  - @next-ai-ready/next@0.1.0-alpha.8
  - @next-ai-ready/semantic@0.1.0-alpha.8
  - @next-ai-ready/mdx@0.1.0-alpha.8
  - @next-ai-ready/mcp@0.1.0-alpha.8
  - @next-ai-ready/actions@0.1.0-alpha.8
  - @next-ai-ready/llms@0.1.0-alpha.8
  - @next-ai-ready/openapi@0.1.0-alpha.8
