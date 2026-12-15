import "server-only";
import { registerAiReady, type McpServerLike } from "@next-ai-ready/mcp";
import type { PageSearchProvider } from "@next-ai-ready/semantic/search";
import { loadGraph } from "../runtime/graph-loader.js";
import { mcpAuthGate } from "./mcp-auth.js";

export interface AiReadyMcpOptions {
  /**
   * Expose graph pages as MCP resources in addition to action tools.
   * Default: `true`. Set `false` for an actions-only server.
   */
  resources?: boolean;
  /**
   * Base path containing the generated `[transport]` route. Defaults to
   * `/api/mcp`, matching `app/api/mcp/[transport]/route.ts`.
   */
  basePath?: string;
  /** Replace the default graph-backed page ranking without changing MCP tools. */
  searchProvider?: PageSearchProvider;
  /**
   * Custom auth gate. Called before the MCP handler; return a `Response` to
   * reject (e.g. 401), or `undefined`/`null` to proceed. This controls access
   * to the endpoint. Action hooks receive a synthetic request without caller identity.
   *
   * When omitted, the default gate checks `NEXT_AI_READY_MCP_TOKEN` in
   * production (`NODE_ENV === "production"`). In development, all requests
   * are allowed through.
   *
   * Set to `false` to disable auth entirely (not recommended in production).
   */
  auth?: ((req: Request) => Response | undefined | null | Promise<Response | undefined | null>) | false;
}

/**
 * Create a Next.js route handler that speaks MCP over Streamable HTTP, with
 * every public action registered as a tool and (optionally) every page as a
 * resource.
 *
 * Use Streamable HTTP at `<basePath>/mcp`. The legacy SSE transport is
 * retired. Streamable HTTP responses may still use `text/event-stream`.
 * The returned handler can be reused across requests.
 * For example, in `app/api/mcp/[transport]/route.ts`:
 *
 *   import "@/actions";
 *   import { createAiReadyMcpHandler } from "@next-ai-ready/next/handlers/mcp";
 *   const handler = await createAiReadyMcpHandler();
 *   export { handler as GET, handler as POST, handler as DELETE };
 *
 * **Authentication (R-01):** In production (`NODE_ENV === "production"`), the
 * handler requires a `NEXT_AI_READY_MCP_TOKEN` env var and validates incoming
 * requests via `Authorization: Bearer <token>`. In development, all requests
 * are allowed. Override with the `auth` option.
 *
 * `mcp-handler` is a peer dependency (not bundled). We import it dynamically
 * so this module loads even in environments that don't have it installed,
 * failing only with a clear, actionable message when actually invoked.
 */
export async function createAiReadyMcpHandler(opts: AiReadyMcpOptions = {}): Promise<any> {
  const { createMcpHandler } = await importMcpHandler();
  const graph = opts.resources === false ? undefined : await loadGraph().catch(() => undefined);
  const basePath = opts.basePath ?? "/api/mcp";

  const root = basePath.replace(/\/$/, "");
  const httpPath = root + "/mcp";
  const createHandler = () =>
    createMcpHandler(
      (server) => {
        registerAiReady(server as unknown as McpServerLike, { graph, searchProvider: opts.searchProvider });
      },
      undefined,
      { basePath, disableSse: true },
    );

  // Each mcp-handler 1.0.6 adapter owns a single-use stateless HTTP transport.
  const shared = createHandler();
  let usedHttp = false;
  const authFn = opts.auth === false ? undefined : (opts.auth ?? mcpAuthGate);

  return async (req: Request): Promise<Response> => {
    if (authFn) {
      const deny = await authFn(req);
      if (deny) return deny;
    }
    const { pathname } = new URL(req.url);
    if (pathname !== httpPath) {
      // Stop legacy requests before the adapter can attempt Redis setup.
      const path = pathname.replace(/\/$/, "");
      if (path === root + "/sse" || path === root + "/message") {
        return Response.json(
          {
            ok: false,
            code: "legacy_sse_removed",
            message: `Use Streamable HTTP at ${httpPath}.`,
            endpoint: httpPath,
          },
          { status: 410, headers: { "cache-control": "no-store" } },
        );
      }
      return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
    }
    if (req.method === "POST") {
      if (usedHttp) return createHandler()(req);
      // Claim before dispatch, even if this request fails or overlaps another.
      usedHttp = true;
    }
    return shared(req);
  };
}

async function importMcpHandler() {
  try {
    // Next's server bundlers need the literal specifier to resolve the peer.
    const transport = await import("mcp-handler");
    if (typeof transport?.createMcpHandler !== "function") {
      throw new TypeError("mcp-handler does not export createMcpHandler.");
    }
    return transport;
  } catch (cause) {
    throw new Error(
      "[next-ai-ready] Could not load createMcpHandler from `mcp-handler`. " +
        "Inspect the cause and check installed versions and peer dependencies before making changes. " +
        "Use your project's package manager and keep its lockfile. " +
        "Tested example: `mcp-handler@1.0.6` with `@modelcontextprotocol/sdk@1.32.2`.",
      { cause },
    );
  }
}
