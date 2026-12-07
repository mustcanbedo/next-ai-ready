import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { orderRuns, verify } from "./benchmark-contract.mjs";

const script = fileURLToPath(new URL("./aggregate-benchmark.mjs", import.meta.url));
const tasks = ["catalog.search.v1", "docs.auth.v1"];
const authorizer = {
  variable: "NEXT_AI_READY_MCP_TOKEN", header: "Authorization", scheme: "Bearer",
  pagePath: "/en/docs/guides/mcp-integration",
};
const products = [{ id: "mug", priceUsd: 18 }, { id: "stickers", priceUsd: 9 }];
const limitations = [
  "ChatGPT login reports usage when present and provides no incremental dollar amount.",
  "Adapter calls differ by interface. Preflight performs no model operations.",
  "Timing starts before CLI spawn and ends after the CLI exits. Fixture startup and deterministic preflight are excluded.",
  "This fixed local pilot does not measure tenant isolation, hosting, or external adoption.",
];

function syntheticReceipt(trial, index) {
  const { taskId, pair, mode } = trial;
  const catalog = taskId === tasks[0];
  const gui = mode === "gui";
  const operation = gui ? (catalog ? "browser_search_catalog" : "browser_follow_link") : (catalog ? "search_products" : "get_page");
  const catalogTime = gui ? 200_000 : 140_000;
  const elapsedMs = catalog ? (pair === 1 ? 300_003 : pair === 2 ? catalogTime + 10_000 : pair < 7 ? catalogTime / 2 : catalogTime) :
    (gui ? 299_992 : pair < 6 ? 209_994 : 209_995);
  const timeout = catalog && pair === 1;
  const failure = catalog && pair === 2;
  const evidence = [{ type: "action", operation, index: 1, elapsedMs: 1, status: "ok", completedOffsetMs: 5,
    evidence: catalog ? { taskQuery: true, products } :
      { page: authorizer.pagePath, auth: { variable: true, headerAndScheme: true } } }];
  const outcome = verify(taskId, failure ? null : catalog ? { products } : authorizer, evidence, 1);
  const inputs = pair === 2 ? { input_tokens: 0, output_tokens: 2 } :
    pair === 3 ? { output_tokens: 10 } : { input_tokens: 6, output_tokens: 10 };
  return {
    schemaVersion: "1.0", runId: randomUUID(), ...trial, position: index + 1,
    startedAt: "2000-01-01T00:00:00.000Z", environment: "local-fixture",
    status: timeout ? "timeout" : failure ? "fail" : "pass", reason: timeout ? "wall_clock_cap" : failure ? "incomplete" : null,
    exitCode: timeout ? null : 0,
    model: { configured: "gpt-6.2-sol", effective: null, version: null, reasoningEffort: "xhigh" },
    versions: {
      sourceCommit: "6a37e2900588e3d7036119cd6d0fc53a718698b5", node: "v22.22.1", client: "codex-cli 0.174.0-alpha.17",
      fixture: { next: "16.2.6", sha256: Object.fromEntries(["ai-ready.config.mjs", ".next/BUILD_ID",
        ...(catalog ? ["lib/catalog.mjs", "actions/index.mjs", "app/page.jsx"] :
          [".next-ai-ready/graph.json", "content/en/docs/guides/mcp-integration.mdx"])].map((name) => [name, "0".repeat(64)])) },
      adapter: { type: "adapter", mode, transport: "stdio", mcpSdk: "1.29.0",
        browserVersion: gui ? "158.0.8127.108" : null, playwrightVersion: gui ? "1.65.2" : null },
    },
    metrics: { wallClockCapMs: 300_000, adapterCallCap: 8, elapsedMs, modelFixtureToolCalls: 1, otherModelToolCalls: 0,
      reportedUsage: timeout ? null : inputs, costUsd: null },
    approval: { sandbox: "read-only", reviewer: "auto_review", enabledApprovalCategory: "mcp_elicitations" },
    timing: {
      turnStartedMs: 1, turnCompletedMs: timeout ? null : 10, adapterReadyMs: 0,
      modelFixtureCalls: [{ operation, startMs: 4, terminalMs: 5, status: "completed", reason: null }],
      adapterDispatches: [{ type: "dispatch", operation, index: 1, receivedOffsetMs: 4 }], diagnostics: [],
    },
    callAccounting: { cliFixtureCalls: 1, cliFixtureTerminalCalls: 1, adapterReceivedCalls: 1, adapterTerminalCalls: 1,
      adapterIncompleteCalls: 0, cliMinusAdapterReceived: 0, adapterTraceMayBeTruncated: false },
    assertions: [...outcome.assertions, ...["used_only_fixture_tools", "has_complete_adapter_evidence",
      "respected_operation_limit"].map((name) => ({ name, pass: true }))],
    result: outcome.result, evidence,
  };
}

