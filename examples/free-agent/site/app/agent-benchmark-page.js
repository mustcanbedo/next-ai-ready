import { benchmarkData, benchmarkModes, benchmarkTasks } from "../lib/agent-benchmark.js";
import { agentBenchmarkPath, agentPath, benchmarkReceiptPath } from "../lib/agent-routes.js";
import { alternatesFor, localizedPath } from "../lib/locale.js";
import AgentLink from "./agent-link.js";

const buildFixtures = [
  "corepack pnpm install --frozen-lockfile",
  "corepack pnpm --filter next-ai-ready... build",
  "corepack pnpm --filter @next-ai-ready/example-ecommerce build",
  "corepack pnpm --filter docs-site build",
].join("\n");
const runCommands = {
  initial: [
    "corepack pnpm benchmark:agent --run --out ./benchmark-receipts --pairs 1 --effort xhigh --timeout-seconds 120",
  ],
  diagnostic: [
    "corepack pnpm benchmark:agent --run --out ./diagnostic-catalog --task catalog.search.v1 --pairs 1 --effort xhigh --timeout-seconds 300 --catalog-port 41763",
    "corepack pnpm benchmark:agent --run --out ./diagnostic-docs --task docs.auth.v1 --first-mode mcp --pairs 1 --effort xhigh --timeout-seconds 300 --docs-port 41881",
  ],
};

