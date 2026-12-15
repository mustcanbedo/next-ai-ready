import { afterEach, expect, it, vi } from "vitest";
import { createAiReadyMcpHandler } from "../src/handlers/mcp.js";

const dispatch = vi.hoisted(() => vi.fn());
vi.mock("mcp-handler", () => ({ createMcpHandler: () => dispatch }));

afterEach(() => {
  vi.unstubAllEnvs();
  dispatch.mockReset();
});

const request = (path: string, method = "GET") =>
  new Request("https://client.invalid" + path + "?sessionId=private-query", {
    method,
    headers: { authorization: "Bearer private-token", host: "untrusted.invalid" },
  });

it.each([undefined, "/team", "/team/", "/", ""])("retires only the two legacy routes under %s", async (basePath) => {
  const handler = await createAiReadyMcpHandler({ resources: false, auth: false, basePath });
  const root = (basePath ?? "/api/mcp").replace(/\/$/, "");
  const endpoint = root + "/mcp";
  for (const method of ["GET", "POST", "DELETE"]) {
    for (const path of ["/sse", "/sse/", "/message", "/message/"]) {
      const response = await handler(request(root + path, method));
      expect(response.status).toBe(410);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(await response.json()).toEqual({
        ok: false,
        code: "legacy_sse_removed",
        message: "Use Streamable HTTP at " + endpoint + ".",
        endpoint,
      });
    }
    for (const path of ["/messages", "/%73se", "/sse/live", "/mcp/", "/other/mcp", "/SSE"]) {
      const response = await handler(request(root + path, method));
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("");
    }
  }
  expect(dispatch).not.toHaveBeenCalled();
});

it("runs production and custom auth before disclosing routes", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_AI_READY_MCP_TOKEN", "");
  const handler = await createAiReadyMcpHandler({ resources: false });
  const reject = new Response(null, { status: 403 });
  const auth = vi.fn(async () => reject);
  const custom = await createAiReadyMcpHandler({ resources: false, auth });
  for (const path of ["/sse", "/message", "/mcp", "/other"]) {
    const req = request("/api/mcp" + path);
    vi.stubEnv("NEXT_AI_READY_MCP_TOKEN", "");
    expect((await handler(req)).status).toBe(503);
    vi.stubEnv("NEXT_AI_READY_MCP_TOKEN", "expected-token");
    expect((await handler(req)).status).toBe(401);
    expect(await custom(req)).toBe(reject);
    expect(auth).toHaveBeenLastCalledWith(req);
  }
  expect(dispatch).not.toHaveBeenCalled();
});

it("passes modern event streams through untouched", async () => {
  const handler = await createAiReadyMcpHandler({ auth: false, resources: false });
  for (const method of ["GET", "POST", "DELETE"]) {
    const req = request("/api/mcp/mcp", method);
    const stream = new Response("data: {}\n\n", { headers: { "content-type": "text/event-stream" } });
    dispatch.mockResolvedValueOnce(stream);
    expect(await handler(req)).toBe(stream);
    expect(dispatch).toHaveBeenLastCalledWith(req);
  }
});