async function makeBatch(context) {
  const root = await mkdtemp(join(tmpdir(), "synthetic-benchmark-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const input = join(root, "receipts");
  const out = join(root, "report.json");
  await mkdir(input);
  const scheduled = orderRuns(tasks, 10);
  const runs = scheduled.map(syntheticReceipt);
  const groups = {};
  for (const taskId of tasks) for (const mode of ["gui", "mcp"]) {
    const group = runs.filter((run) => run.taskId === taskId && run.mode === mode);
    const pass = group.filter((run) => run.status === "pass").length;
    const wallMs = group.map((run) => run.metrics.elapsedMs).sort((a, b) => a - b);
    groups[taskId + "/" + mode] = {
      scheduled: 10, attempted: 10, pass, fail: pass === 8 ? 1 : 0, timeout: pass === 8 ? 1 : 0, blocked: 0,
      successRate: pass / 10, medianWallMs: (wallMs[4] + wallMs[5]) / 2, wallMs, costUsd: null,
    };
  }
  const summary = { scheduled, groups, attempted: 40, limitations };
  const path = (run) => join(input, run.runId + ".json");
  const write = (run) => writeFile(path(run), JSON.stringify(run));
  await Promise.all(runs.map(write));
  await writeFile(join(input, "summary.json"), JSON.stringify(summary));
  const aggregate = () => spawnSync(process.execPath, [script, "--in", input, "--out", out], { encoding: "utf8" });
  return { aggregate, out, summary, runs, path, write, input };
}

test("reports the complete denominator, keeps failures in elapsed statistics, and applies the unrounded inclusive threshold", async (context) => {
  const { aggregate, out, summary, runs } = await makeBatch(context);
  const result = aggregate();
  assert.equal(result.status, 0, result.stderr);
  const bytes = await readFile(out, "utf8");
  const report = JSON.parse(bytes);
  assert.deepEqual(report.rawReceipts, runs);
  assert.deepEqual(report.runnerSummary, summary);
  assert.deepEqual(report.groups["catalog.search.v1/gui"], {
    scheduled: 10, attempted: 10, pass: 8, fail: 1, timeout: 1, blocked: 0,
    medianElapsedMs: 200_000, rangeElapsedMs: [100_000, 300_003], medianSuccessfulElapsedMs: 150_000,
    medianFixtureOperations: 1, runsWithReportedUsage: 9, medianReportedInputTokens: 6, medianReportedOutputTokens: 10,
    modelCostUsd: null,
  });
  assert.deepEqual(report.taskOutcomes["catalog.search.v1"], {
    mcpSuccessRateAtLeastGui: true, medianWallTimeReductionFraction: 0.3,
    wallTimeThresholdMet: true, costThresholdMet: null,
  });
  assert.deepEqual(report.taskOutcomes["docs.auth.v1"], {
    mcpSuccessRateAtLeastGui: true, medianWallTimeReductionFraction: 0.3,
    wallTimeThresholdMet: false, costThresholdMet: null,
  });

  const collision = aggregate();
  assert.equal(collision.status, 1, collision.stderr);
  assert.match(collision.stderr, /output already exists/);
  assert.equal(await readFile(out, "utf8"), bytes);
});

test("a faster tool arm misses the time threshold if its success rate drops", async (context) => {
  const { aggregate, out, summary, runs, write, input } = await makeBatch(context);
  const run = runs.find((entry) => entry.taskId === tasks[0] && entry.mode === "mcp" && entry.pair === 3);
  await write({ ...run, status: "fail", reason: "incomplete" });
  Object.assign(summary.groups["catalog.search.v1/mcp"], { pass: 7, fail: 2, successRate: 0.7 });
  await writeFile(join(input, "summary.json"), JSON.stringify(summary));
  const result = aggregate();
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(await readFile(out, "utf8"));
  assert.deepEqual(report.taskOutcomes["catalog.search.v1"], {
    mcpSuccessRateAtLeastGui: false, medianWallTimeReductionFraction: 0.3,
    wallTimeThresholdMet: false, costThresholdMet: null,
  });
});

test("keeps a consistent alternative runtime and safely reported failure metadata", async (context) => {
  const { aggregate, out, runs, write } = await makeBatch(context);
  for (const run of runs) {
    run.versions.node = "v20.20.1";
    run.versions.client = "codex-cli 0.175.1";
    run.versions.adapter.mcpSdk = "1.31.0";
    if (run.mode === "gui") {
      run.versions.adapter.browserVersion = "158.0.8127.109";
      run.versions.adapter.playwrightVersion = "1.66.0";
    }
  }
  const timeout = runs.find((run) => run.status === "timeout");
  timeout.versions.adapter = null;
  timeout.timing.adapterReadyMs = null;
  timeout.timing.modelFixtureCalls = [{
    operation: timeout.timing.modelFixtureCalls[0].operation, startMs: 4, terminalMs: null, status: "incomplete",
  }];
  timeout.timing.adapterDispatches = [];
  timeout.evidence = [];
  timeout.callAccounting.cliFixtureTerminalCalls = 0;
  timeout.callAccounting.adapterReceivedCalls = 0;
  timeout.callAccounting.adapterTerminalCalls = 0;
  timeout.callAccounting.cliMinusAdapterReceived = 1;
  timeout.result = null;
  const failure = runs.find((run) => run.status === "fail");
  failure.model.effective = "gpt-6.2-sol-2026-12-07";
  await Promise.all(runs.map(write));

  const result = aggregate();
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(await readFile(out, "utf8"));
  assert.deepEqual(report.rawReceipts, runs);
});

test("rejects incomplete or mixed batches, unsafe version text and inconsistent summaries before writing", async (context) => {
  const { aggregate, out, summary, runs, path, write, input } = await makeBatch(context);
  const run = runs[0];
  async function reject(pattern) {
    const result = aggregate();
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
    await assert.rejects(readFile(out), { code: "ENOENT" });
  }

  await unlink(path(run));
  await reject(/all 40 trial receipts/);
  const { versions } = run;
  for (const [label, changed] of [
    ["Node.js", { node: "v20.20.1" }],
    ["Codex CLI", { client: "codex-cli 0.175.1" }],
    ["MCP SDK", { adapter: { ...versions.adapter, mcpSdk: "1.31.0" } }],
    ["Chrome", { adapter: { ...versions.adapter, browserVersion: "158.0.8127.109" } }],
    ["Playwright", { adapter: { ...versions.adapter, playwrightVersion: "1.66.0" } }],
  ]) {
    await write({ ...run, versions: { ...versions, ...changed } });
    await reject(new RegExp("Receipts disagree on the " + label + " version"));
  }
  await write({ ...run, versions: { ...versions, sourceCommit: "0".repeat(40) } });
  await reject(/frozen protocol/);
  const secret = "/Users/example/secret";
  await write({ ...run, versions: { ...versions, client: "codex-cli 0.175.1 " + secret } });
  await reject(/frozen protocol/);
  assert.doesNotMatch(aggregate().stderr, /example|secret/);
  await write({ ...run, timing: { ...run.timing, diagnostics: [{ category: "provider_timeout", source: "event",
    offsetMs: 1, rawMessage: secret }] } });
  await reject(/undeclared field/);
  assert.doesNotMatch(aggregate().stderr, /example|secret/);
  await write(run);
  await writeFile(join(input, "summary.json"), JSON.stringify({ ...summary, attempted: 39 }));
  await reject(/runner summary disagrees/);
});
