# @next-ai-ready/core

## 0.1.0-alpha.19

### Patch Changes

- Publish the accepted alpha SDK through GitHub Actions Trusted Publishing with npm provenance.

## 0.1.0-alpha.18

### Patch Changes

- dd2bd05: Actions can declare a read-only hint and opt into validated structured object results for modern MCP clients. Successful structured calls include both the object and its JSON text.

## 0.1.0-alpha.17

### Minor Changes

- 0d6f0e5: Support a site default locale for unprefixed pages. Preserve explicit route and content-source locales so language-filtered retrieval includes the intended pages and their citation nodes.

## 0.1.0-alpha.16

### Patch Changes

- 980abbf: Publish the canonical nextaiready.com homepage metadata already present in the
  workspace manifests. The existing published versions of these seven packages
  still point to the previous Vercel origin. This is a metadata correction, not a
  runtime API change or a claim that all package dist-tags have been promoted.

## 0.1.0-alpha.15

### Minor Changes

- e0f93dd: Add purpose-based AI crawler policies for search, training, user-requested,
  and other agents while preserving the existing all-or-nothing string form.
  Recognize Claude-SearchBot and Claude-User, and make `doctor` treat training
  opt-out as an intentional policy choice instead of a discoverability defect.

## 0.1.0-alpha.14

### Patch Changes

- 45b6c33: Discover Markdown and MDX from root or `src/` App Router and content directories by default, with correct routes for Nextra and Fumadocs projects. Add locale filtering to MCP page search and tested Nextra 4 and Fumadocs integration guides.

## 0.1.0-alpha.13

### Patch Changes

- b972b61: Add searchable npm metadata, repository links, and a release-time metadata gate for every public package. The alpha release workflow can now explicitly promote verified user-facing packages to the `latest` dist-tag.

## 0.1.0-alpha.12

### Patch Changes

- 5a45ab0: Publish the focused Core runtime subpaths and the `@next-ai-ready/semantic/jsonld` export already used by the Next.js runtime entrypoints.

## 0.1.0-alpha.11

### Patch Changes

- f3d8a99: Adopter UX: llms-full FAQ sections, doctor robots.ts + emit.robots fix, Top fixes actionItems, docs hub and GA/post-GA guides.
- db3a892: Generate AI route handlers under `app/%5Fai-ready` so Next.js registers the `/_ai-ready/*` URL namespace instead of treating the directory as private. Add opt-in Markdown content negotiation, canonical Markdown response headers, and `sitemap.md` generation for agent-readable delivery.

## 0.1.0-alpha.9

### Patch Changes

- Fix npm publish: use pnpm publish so workspace:\* resolves to semver (alpha.8 was broken on registry).

## 0.1.0-alpha.8

### Patch Changes

- 4aaaf1d: Phase 6 foundation: locale graph, content sources, embeddings, SemanticProvider hook, Edge fetch loader, recipes + tool preview. C-\* refactors complete.
