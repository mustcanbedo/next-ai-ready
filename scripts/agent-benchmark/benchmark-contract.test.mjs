import assert from "node:assert/strict";
import test from "node:test";
import { localEnvironment, observe, orderRuns, verify } from "./benchmark-contract.mjs";

test("balances and interleaves matched task pairs", () => {
  const run = orderRuns(["catalog.search.v1", "docs.auth.v1"], 2);
  assert.deepEqual(run.map(({ mode }) => mode), ["gui", "mcp", "mcp", "gui", "mcp", "gui", "gui", "mcp"]);
  assert.equal(new Set(run.map(({ mode, taskId, pair }) => mode + "/" + taskId + "/" + pair)).size, 8);
});

test("correct catalog guesses without model-driven fixture evidence do not pass", () => {
  const answer = { products: [{ id: "mug", priceUsd: 18 }, { id: "stickers", priceUsd: 9 }] };
  const evidence = observe("catalog.search.v1", { q: "merch" }, {
    results: answer.products.map(({ id, priceUsd: price }) => ({ id, price })),
  });
  assert.equal(verify("catalog.search.v1", answer, [], 1).passed, false);
  assert.equal(verify("catalog.search.v1", answer, [{ status: "ok", evidence }], 0).passed, false);
  assert.equal(verify("catalog.search.v1", answer, [{ status: "ok", evidence }], 1).passed, true);
});

test("docs verify authorizer values, canonical path and independently observed source text", () => {
  const route = "/en/docs/guides/mcp-integration";
  const answer = { pagePath: route, variable: "NEXT_AI_READY_MCP_TOKEN", header: "authorization", scheme: "bearer" };
  const evidence = observe("docs.auth.v1", null, {
    route, text: "Set NEXT_AI_READY_MCP_TOKEN and send Authorization: Bearer <token>.",
  });
  assert.equal(verify("docs.auth.v1", answer, [{ status: "ok", evidence }], 1).passed, true);
  for (const invalid of [
    { ...answer, variable: "next_ai_ready_mcp_token" },
    { ...answer, pagePath: "/wrong" },
    { ...answer, pagePath: "/docs/guides/mcp-integration" },
    { ...answer, pagePath: "/zh/docs/guides/mcp-integration" },
  ]) {
    assert.equal(verify("docs.auth.v1", invalid, [{ status: "ok", evidence }], 1).passed, false);
  }
  const withoutRoute = observe("docs.auth.v1", { route }, {
    text: "Set NEXT_AI_READY_MCP_TOKEN and send Authorization: Bearer <token>.",
  });
  assert.equal(verify("docs.auth.v1", answer, [{ status: "ok", evidence: withoutRoute }], 1).passed, false);
  assert.equal(verify("docs.auth.v1", answer, [{ status: "ok", evidence: { ...evidence, page: null } }], 1).passed, false);
});

test("recorded model answers and observations exclude unknown text and credential values", () => {
  const input = "private credential text";
  const trace = [observe("catalog.search.v1", { q: input }, { products: [{ id: input, price: 1 }], password: input }),
    observe("docs.auth.v1", { route: "/en/other?auth=" + input }, { text: input })];
  const outcomes = [verify("catalog.search.v1", { products: [{ id: input, priceUsd: input }] }, [], 0),
    verify("docs.auth.v1", { variable: input, header: input, scheme: input, pagePath: input }, [], 0)];
  assert.doesNotMatch(JSON.stringify({ trace, outcomes }), /private credential text/);
});

test("credentials cannot reach the child environment through inheritance", () => {
  const ambient = {
    PATH: "/usr/bin", HOME: "/users/owner", CODEX_HOME: "/codex-login",
    OPENAI_API_KEY: "key", CODEX_API_KEY: "key", OPENAI_BASE_URL: "https://example.com", NEXT_AI_READY_MCP_TOKEN: "token",
  };
  assert.deepEqual(localEnvironment(ambient), { HOME: "/users/owner", PATH: "/usr/bin" });
  assert.deepEqual(localEnvironment(ambient, ["CODEX_HOME"]), {
    HOME: "/users/owner", PATH: "/usr/bin", CODEX_HOME: "/codex-login",
  });
});
