---
"@next-ai-ready/next": patch
"next-ai-ready": patch
---

Fix repeated MCP requests in Next.js routes, preserve the cause of HTTP adapter loading errors, and check existing action sources and route imports before the CLI writes missing capability files.

**Breaking change for legacy SSE clients.** Switch to Streamable HTTP with your existing authentication. Replace the separate `/api/mcp/sse` and `/api/mcp/message` URLs with `/api/mcp/mcp` on the same origin, or `<basePath>/mcp` for a custom prefix. Discard the old session, reconnect, list tools, and call a known read-only tool to verify the result. Local stdio and REST remain available.

Keep a workspace's existing direct CLI build when it resolves to the installed next-ai-ready entry point. The doctor command now explains what its script check can verify and asks you to check for an existing build step before adding one.
