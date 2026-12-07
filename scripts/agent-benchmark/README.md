# Compare two read-only tasks through a browser and MCP

The tasks ask for public merchandise IDs and prices, and for the documented authentication settings of the English documentation MCP server. Each pair uses the same model, reasoning effort, prompt, answer schema, data, caller permissions and deadline. The browser arm uses Playwright to operate visible form and search controls in Chrome. The MCP arm uses the official SDK to call the fixture's existing read-only tools over stdio.

## Reproduce from the repository root

Use the repository's pinned pnpm, Node.js 20.20.1 or later, a local Chrome installation and the Codex CLI. The real model runs require a ChatGPT login. Set `CHROME_BIN` only if Chrome is outside its usual location. Build the fixtures from the same checkout. The source CLI includes the stdio startup fix.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm --filter next-ai-ready... build
corepack pnpm --filter @next-ai-ready/example-ecommerce build
corepack pnpm --filter docs-site build
node --test scripts/agent-benchmark/benchmark-contract.test.mjs
corepack pnpm benchmark:agent --plan
corepack pnpm benchmark:agent --preflight
```

Preflight opens real local browser controls and checks the native tool responses deterministically. It makes zero model calls. The runner starts both examples on temporary loopback ports. To test already running builds from this checkout, supply `--catalog-port` and `--docs-port`.

## Run a measured pair for each task

```sh
corepack pnpm benchmark:agent --run --out ./benchmark-receipts --pairs 1 --effort xhigh --timeout-seconds 120
```

Use a new output directory for each invocation. The example requests four model runs through the current ChatGPT account. The runner checks the login type and supplies a credential allowlist to the child process. Each turn starts in an empty ephemeral project with one fixture adapter, up to eight operations, a fresh GUI context or stdio connection, and a 120-second default deadline. The two modes alternate first position by task and pair. The invocation routes approval requests for the read-only fixture MCP tools to Codex automatic review. The read-only sandbox and the granular policy exclude sandbox, rules, permissions and Skill approvals. A review can invoke an additional model. A blocked prerequisite stops the schedule. The summary keeps the attempted and scheduled counts and writes a failing exit status for any incomplete or failed evaluation.

Success requires both the correct answer and a successful tool trace showing its source. The receipt contains the allowed result fields, failure code, fixture and client versions, action count, elapsed time, and token counts when the CLI reports them. Unreported model revisions and dollar costs remain unknown. The receipt separately records when the CLI starts and finishes each tool call and when the adapter receives and completes it. Provider retries and approval failures use fixed diagnostic categories, with no raw error or transcript saved. The elapsed time includes Codex startup, model and tools. Starting the two websites and deterministic preflight are outside the timer. Browser calls operate groups of visible controls. A search call, for example, fills the search field and submits it. Report their counts as model-requested operations. Repeated runs may benefit from warm fixture and provider caches.

The initial pilot checks the measurement chain. For a larger sample use `--pairs 10`, record all failures and timeouts, and compare success rate alongside median time and the full distribution. These public read-only fixtures measure neither tenant isolation nor external adoption.

## Aggregate the formal report

The formal batch used frozen source commit `6a37e2900588e3d7036119cd6d0fc53a718698b5`. It ran both tasks with `gpt-6.2-sol`, `xhigh`, ten interleaved pairs per task, a 300-second deadline, and the eight-operation limit. The benchmark command on that checkout was:

```sh
corepack pnpm benchmark:agent --run --out ./benchmark-receipts --pairs 10 --effort xhigh --timeout-seconds 300
```

From the current checkout, point the local aggregator at the runner output directory. Set `--out` to a new file.

```sh
node scripts/agent-benchmark/aggregate-benchmark.mjs --in ./benchmark-receipts --out ./benchmark-formal.json
```

The aggregator requires all 40 receipts and `summary.json`. It checks the frozen protocol and fixture digests, verifies the summary against the raw receipts, and rejects fields outside the redacted runner format. Node.js, Codex CLI and MCP SDK versions must agree across the batch where recorded, as must Chrome and Playwright versions across browser trials. The raw receipts retain the versions and model identifiers reported by each run, including missing metadata from failed starts.

The report includes both all-attempt and successful-only medians. Available token counts are summarized, incremental cost remains unknown, and the 30% time threshold uses unrounded medians and requires MCP to match or exceed the browser success rate. Existing output stays intact.

Run `node --test scripts/agent-benchmark/aggregate-benchmark.test.mjs` to check the aggregator with synthetic fixtures and no model calls.

## Choice of browser runner

The existing AI Web Tester supports general test planning and review with additional model calls, recording and saved login sessions. This comparison needs a single fixed model per arm and fresh anonymous state per run. It reuses the two existing Next.js fixtures and their SDK and uses the pinned Playwright Core dependency directly. It incorporates no source from AI Web Tester. [AI Web Tester implementation overview](https://github.com/mustcanbedo/ai-web-tester/blob/main/README.md)

## Optional Codex collaboration relay

Use one fresh Codex participant per task and arm. Start the host against the matching built loopback fixture and give the participant only its session path and the three relay commands. Use the same participant model and effort, and alternate arm order.

```sh
node scripts/agent-benchmark/relay.mjs host --task catalog.search.v1 --mode gui --port 41763
node scripts/agent-benchmark/relay.mjs brief "$session"
node scripts/agent-benchmark/relay.mjs call "$session" TOOL 'JSON-ARGUMENTS'
node scripts/agent-benchmark/relay.mjs finish "$session" 'JSON-ANSWER'
```

Use `--mode mcp` for the tool arm and `--task docs.auth.v1 --port 41881` for the English documentation fixture. The host defaults to this checkout. Its receipt records time from delivery of the brief through submission, excluding participant and fixture startup. Every call request counts toward the eight-operation limit, including failed requests. A passing receipt requires a verified answer, matching adapter receipt and completion counts, and no out-of-scope tool requests. Compare these runs separately from the Codex CLI trials. Provider usage and cost remain unknown.

Run `node scripts/agent-benchmark/relay-smoke.mjs --catalog-port 41763 --docs-port 41881` for deterministic checks of both arms and the separate scope and budget failures. It makes no model calls.
