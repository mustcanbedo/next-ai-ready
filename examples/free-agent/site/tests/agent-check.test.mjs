import assert from "node:assert/strict";
import test from "node:test";
import { createAgentCheck } from "../lib/agent-check.js";

const origin = "https://next-ai-ready-agent.vercel.app";
const page = "https://fixture.example/page?lang=en";
const local = "http://127.0.0.1:41951";

function request(input, {
  url = origin + "/api/agent/check", headers = { origin },
} = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(input),
  });
}

function fixture(responseText = "User-agent: *\nAllow: /\n") {
  const reads = [];
  return {
    reads,
    async readPage(href, signal, { beforeFetch } = {}) {
      const url = new URL(href);
      assert.equal(url.origin, "https://fixture.example");
      await beforeFetch?.(url, 0);
      signal.throwIfAborted();
      reads.push(href);
      const robots = url.pathname === "/robots.txt";
      return {
        status: 200, finalUrl: url.href, truncated: false, redirects: [], robotsHeaders: [],
        headers: { "content-type": robots ? "text/plain" : "text/html" },
        body: new TextEncoder().encode(robots ? responseText :
          '<html><head><title>Public page</title></head><body><h1>Evidence</h1><a href="/llms.txt">Read</a></body></html>'),
      };
    },
  };
}

test("reads a public filtered page and returns only bounded evidence", async () => {
  const { readPage, reads } = fixture();
  const res = await createAgentCheck({ readPage })(request({ url: page }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(reads, ["https://fixture.example/robots.txt", page]);
  const value = await res.json();
  assert.equal(value.submittedUrl, "https://fixture.example");
  assert.equal(value.signals.visibleText, "observed");
  assert.deepEqual(value.signals.declarations, ["llms"]);
  assert.doesNotMatch(JSON.stringify(value), /lang=en|Public page|\/llms\.txt/);
});

test("declines foreign origins, excessive payloads and credential-bearing URLs before fetching", async () => {
  const { readPage, reads } = fixture();
  const check = createAgentCheck({ readPage });
  assert.equal((await check(request({ url: page }, { headers: { origin: "https://third-party.example" } }))).status, 403);
  assert.equal((await check(request({ url: page }, { headers: { origin, "sec-fetch-site": "cross-site" } }))).status, 403);
  assert.equal((await check(request({ url: page, task: "unrequested private context" }))).status, 400);
  assert.equal((await check(request({ url: "x".repeat(4096) }))).status, 400);
  const invalid = await check(request({ url: "https://fixture.example/?access_token=fixture-token" }));
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).code, "invalid_credentials");
  assert.deepEqual(reads, []);
});

test("honors robots disallow without reading the public page and accepts genuine Next loopback", async () => {
  const { readPage, reads } = fixture("User-agent: *\nDisallow: /\n");
  const res = await createAgentCheck({ readPage })(request({ url: page }, {
    url: "http://localhost:41951/api/agent/check", headers: { origin: local, host: "127.0.0.1:41951" },
  }));
  assert.equal(res.status, 200);
  assert.deepEqual(reads, ["https://fixture.example/robots.txt"]);
  const value = await res.json();
  assert.equal(value.signals.httpStatus, null);
  assert.equal(value.signals.robots, "disallowed");
});

test("bounds concurrent and per-minute reads without client identifiers", async (t) => {
  t.mock.method(Date, "now", () => 1800000000000);
  const { readPage } = fixture();
  let unblock;
  const pending = new Promise(resolve => { unblock = resolve; });
  const check = createAgentCheck({ readPage: async (...args) => {
    await pending;
    return readPage(...args);
  } });
  const started = Array.from({ length: 4 }, () => check(request({ url: page })));
  assert.equal((await check(request({ url: page }))).status, 429);
  unblock();
  assert.deepEqual((await Promise.all(started)).map(response => response.status), [200, 200, 200, 200]);
  for (let i = 0; i < 36; i++) assert.equal((await check(request({ url: page }))).status, 200);
  assert.equal((await check(request({ url: page }))).status, 429);
});
