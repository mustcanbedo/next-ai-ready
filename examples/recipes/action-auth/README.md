# Action auth recipe (GA readiness)

A direct HTTP action marked `public: true` is discoverable and callable anonymously unless the application protects it. Use `defineAction({ auth })` to authorize the original request before the handler runs.

## API key (simple)

```ts
// actions/search.ts
import { defineAction } from "@next-ai-ready/actions";
import { z } from "zod";

export default defineAction({
  name: "search_docs",
  description: "Search documentation.",
  whenToUse: "When the user asks about product docs.",
  public: true,
  input: z.object({ q: z.string() }),
  auth: async (req) => {
    const key = req.headers.get("x-api-key");
    return key === process.env.ACTION_API_KEY;
  },
  async handler({ q }) {
    return { hits: [] };
  },
});
```

Clients send `x-api-key: <secret>`. Set `ACTION_API_KEY` in production.

## Session (Clerk / NextAuth)

```ts
import { auth } from "@clerk/nextjs/server";

auth: async () => {
  const { userId } = await auth();
  return !!userId;
},
```

Run session lookup inside `auth` so unauthenticated callers get **401** with `code: "unauthorized"`.

## Next.js middleware (rate limit + IP)

See [upstash-ratelimit](../upstash-ratelimit/README.md) for `/api/actions/*` middleware.

## MCP vs HTTP

| Surface | Default production guard |
|---------|-------------------------|
| `/api/mcp` | `NEXT_AI_READY_MCP_TOKEN` (Bearer) |
| `/api/actions/<name>` | Per-action `auth` or your middleware |

The shared MCP bearer grants endpoint access and provides no per-user identity. Built-in HTTP and stdio MCP give the action a synthetic request without the original headers or cookies. Expose public or shared read-only data that every admitted caller may see.

Keep user- or tenant-specific operations outside the generated surfaces by leaving `public` unset or setting it to `false`. Retain the app's existing authenticated server routes or services for those operations and derive tenant access from the verified session.

## Related

- [Actions guide](../../docs-site/content/en/docs/guides/actions.mdx) (docs-site)
- [quickstart-10min](../../../docs/quickstart-10min.md)
