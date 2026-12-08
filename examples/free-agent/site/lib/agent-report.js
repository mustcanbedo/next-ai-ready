const declarations = [
  { id: "discovery.markdown", kind: "markdown" },
  { id: "discovery.llms", kind: "llms" },
  { id: "cap.openapi", kind: "openapi" },
  { id: "cap.mcp", kind: "mcp" },
  { id: "cap.tools", kind: "tools" },
];

function siteOrigin(value) {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("Invalid site origin");
  return url.origin;
}

export function sanitizeAgentGoal(goal) {
  return goal
    .replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\bhttps?:\/\/[^\s<>'"]+/gi, (value) => {
      try { return siteOrigin(value); } catch { return "[URL redacted]"; }
    })
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email redacted]")
    .replace(/\b(?:Bearer\s+[a-z0-9._~+/=-]+|(?:sk-|gh[pousr]_|github_pat_)[a-z0-9_-]{12,}|eyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+)\b/gi, "[credential redacted]")
    .replace(/\b((?:set-cookie|cookie)\s*:\s*)[^\n]+/gi, "$1[credential redacted]")
    .replace(/\b((?:api[_ -]?key|access[_ -]?token|secret|password|token)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|\[[^\]]+\]|\S+)/gi, "$1[credential redacted]")
    .replace(/\s+/gu, " ")
    .trim();
}

export function createAgentReport(result, goal, copy) {
  const { signals } = result;
  const { evidence, findings: labels } = copy;
  const { httpStatus, redirectCount, robots, robotsStatus, html, visibleText, truncated } = signals;
  const successful = httpStatus >= 200 && httpStatus < 300;
  const partial = truncated ? " " + evidence.partial : "";
  const robotsDetail = robotsStatus ? " " + evidence.robotsStatus(robotsStatus) : "";
  const htmlStatus = !successful ? "unknown" : { observed: "pass", not_observed: "fail" }[html] ?? "unknown";
  const textStatus = htmlStatus !== "pass" || (truncated && visibleText !== "observed")
    ? "unknown"
    : { observed: "pass", not_observed: "fail" }[visibleText] ?? "unknown";

  const findings = [
    {
      id: "availability.http", label: labels.http,
      status: httpStatus == null ? "unknown" : successful ? "pass" : "fail",
      evidence: httpStatus == null ? evidence.httpUnknown : evidence.http(httpStatus, redirectCount),
    },
    {
      id: "availability.robots", label: labels.robots,
      status: { allowed: "pass", disallowed: "fail" }[robots] ?? "unknown",
      evidence: ({ allowed: evidence.robotsAllowed, disallowed: evidence.robotsDisallowed }[robots] ?? evidence.robotsUnknown) + robotsDetail,
    },
    {
      id: "readability.html", label: labels.html, status: htmlStatus,
      evidence: ({ pass: evidence.htmlSeen, fail: evidence.htmlAbsent }[htmlStatus] ?? evidence.bodyUnknown) + partial,
    },
    {
      id: "readability.text", label: labels.text, status: textStatus,
      evidence: ({ pass: evidence.textSeen, fail: evidence.textAbsent }[textStatus] ?? evidence.bodyUnknown) + partial,
    },
    ...declarations.map(({ id, kind }) => {
      const observed = signals.declarations?.includes(kind);
      const sources = signals.declarationSources?.[kind] ?? [];
      const sourceNames = sources.filter((source) => Object.hasOwn(copy.sourceLabels, source)).map((source) => copy.sourceLabels[source]);
      const observedLabel = sources.includes("response") ? copy.observedMetadata : copy.declared;
      const observedEvidence = sourceNames.length ? evidence.declarationSources(sourceNames) : evidence.declarationSeen;
      const missingEvidence = httpStatus == null ? evidence.declarationUnavailable : evidence.declarationUnknown;
      return {
        id, label: labels[kind], status: observed ? "pass" : "unknown",
        statusLabel: observed ? observedLabel : copy.status.unknown,
        evidence: observed ? observedEvidence : missingEvidence,
      };
    }),
    { id: "task.business", label: labels.task, status: "not_tested", evidence: evidence.task },
  ];

  const recommendedActions = [];
  if (!successful) recommendedActions.push(copy.next.availability);
  if (successful && (htmlStatus !== "pass" || textStatus !== "pass")) recommendedActions.push(copy.next.readability);
  recommendedActions.push(copy.next.local);

  return {
    checkedAt: new Date(result.checkedAt).toISOString(),
    siteUrl: siteOrigin(result.submittedUrl),
    finalSiteUrl: siteOrigin(result.finalUrl),
    goal,
    findings,
    recommendedActions,
  };
}

export function createRepairBrief(report, copy) {
  return {
    schemaVersion: "1.0",
    siteUrl: report.siteUrl,
    ...(report.finalSiteUrl === report.siteUrl ? {} : { finalSiteUrl: report.finalSiteUrl }),
    checkedAt: report.checkedAt,
    goal: report.goal,
    findings: report.findings.map(({ id, status, evidence }) => ({ id, status, evidence })),
    allowedEffects: ["read"],
    verification: copy.verification,
    sourceAccess: "local-only",
    recommendedActions: report.recommendedActions,
    limitations: copy.limitations,
  };
}

function markdownText(value) {
  return value
    .replace(/[&<>]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character])
    .replace(/[\\()[\]|\x60*_~]/g, "\\$&");
}

export function formatRepairBriefMarkdown(report, brief, copy) {
  return [
    "# " + copy.briefTitle,
    "",
    "- **" + copy.schema + "** " + brief.schemaVersion,
    "- **" + copy.site + "** " + brief.siteUrl,
    ...(report.finalSiteUrl === report.siteUrl ? [] : ["- **" + copy.finalSite + "** " + report.finalSiteUrl]),
    "- **" + copy.checked + "** " + brief.checkedAt,
    "- **" + copy.effects + "** " + brief.allowedEffects.join(", "),
    "- **" + copy.source + "** " + brief.sourceAccess,
    "",
    "## " + copy.task,
    "",
    "> " + markdownText(brief.goal),
    "",
    "## " + copy.report,
    "",
    ...report.findings.map(({ label, status, evidence }) => "- **" + label + "** (" + status + ") " + evidence),
    "",
    "## " + copy.nextTitle,
    "",
    ...brief.recommendedActions.map((action) => "- " + action),
    "",
    "## " + copy.verificationTitle,
    "",
    ...brief.verification.map((criterion) => "- " + criterion),
    "",
    "## " + copy.limitsTitle,
    "",
    ...brief.limitations.map((limit) => "- " + limit),
    "",
  ].join("\n");
}
