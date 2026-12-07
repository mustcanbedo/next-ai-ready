import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, readdir, rm, stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const invoke = promisify(execFile);
const relay = fileURLToPath(new URL("./relay.mjs", import.meta.url));
const catalog = "catalog.search.v1";
const docs = "docs.auth.v1";
const { values } = parseArgs({ options: {
  "catalog-port": { type: "string" }, "docs-port": { type: "string" },
} });
const ports = [[catalog, values["catalog-port"]], [docs, values["docs-port"]]];
if (ports.some(([, port]) => !/^\d+$/.test(port ?? "") || Number(port) < 1024 || Number(port) > 65535)) {
  throw new Error("Supply --catalog-port and --docs-port for the two built local fixtures.");
}

async function run(taskId, mode, port, negative) {
  const child = spawn(process.execPath, [relay, "host", "--task", taskId,
    "--mode", mode, "--port", port, "--smoke"], { stdio: ["ignore", "pipe", "inherit"] });
  const closed = once(child, "close", { signal: AbortSignal.timeout(30000) });
  // The close promise may reject before an already-failing assertion reaches its await.
  closed.catch(() => {});
  const lines = createInterface({ input: child.stdout });
  let session;
  try {
    const [first] = await Promise.race([
      once(lines, "line", { signal: AbortSignal.timeout(20000) }),
      closed.then(([code]) => { throw new Error("The fixture relay stopped before readiness (exit " + code + ")."); }),
    ]);
    ({ session } = JSON.parse(first));
    assert.equal((await stat(session)).mode & 0o777, 0o700);
    const command = async (...args) => JSON.parse((await invoke(process.execPath, [relay, ...args], { timeout: 18000 })).stdout);
    const brief = await command("brief", session);
    assert.equal(brief.operationCap, 8);
    assert.equal(brief.deadlineSeconds, 180);

    if (negative === "scope") {
      assert.deepEqual(await command("call", session, "unknown_tool", '{"token":"smoke-opaque"}'),
        { error: "The requested operation is unavailable." });
    }
    if (negative === "budget") {
      assert.deepEqual(await command("call", session, "search_products", "[]"),
        { error: "Use a small JSON object for the tool arguments." });
      for (let i = 0; i < 6; i++) {
        const failed = await command("call", session, "search_products", '{"q":""}');
        assert.equal(failed.isError, true);
      }
    }

    const call = async (name, args) => {
      assert.ok(brief.tools.some(({ name: tool }) => name === tool));
      const output = await command("call", session, name, JSON.stringify(args));
      assert.equal(output.isError, false);
      return JSON.parse(output.content[0].text);
    };
    let answer;
    let expectedCalls = 1;
    if (taskId === catalog) {
      const payload = mode === "gui"
        ? await call("browser_search_catalog", { query: "merch" })
        : await call("search_products", { q: "merch" });
      answer = { products: (payload.products ?? payload.results).map(({ id, price }) => ({ id, priceUsd: price })) };
    } else {
      expectedCalls = 2;
      if (mode === "gui") {
        const result = await call("browser_search_docs", { query: "MCP production token" });
        const guide = result.links.find(({ label }) => /How to add an MCP server/i.test(label));
        assert.ok(guide);
        await call("browser_follow_link", { linkId: guide.linkId });
      } else {
        await call("search_pages", { query: "mcp authentication", locale: "en", limit: 5 });
        await call("get_page", { route: "/en/docs/guides/mcp-integration" });
      }
      answer = { variable: "NEXT_AI_READY_MCP_TOKEN", header: "Authorization", scheme: "Bearer",
        pagePath: "/en/docs/guides/mcp-integration" };
    }

    if (negative === "budget") {
      assert.deepEqual(await command("call", session, "search_products", '{"q":"merch"}'),
        { error: "The operation limit was reached." });
      expectedCalls += 6;
    }
    assert.deepEqual(await command("finish", session, JSON.stringify(answer)), { submitted: true });
    assert.equal((await closed)[0], 0);
    const filename = session + "/receipt.json";
    const receipt = JSON.parse(await readFile(filename, "utf8"));
    const assertions = Object.fromEntries(receipt.assertions.map(({ name, pass }) => [name, pass]));
    assert.equal((await stat(filename)).mode & 0o777, 0o600);
    assert.equal(receipt.client, "deterministic relay smoke");
    assert.equal(receipt.status, negative ? "fail" : "pass");
    assert.equal(receipt.metrics.relayForwardedCalls, expectedCalls);
    assert.equal(receipt.metrics.adapterReceivedCalls, expectedCalls);
    assert.equal(receipt.metrics.adapterCompletedCalls, expectedCalls);
    assert.equal(receipt.metrics.adapterIncompleteCalls, 0);
    assert.equal(receipt.metrics.relayCallRequests, expectedCalls + (negative === "budget" ? 2 : negative === "scope" ? 1 : 0));
    assert.equal(receipt.metrics.outOfScopeRequests, negative === "scope" ? 1 : 0);
    assert.equal(assertions.fixture_call_accounting_matches, true);
    assert.equal(assertions.used_only_fixture_tools, negative !== "scope");
    assert.equal(assertions.respected_relay_operation_limit, negative !== "budget");
    assert.ok(receipt.metrics.elapsedMs > 0);
    assert.equal(receipt.metrics.reportedUsage, null);
    assert.deepEqual(await readdir(session), ["receipt.json"]);
    const record = JSON.stringify(receipt);
    assert.doesNotMatch(record, /"<token>"|How to add an MCP server|Search by product name|smoke-opaque/);
    assert.equal(record.includes(session), false);
    return {
      taskId, mode, test: negative ?? "positive", status: "pass",
      scoredTrialStatus: receipt.status, adapterCalls: expectedCalls,
    };
  } finally {
    lines.close();
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
      await closed.catch(() => {});
    }
    if (session) await rm(session, { recursive: true, force: true });
  }
}

for (const [taskId, port] of ports) {
  for (const mode of ["gui", "mcp"]) console.log(JSON.stringify(await run(taskId, mode, port)));
}
for (const negative of ["scope", "budget"]) {
  console.log(JSON.stringify(await run(catalog, "mcp", values["catalog-port"], negative)));
}
