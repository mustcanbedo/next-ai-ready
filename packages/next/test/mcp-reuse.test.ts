import { beforeEach, expect, it, vi } from "vitest";
import { createAiReadyMcpHandler } from "../src/handlers/mcp.js";

const { make, register, load } = vi.hoisted(() => ({
  make: vi.fn(),
  register: vi.fn(),
  load: vi.fn(),
}));
vi.mock("mcp-handler", () => ({ createMcpHandler: make }));
vi.mock("@next-ai-ready/mcp", () => ({ registerAiReady: register }));
vi.mock("../src/runtime/graph-loader.js", () => ({ loadGraph: load }));

const request = (path: string, method = "POST") =>
  new Request("http://localhost" + path, { method });

beforeEach(() => {
  vi.resetAllMocks();
  make.mockImplementation((init) => {
    const id = make.mock.calls.length;
    return async () => {
      init({ id });
      return new Response(String(id));
    };
  });
});

it.each([
  [undefined, "/api/mcp/mcp"],
  ["/team/", "/team/mcp"],
  ["/", "/mcp"],
  ["", "/mcp"],
])("isolates concurrent POSTs at base path %s while sharing the GET and DELETE handler", async (basePath, path) => {
  const handler = await createAiReadyMcpHandler({ basePath, auth: false, resources: false });
  const send = async (p: string, method?: string) => (await handler(request(p, method))).text();
  expect(await send(path, "GET")).toBe("1");
  expect(await Promise.all([send(path), send(path + "?v=1"), send(path)])).toEqual(["1", "2", "3"]);
  expect(await send(path, "DELETE")).toBe("1");
  expect(await send(path, "GET")).toBe("1");
  expect(await send(path)).toBe("4");
  expect(make).toHaveBeenCalledTimes(4);
  for (const args of make.mock.calls) {
    expect(args).toEqual([expect.any(Function), undefined, { basePath: basePath ?? "/api/mcp", disableSse: true }]);
  }
  expect(load).not.toHaveBeenCalled();
});

it("authenticates before dispatch and registers the same graph and search provider on each server", async () => {
  const graph = { pages: [] };
  load.mockResolvedValue(graph);
  const searchProvider = { search: vi.fn() };
  const deny = new Response(null, { status: 403 });
  const auth = vi.fn().mockResolvedValueOnce(deny).mockResolvedValueOnce(null).mockResolvedValueOnce(deny);
  const handler = await createAiReadyMcpHandler({ auth, searchProvider });
  const req = request("/api/mcp/mcp");
  expect(await handler(req)).toBe(deny);
  expect(register).not.toHaveBeenCalled();
  expect(await (await handler(req)).text()).toBe("1");
  expect(await handler(req)).toBe(deny);
  expect(make).toHaveBeenCalledTimes(1);
  expect(await (await handler(req)).text()).toBe("2");
  expect(auth.mock.calls).toEqual([[req], [req], [req], [req]]);
  expect(load).toHaveBeenCalledOnce();
  expect(register.mock.calls).toEqual([1, 2].map(id => [{ id }, { graph, searchProvider }]));
});

it("never reuses a failed transport and can retry a failed factory", async () => {
  make.mockReturnValueOnce(async () => { throw new Error("transport failed"); });
  const handler = await createAiReadyMcpHandler({ auth: false, resources: false });
  const send = () => handler(request("/api/mcp/mcp"));
  await expect(send()).rejects.toThrow("transport failed");
  make.mockImplementationOnce(() => { throw new Error("factory failed"); });
  await expect(send()).rejects.toThrow("factory failed");
  expect(await (await send()).text()).toBe("3");
});
