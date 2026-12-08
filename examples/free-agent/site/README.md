# Next AI Ready Agent Check

This standalone Next.js app checks what can be read from one public webpage. It serves English and Simplified Chinese. The task description stays in the browser. The app does not register users or store inputs. Markdown and JSON Repair Briefs are created in the browser.

## Build and run

Use Node.js 22 or later and npm.

```sh
npm ci
npm test
SITE_URL=https://next-ai-ready-agent.vercel.app npm run build
npm start
```

The Vercel project is `next-ai-ready-agent`. The root `vercel.json` selects the Next.js preset and runs the same locked install and build. The app uses the project's production URL for its canonicals when Vercel supplies it. It requires no application secrets or database.

## Routes

- English and Chinese entry points are `/agent` and `/zh/agent`. The locale home paths redirect there.
- `/agent/benchmark` and `/zh/agent/benchmark` show the published study and link to its three JSON receipts.
- The SDK serves Markdown through `Accept: text/markdown` and explicit `.md` paths. It also serves `.ai.json` and `/llms.txt`.
- The checker accepts a same-origin `POST /api/agent/check` with JSON `{"url":"https://example.com/" }`. It respects robots rules, rejects private and credential-bearing targets, and restricts request size, redirects, and fetch time. Each worker accepts four concurrent checks and at most 40 new checks per minute. The worker budget counters are in memory and contain no client identifiers.