const copyByLocale = {
  en: {
    title: "GUI and MCP benchmark",
    description: "Compare two ways for a coding agent to complete the same read-only tasks on local fixtures.",
    back: "Back to Agent Readiness",
    cohortNav: "Benchmark cohorts",
    cohorts: {
      tenPairs: {
        title: "Formal ten-pair benchmark",
        context: "Each task has 10 GUI and 10 MCP runs. Both arms use the same native Codex CLI timing from launch to exit, including provider and approval time.",
        reproduce: "This command schedules ten GUI/MCP pairs for each task, with interleaved trial order and fresh sessions.",
      },
      initial: {
        title: "Initial pilot",
        context: "The initial protocol used a 120-second limit per run.",
        reproduce: "This command schedules one GUI run and one MCP run per task, for four model runs.",
      },
      diagnostic: {
        title: "Native Codex CLI diagnostic",
        context: "This follow-up raised the limit to 300 seconds and enabled Codex automatic review for read-only fixture tool requests. Automatic review can invoke an additional model. Keep these timings separate from the initial pilot.",
        reproduce: "These commands used production builds already running on loopback at ports 41763 and 41881. Omit the port options to let the runner start the built fixtures.",
      },
    },
    formalPending: "The complete 40-run receipt is pending verification.",
    taskPending: "Results pending for this task.",
    missing: "Pending",
    unknown: "Unknown",
    model: "Requested model",
    effort: "Reasoning effort",
    effortNames: { low: "Low", medium: "Medium", high: "High", xhigh: "Extra high" },
    date: "Pilot date",
    revision: "Fixture revision",
    cli: "Recorded CLI",
    limits: "Per-run limits",
    limitValues: (seconds, calls) => seconds + " · " + calls + " fixture calls",
    capped: (attempts, limit) => "All " + attempts + " trials reached the " + limit +
      " limit. The timings reflect the cutoff, leaving relative performance undetermined.",
    cappedTime: (time) => time + " (timed out)",
    download: (count) => "Download " + count + " sanitized run receipts (JSON)",
    reproduce: "Reproduce the benchmark",
    checkout: "Use a next-ai-ready checkout at this exact revision.",
    environment: "From its root, use Node.js 20.20.1 or later, Corepack, local Chrome, and the Codex CLI signed in with ChatGPT. Install dependencies and build both fixtures.",
    output: "Use a new output directory for each invocation.",
    transport: "Time to provider fallback is measured from CLI launch to the recorded switch from WebSocket to HTTPS. The duration of the handshake itself remains unknown.",
    formalMethod: "The per-task wall-time threshold requires MCP to match or exceed GUI's pass rate and reduce the all-attempt median wall time by at least 30%. The decision uses unrounded medians. Model cost and the cost threshold are unknown.",
    thresholdMet: "30% wall-time threshold met.",
    thresholdMissed: "30% wall-time threshold not met.",
    reduction: (percent) => "MCP median reduction relative to GUI " + percent + ".",
    successMaintained: "MCP matched or exceeded GUI's pass rate.",
    successLower: "MCP's pass rate was below GUI's.",
    tasks: {
      "catalog.search.v1": { title: "Find products by tag", description: "Return the matching Demo Shop product IDs and USD prices." },
      "docs.auth.v1": { title: "Find the MCP authentication instructions", description: "Identify the server variable, request header and scheme, and supporting English documentation page." },
    },
    metrics: {
      metric: "Measure",
      scheduled: "Scheduled",
      passed: "Passed / attempted",
      fail: "Failed",
      timeout: "Timed out",
      blocked: "Blocked",
      unstarted: "Scheduled, not started",
      median: "Median wall time",
      range: "Wall time range",
      medianCalls: "Median fixture tool calls",
      fallback: "Time to provider fallback",
      cost: "Model cost",
    },
    method: "Method",
    methodology: [
      "Within each cohort, both arms use the same requested model and reasoning effort, task prompt, answer format, and run limits. Each trial starts a fresh coding-agent session with its assigned fixture interface.",
      "The GUI arm uses Playwright to read rendered content and operate visible controls. One browser tool call can fill a field, submit a form, and read its results. The MCP arm discovers and calls read-only tools over stdio.",
      "A pass requires the correct answer and observed evidence from the fixture. The denominator includes every attempted trial, including failures, timeouts, and blocked trials. Scheduled trials that never start are counted separately.",
      "Wall time runs from launching the coding-agent CLI to its exit. The median includes all attempts with recorded time. Fixture startup and scripted preflight happen before timing. Incremental model cost is unknown.",
      "This pilot covers the two local fixtures. Its sample size and environment limit comparisons beyond them.",
    ],
  },
  zh: {
    title: "GUI 与 MCP 任务对比",
    description: "让编程助手在本地测试站点完成相同的只读任务，对照两种交互方式的结果。",
    back: "返回 Agent 可用性检测",
    cohortNav: "试跑批次",
    cohorts: {
      tenPairs: {
        title: "正式十对对照实验",
        context: "每项任务的 GUI 和 MCP 组各运行 10 次。两组使用同一个原生 Codex CLI，从启动计时到退出，包含服务商处理和审批时间。",
        reproduce: "该命令为每项任务安排 10 对 GUI/MCP 运行，交错安排试验顺序，并为每次运行开启新会话。",
      },
      initial: {
        title: "首轮试跑",
        context: "首轮试跑的单次时限为 120 秒。",
        reproduce: "这条命令为每项任务安排一次 GUI 和一次 MCP 运行，共四次模型运行。",
      },
      diagnostic: {
        title: "原生 Codex CLI 诊断试跑",
        context: "这轮试跑将时限提高到 300 秒，并启用 Codex 对只读测试工具请求的自动审核。自动审核可能调用额外的模型。请单独解读这轮耗时。",
        reproduce: "这两条命令使用已在 41763 和 41881 端口运行的本地生产构建。省略端口参数时，运行器会自行启动已构建的测试站点。",
      },
    },
    formalPending: "完整的 40 次运行回执待核验。",
    taskPending: "这项任务的结果待核验。",
    missing: "待核验",
    unknown: "未知",
    model: "指定模型",
    effort: "推理强度",
    effortNames: { low: "低", medium: "中", high: "高", xhigh: "极高" },
    date: "试跑日期",
    revision: "测试源码版本",
    cli: "实测 CLI 版本",
    limits: "单次运行上限",
    limitValues: (seconds, calls) => seconds + " · " + calls + " 次测试工具调用",
    capped: (attempts, limit) => "全部 " + attempts + " 次试跑都达到 " + limit + " 的时限。耗时反映的是截止时间，两组的相对表现仍待验证。",
    cappedTime: (time) => time + "（超时）",
    download: (count) => "下载 " + count + " 次试跑的脱敏回执（JSON）",
    reproduce: "复现对照实验",
    checkout: "使用下方指定版本的 next-ai-ready 源码。",
    environment: "在仓库根目录操作。准备 Node.js 20.20.1 或更新版本、Corepack、本地 Chrome，以及已通过 ChatGPT 登录的 Codex CLI，然后安装依赖并构建两个测试站点。",
    output: "每次运行请使用新的输出目录。",
    transport: "服务端连接回退耗时从 CLI 启动计到日志记录的 WebSocket 切换至 HTTPS 事件。连接握手本身的耗时仍未知。",
    formalMethod: "每项任务分别判定。MCP 通过率须达到或超过 GUI，且所有已尝试运行的实际耗时中位数须至少降低 30%。判定使用未舍入的中位数。模型费用及费用门槛是否达成均未知。",
    thresholdMet: "达到 30% 耗时门槛。",
    thresholdMissed: "未达到 30% 耗时门槛。",
    reduction: (percent) => "MCP 相对 GUI 的耗时中位数降幅为 " + percent + "。",
    successMaintained: "MCP 通过率达到或超过 GUI。",
    successLower: "MCP 通过率低于 GUI。",
    tasks: {
      "catalog.search.v1": { title: "按标签查找商品", description: "返回 Demo Shop 中符合条件的商品 ID 和美元价格。" },
      "docs.auth.v1": { title: "查找 MCP 认证配置", description: "从英文文档找到服务端变量、请求头及认证方案，并给出相关文档路径。" },
    },
    metrics: {
      metric: "指标",
      scheduled: "计划运行",
      passed: "通过 / 已尝试",
      fail: "失败",
      timeout: "超时",
      blocked: "受阻",
      unstarted: "计划中尚未启动",
      median: "实际耗时中位数",
      range: "实际耗时范围",
      medianCalls: "测试工具调用次数中位数",
      fallback: "服务端连接回退耗时",
      cost: "模型费用",
    },
    method: "对照方法",
    methodology: [
      "同一批次内，两组使用相同的指定模型、推理强度、任务提示、答案格式和运行上限。每次运行都开启新的编程助手会话，只连接对应的测试接口。",
      "GUI 组用 Playwright 读取渲染内容并操作可见控件。一次浏览器工具调用可以填写字段、提交表单并读取结果。MCP 组通过 stdio 发现和调用只读工具。",
      "答案正确且有来自测试站点的证据才算通过。分母包括所有已尝试的运行，涵盖失败、超时和受阻。已计划但从未启动的运行单独计数。",
      "实际耗时从启动编程助手 CLI 到进程退出。中位数覆盖已有耗时记录的所有尝试。测试站点启动和脚本预检在计时前完成。增量模型费用未知。",
      "本次试跑覆盖这两个本地测试站点。样本量和环境限制了结果的适用范围。",
    ],
  },
};

