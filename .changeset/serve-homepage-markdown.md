---
"@next-ai-ready/next": patch
"next-ai-ready": patch
---

Serve the homepage Markdown through content negotiation and the explicit `/.md`
route. Keep independent `/index` pages and their Markdown paths intact, honor
unambiguous HTML and Markdown preferences at the homepage, and prevent shared caching
of a homepage HTML response when Next.js drops the configured `Vary` values.
Rerun `next-ai-ready init` to add the homepage handler to an existing required
catch-all scaffold under the project-root `app/` directory.
The deployment audit now checks the declared homepage variant at `/.md` and
continues to support sites that publish it at `/index.md`.
