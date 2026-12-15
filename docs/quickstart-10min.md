# Get started in 10 minutes

Build a local Next.js app and check that readers can find a real Markdown page
while the homepage still serves HTML. Allow extra time for downloads and the
production build. This path needs no account, API key, Actions or MCP.

Already have a project? Read [Existing apps](#existing-apps) first. Stuck at any
step? Jump to [Optional feedback](#optional-feedback).

## 1. Create a fresh app

Use Node.js 20 or later, npm and a new folder outside other projects. Run the
following commands in a POSIX shell. Accept npm's prompt to install the initializer.

```bash
npm create next-ai-ready@0.1.0-alpha.14 my-app
cd my-app
npm install --save-exact next-ai-ready@0.1.0-alpha.26
npm ls --depth=0 next-ai-ready next react react-dom zod
npx next-ai-ready init
```

The initializer and SDK have separate versions. The template requests the SDK's
moving `alpha` tag. The install above pins the SDK and installs the other project
dependencies, including Next.js 15, React 19 and Zod 4. Keep the generated lockfile.
Skip the initializer's suggested dev server for this production check.

## 2. Check the generated files

The scaffold supplies `app/layout.tsx`, `app/page.tsx` and `content/index.mdx`.
Keep that starter page. In this TypeScript app, `init` adds `ai-ready.config.ts`,
route handlers and `next.config.mjs` with `withAiReady({ agentReadable: true })`.

For this local test, keep the generated site URL `https://example.com` and the
content glob `content/**/*.{md,mdx}`. Before deployment, edit the existing config
to set your site's name, description and actual production origin without a
trailing slash. Replace the starter text and rebuild. Do not create a second config.

## 3. Check the build script

Inspect `package.json`. Check this entry in `scripts` without replacing the object.

```json
{"build": "next-ai-ready build && next build"}
```

Keep `dev`, `start`, `typecheck` and any other scripts. Do not add a separate
`prebuild` or run the SDK build again. For an existing app, read the notes below
before running `init`.

## 4. Add content and build once

Create a new file in the demo app. The quoted delimiter keeps the backticks literal.

```bash
mkdir -p content/docs
cat > content/docs/intro.mdx <<'MDX'
---
title: Introduction
summary: Install dependencies for the example project.
---

# Introduction

Run `npm install` from the application root to install dependencies.
MDX
npm run build
npx next-ai-ready doctor --score
npm run start -- --hostname 127.0.0.1 --port 3000
```

Wait for one SDK build to finish before Next.js builds. Check for
`.next-ai-ready/graph.json`, `public/llms.txt` and **doctor exit code 0 and 0 errors**. Stop on
a failure and see step 6. Leave the production server running for step 5.

## 5. Check the responses

In a second terminal, run these requests against your local server.

```bash
curl -i http://127.0.0.1:3000/llms.txt
curl -i http://127.0.0.1:3000/llms-full.txt
curl -i http://127.0.0.1:3000/docs/intro.md
curl -i -H 'Accept: text/html' http://127.0.0.1:3000/
```

All four should return HTTP 200. Inspect the bodies too.

- The index includes `https://example.com/docs/intro` with the default config.
  The full text includes the installation instructions.
- The page returns `text/markdown`, the title **Introduction** and the sentence
  about running `npm install` from the application root. A 200 response containing
  `document_status: "not_found"` is a recovery document. Check the filename,
  content glob and build output, then stop, rebuild and restart the server.
- The homepage returns `text/html` with **My AI-ready app**. A direct HTML
  request to `/docs/intro` can return 404 because adding MDX creates no UI route.
  Use the local `.md` address above to test the content.

Stop the server with Ctrl+C when done.

## 6. Interpret doctor

On SDK `0.1.0-alpha.26`, doctor may print `Found ai-ready.config.mjs` even
though this scaffold has only `ai-ready.config.ts`. Edit the file actually present.
Do not create another config to match the message.

Fix errors before continuing. Review warnings even if the score is high.
A score alone cannot verify HTTP responses.

The fix for a false missing-OpenAPI warning in Knowledge-only projects was
released in alpha.22. If you use alpha.21, upgrade. OpenAPI is optional.
Do not enable capabilities just to silence this warning.

| Finding | What to check |
|---|---|
| Build wiring or graph missing | Check step 3 and run the project build once from the app root. |
| Missing robots file | Check the generated `public/robots.txt` or use `app/robots.ts` with `emit.robots: false`. |
| Missing author, date or JSON-LD | Add accurate `author` and `updatedAt` metadata and relevant structured data. |

### Optional feedback

If you have an original discussion, you can share success or failure there first.
For questions, use [GitHub Q&A](https://github.com/mustcanbedo/next-ai-ready/discussions/categories/q-a).
No existing thread and no questions? If you ran the steps yourself, doctor exited 0 with
no errors and all four responses matched step 5, you can share the result
in [General](https://github.com/mustcanbedo/next-ai-ready/discussions/categories/general).
Posting is optional, public and requires sign-in. Your result is not posted automatically.
No support application is needed.
Share only the SDK, Next.js and package manager versions, step, expected result
and actual result. Omit URLs, paths, raw input, command logs, reports, keys and
personal or customer information. Keep anything private on your machine.

## 7. Optional capabilities

The default app does not expose OpenAPI, tools or MCP handlers. A 404 for
`/openapi.json`, `/tools.json` or `/api/mcp/mcp` is expected in this demo.

For a separate capability test, stop the server, install the peers with
`npm install @modelcontextprotocol/sdk@1.32.2 mcp-handler@1.0.6` and run
`npx next-ai-ready init --with-capabilities`. Keep Zod 4. Review the generated
actions and check that the config references `./actions/index.ts` before rebuilding.
Store a fresh private `NEXT_AI_READY_MCP_TOKEN` in the server environment.
Restart and point a Streamable HTTP client at `http://127.0.0.1:3000/api/mcp/mcp`
with bearer authentication. Verify initialization, the initialized notification
(202), then `tools/list` and a read-only `ping` call. See the [MCP guide](../packages/next/README.md).

## Existing apps

**Have `src/app` but no root `app`? Stop here.** Do not run `init` until you verify that your SDK version preserves your routes. In tests, `next-ai-ready@0.1.0-alpha.26` created a root `app` that can hide existing routes. Disabling static robots output cannot prevent this.

**Manage your own robots.txt?** Before installing or wiring the SDK, back up `public/robots.txt` and any robots route. The default build can overwrite `public/robots.txt` or mask a route. If both exist, keep one source after backing up both.

For self-managed rules, once `ai-ready.config.*` exists, set `emit.robots` to `false` before the first `next-ai-ready dev`, `next-ai-ready build` or project build that runs the SDK. If `emit` is absent, add `emit: { robots: false }`. This does not remove existing files. After building, check the live `/robots.txt` response for your original rules and Sitemap directives.

Use an App Router project (Next.js 14.2+), Node.js route handlers and a server
runtime. Static export and the Pages Router are unsupported. Review changes in
a clean copy first. Preserve your existing commands and config. If generation
already runs in a hook or CI, check who calls it before changing anything.
The released SDK can add an inline command even when a separate hook exists.
Keep just one generation before the framework build, including when hooks are disabled.

You can keep TSX pages and maintain parallel MDX sources as in the
[docs site](../examples/docs-site/README.md). See [architecture](./architecture.md)
and [custom sources](./phase6-design.md) for alternatives.