export function agentBenchmarkMetadata(locale) {
  const { title, description } = copyByLocale[locale];
  return { title, description, alternates: alternatesFor(agentBenchmarkPath, locale) };
}

function ResultsTable({ groups, titleId, copy, seconds, numbers, formal }) {
  const hasFallback = Object.values(groups).some((group) => group?.transportFallbackMs != null);
  const rows = [
    ["scheduled", (group) => group.scheduled],
    ["passed", (group) => group.pass + " / " + group.attempted],
    ["fail", (group) => group.fail],
    ["timeout", (group) => group.timeout],
    ["blocked", (group) => group.blocked],
    ["unstarted", (group) => group.scheduled - group.attempted],
    ["median", (group) => {
      if (group.medianWallMs === null) return copy.unknown;
      const elapsed = seconds(group.medianWallMs);
      return group.timeout === group.attempted ? copy.cappedTime(elapsed) : elapsed;
    }],
    ...(formal ? [
      ["range", (group) => group.rangeWallMs.map(seconds).join(" – ")],
      ["medianCalls", (group) => numbers.format(group.medianFixtureOperations)],
    ] : []),
    ...(hasFallback ? [["fallback", (group) => group.transportFallbackMs === null ? copy.unknown : seconds(group.transportFallbackMs)]] : []),
    ["cost", () => copy.unknown],
  ];
  return (
    <div className="benchmark-scroll">
      <table className="benchmark-table" aria-labelledby={titleId}>
        <thead>
          <tr><th scope="col">{copy.metrics.metric}</th><th scope="col">GUI</th><th scope="col">MCP</th></tr>
        </thead>
        <tbody>
          {rows.map(([key, value]) => (
            <tr key={key}>
              <th scope="row">{copy.metrics[key]}</th>
              {benchmarkModes.map((mode) => <td key={mode}>{groups[mode] ? value(groups[mode]) : copy.missing}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CohortResults({ cohort, copy, seconds, numbers, percent }) {
  const { id, pilot, groups } = cohort;
  const text = copy.cohorts[id];
  const formal = id === "tenPairs";
  const reported = Object.values(groups);
  const hasResults = reported.length > 0;
  const attempts = reported.reduce((total, group) => total + group.attempted, 0);
  const allTimedOut = attempts > 0 && reported.every((group) => group.timeout === group.attempted);
  const hasFallback = reported.some((group) => group.transportFallbackMs !== null);
  return (
    <section className="benchmark-section" aria-labelledby={id}>
      <h2 id={id}>{text.title}</h2>
      <p>{text.context}</p>
      <dl className="benchmark-meta">
        <div><dt>{copy.date}</dt><dd><time dateTime={pilot.date}>{pilot.date}</time></dd></div>
        <div><dt>{copy.revision}</dt><dd><code>{pilot.sourceRevision.slice(0, 7)}</code></dd></div>
        <div><dt>{copy.model}</dt><dd><code>{pilot.model}</code></dd></div>
        {formal && <div><dt>{copy.cli}</dt><dd><code>{cohort.cliVersion}</code></dd></div>}
        <div><dt>{copy.effort}</dt><dd>{copy.effortNames[pilot.effort]}</dd></div>
        <div><dt>{copy.limits}</dt><dd>{copy.limitValues(seconds(pilot.wallClockCapMs), pilot.operationCap)}</dd></div>
      </dl>
      {allTimedOut && <p>{copy.capped(attempts, seconds(pilot.wallClockCapMs))}</p>}
      {hasFallback && <p>{copy.transport}</p>}
      {formal && <p>{copy.formalMethod}</p>}
      {attempts > 0 && <p><a className="text-link" href={benchmarkReceiptPath(id)} download>{copy.download(attempts)}</a></p>}
      {benchmarkTasks.map((taskId) => {
        const task = copy.tasks[taskId];
        const titleId = id + "-" + taskId.replaceAll(".", "-");
        const arms = Object.fromEntries(benchmarkModes.map((mode) => [mode, groups[taskId + "/" + mode]]));
        const outcome = formal ? cohort.taskOutcomes[taskId] : null;
        return (
          <article className="benchmark-task" key={taskId} aria-labelledby={titleId}>
            <h3 id={titleId}>{task.title}</h3>
            <p>{task.description}</p>
            {arms.gui || arms.mcp
              ? <ResultsTable groups={arms} titleId={titleId} copy={copy} seconds={seconds} numbers={numbers} formal={formal} />
              : hasResults && <p className="note">{copy.taskPending}</p>}
            {outcome && (
              <p>
                <strong>{outcome.wallTimeThresholdMet ? copy.thresholdMet : copy.thresholdMissed}</strong>{" "}
                {copy.reduction(percent.format(outcome.medianWallTimeReductionFraction))}{" "}
                {outcome.mcpSuccessRateAtLeastGui ? copy.successMaintained : copy.successLower}
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}

export default function AgentBenchmarkPage({ locale }) {
  const copy = copyByLocale[locale];
  const { tenPairs } = benchmarkData;
  const historical = benchmarkData.cohorts;
  const cohorts = tenPairs ? [tenPairs, ...historical] : historical;
  const navigation = ["tenPairs", ...historical.map(({ id }) => id)];
  const language = locale === "zh" ? "zh-CN" : "en-US";
  const format = new Intl.NumberFormat(language, {
    style: "unit", unit: "second", unitDisplay: "short", maximumFractionDigits: 1,
  });
  const percent = new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2 });
  const numbers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const seconds = (milliseconds) => format.format(milliseconds / 1000);
  return (
    <main className="shell case-page">
      <AgentLink href={localizedPath(agentPath, locale)} className="back">{copy.back}</AgentLink>
      <header className="article-head agent-heading">
        <h1>{copy.title}</h1>
        <p className="dek">{copy.description}</p>
        {navigation.length > 1 && (
          <nav className="article-links" aria-label={copy.cohortNav}>
            {navigation.map((id) => <a href={"#" + id} key={id}>{copy.cohorts[id].title}</a>)}
          </nav>
        )}
      </header>
      <div className="benchmark-content">
        {!tenPairs && (
          <section className="benchmark-section" aria-labelledby="tenPairs">
            <h2 id="tenPairs">{copy.cohorts.tenPairs.title}</h2>
            <p className="benchmark-pending">{copy.formalPending}</p>
          </section>
        )}
        {cohorts.map((cohort) => <CohortResults key={cohort.id} cohort={cohort} copy={copy} seconds={seconds} numbers={numbers} percent={percent} />)}
        <section className="benchmark-section" aria-labelledby="method">
          <h2 id="method">{copy.method}</h2>
          {copy.methodology.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </section>
        {cohorts.length > 0 && (
          <section className="benchmark-section" aria-labelledby="reproduce">
            <h2 id="reproduce">{copy.reproduce}</h2>
            <p>{copy.environment}</p>
            <pre className="benchmark-code"><code>{buildFixtures}</code></pre>
            <p>{copy.output}</p>
            {cohorts.map(({ id, pilot, command }) => (
              <article className="benchmark-task" key={id}>
                <h3>{copy.cohorts[id].title}</h3>
                <p>{copy.checkout} <code>{pilot.sourceRevision}</code></p>
                <p>{copy.cohorts[id].reproduce}</p>
                <pre className="benchmark-code"><code>{command ?? runCommands[id].join("\n")}</code></pre>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
