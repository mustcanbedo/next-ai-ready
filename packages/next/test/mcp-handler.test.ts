import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { clearRegistry, defineAction, defineActions } from "@next-ai-ready/actions";
import { POST as actionPost } from "../src/handlers/action.js";
import { createAiReadyMcpHandler } from "../src/handlers/mcp.js";

vi.mock("server-only", () => ({}));

function mcpRequest(pathname: string, method: string, params: object, headers: HeadersInit = {}) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set("accept", "application/json, text/event-stream");
  requestHeaders.set("content-type", "application/json");
  return new Request(`http://localhost${pathname}`, {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

const initializeRequest = (pathname: string, headers?: HeadersInit) =>
  mcpRequest(pathname, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "next-ai-ready-test", version: "1.0.0" },
  }, headers);

afterEach(() => {
  clearRegistry();
  vi.unstubAllEnvs();
});

describe("createAiReadyMcpHandler", () => {
  it.each([
    {
      scenario: "fails to load",
      load: () => {
        throw new Error("fixture transport is unavailable");
      },
    },
    { scenario: "has no factory", load: () => ({ createMcpHandler: undefined }) },
  ])("reports peer checks and preserves the cause when the HTTP transport $scenario", async ({ load }) => {
    vi.doMock("mcp-handler", load);
    try {
      const failure = await createAiReadyMcpHandler().catch((error: unknown) => error);
      expect(failure).toMatchObject({ cause: expect.any(Error) });
      for (const detail of ["cause", "createMcpHandler", "peer dependencies", "package manager",
        "lockfile", "Tested example", "mcp-handler@1.0.6", "@modelcontextprotocol/sdk@1.32.2"]) {
        expect(failure.message).toContain(detail);
      }
      expect(failure.message).not.toMatch(/npm i |--force|--legacy-peer-deps/);
    } finally {
      vi.doUnmock("mcp-handler");
    }
  });

  it("mounts the generated transport route at /api/mcp by default", async () => {
    const handler = await createAiReadyMcpHandler({ auth: false, resources: false });
    const response = await handler(initializeRequest("/api/mcp/mcp"));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('"protocolVersion":"2025-03-26"');
  });

  it("honors a custom transport base path", async () => {
    const handler = await createAiReadyMcpHandler({
      auth: false,
      resources: false,
      basePath: "/custom/mcp",
    });
    const response = await handler(initializeRequest("/custom/mcp/mcp"));

    expect(response.status).toBe(200);
  });

  it("keeps a session-bound fixture action inaccessible through built-in MCP", async () => {
    const name = "read_session_fixture";
    const marker = "synthetic-session-only-value";
    const session = { cookie: "fixture_session=verified" };
    const bearer = { authorization: "Bearer fixture-transport-only" };
    const handler = vi.fn(() => ({ value: marker }));

    defineActions([defineAction({
      name,
      description: "Read a synthetic record for the fixture session.",
      public: true,
      auth: (request) => request.headers.get("cookie") === session.cookie,
      input: z.object({}),
      handler,
    })]);

    const callAction = (headers: HeadersInit) =>
      actionPost(new Request(`http://localhost/api/actions/${name}`, { method: "POST", headers }), {
        params: Promise.resolve({ name }),
      });
    const allowed = await callAction(session);
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ ok: true, data: { value: marker } });
    expect(handler).toHaveBeenCalledOnce();
    handler.mockClear();

    const denied = await callAction(bearer);
    expect(denied.status).toBe(401);
    expect(await denied.json()).toEqual({ ok: false, code: "unauthorized", message: "Unauthorized." });

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_AI_READY_MCP_TOKEN", "fixture-transport-only");
    const mcp = await createAiReadyMcpHandler({ resources: false });
    const path = "/api/mcp/mcp";
    const headers = { ...bearer, ...session };
    const initialized = await mcp(initializeRequest(path, headers));
    expect(initialized.status).toBe(200);
    expect(await initialized.text()).toContain('"protocolVersion":"2025-03-26"');

    const response = await mcp(mcpRequest(path, "tools/call", { name, arguments: {} }, headers));
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain(marker);
    const event = body.split("\n").find((line) => line.startsWith("data: "));
    const { result } = JSON.parse(event ? event.slice("data: ".length) : body);
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text)).toMatchObject({ error: "unauthorized" });
    expect(handler).not.toHaveBeenCalled();
  });
});
