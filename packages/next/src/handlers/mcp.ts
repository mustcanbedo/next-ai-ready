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
 * Thin adapter per ADR-008: the wire protocol, session handling and SSE all
 * live in `mcp-handler` — we only map our registry onto the server. The route
 * stub at `app/api/mcp/[transport]/route.ts` does:
 *
 *   import "@/actions";
 *   import { createAiReadyMcpHandler } from "@next-ai-ready/next/handlers/mcp";
 *   const handler = await createAiReadyMcpHandler();
 *   export { handler as GET, handler as POST };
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

  const innerHandler = createMcpHandler(
    (server) => {
      registerAiReady(server as unknown as McpServerLike, { graph, searchProvider: opts.searchProvider });
    },
    undefined,
    { basePath },
  );

  // Wrap with auth gate (R-01).
  const authFn = opts.auth === false ? undefined : (opts.auth ?? mcpAuthGate);

  if (!authFn) return innerHandler;

  return async (req: Request): Promise<Response> => {
    const deny = await authFn(req);
    if (deny) return deny;
    return innerHandler(req);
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
      "[next-ai-ready] The MCP HTTP handler could not load the optional `mcp-handler` package. " +
        "Check the installation: `npm i mcp-handler @modelcontextprotocol/sdk`.",
      { cause },
    );
  }
}
