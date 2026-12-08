"use client";

import { useEffect, useRef, useState } from "react";
import { agentCopy } from "../lib/agent-copy.js";
import { createAgentReport, createRepairBrief, formatRepairBriefMarkdown, sanitizeAgentGoal } from "../lib/agent-report.js";

const statusErrors = {
  400: "invalid_url", 403: "forbidden", 413: "invalid_request", 415: "invalid_request",
  429: "busy", 502: "unreachable", 504: "timeout",
};

function GuideLink({ locale, copy }) {
  const href = "https://nextaiready.com/" + locale + "/docs/guides/agent-task";
  return <a className="text-link" href={href}>{copy.guide}</a>;
}

function Report({ report, reportRef, copy, locale }) {
  const [copyState, setCopyState] = useState("");
  const brief = createRepairBrief(report, copy);
  const markdown = formatRepairBriefMarkdown(report, brief, copy);
  const checkedAt = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(new Date(report.checkedAt));

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopyState("copied");
    } catch {
      setCopyState("fallback");
    }
  }

  function download() {
    const file = new Blob([JSON.stringify(brief, null, 2) + "\n"], { type: "application/json" });
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "next-ai-ready-repair-brief.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return (
    <section className="result agent-report" ref={reportRef} tabIndex="-1" aria-labelledby="agent-report-title">
      <header>
        <h2 id="agent-report-title">{copy.report}</h2>
        <p className="note">{copy.checked} <time dateTime={report.checkedAt}>{checkedAt} UTC</time></p>
      </header>
      <dl className="agent-report-context">
        <div><dt>{copy.site}</dt><dd><code>{report.siteUrl}</code></dd></div>
        {report.finalSiteUrl !== report.siteUrl && (
          <div><dt>{copy.finalSite}</dt><dd><code>{report.finalSiteUrl}</code></dd></div>
        )}
        <div><dt>{copy.task}</dt><dd>{report.goal}</dd></div>
      </dl>
      <dl className="evidence">
        {report.findings.map(({ id, label, status, statusLabel, evidence }) => (
          <div key={id}>
            <dt>{label}</dt>
            <dd>
              <span className={"agent-status " + status}>{statusLabel || copy.status[status]}</span>
              <small>{evidence}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p className="note agent-scope-note">{copy.limitations[0]}</p>
      <div className="agent-next">
        <h3>{copy.nextTitle}</h3>
        <ul>{report.recommendedActions.map((action) => <li key={action}>{action}</li>)}</ul>
      </div>
      <section className="agent-brief" aria-labelledby="agent-brief-title">
        <h3 id="agent-brief-title">{copy.briefTitle}</h3>
        <p>{copy.briefHint}</p>
        <p className="note">{copy.limitations[1]}</p>
        <div className="brief-actions">
          <button type="button" className="button secondary" onClick={copyMarkdown}>{copy.copy}</button>
          <button type="button" className="button secondary" onClick={download}>{copy.download}</button>
          <GuideLink locale={locale} copy={copy} />
        </div>
        <p className="copy-status" role="status">{copyState === "copied" ? copy.copied : ""}</p>
        {copyState === "fallback" && (
          <div className="agent-copy-fallback">
            <label htmlFor="agent-markdown">{copy.copyFallback}</label>
            <textarea id="agent-markdown" rows={7} readOnly value={markdown} onFocus={(event) => event.currentTarget.select()} />
          </div>
        )}
      </section>
    </section>
  );
}

export default function AgentFlow({ locale }) {
  const copy = agentCopy[locale];
  const [url, setUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [state, setState] = useState({ kind: "idle" });
  const reportRef = useRef(null);
  const loading = state.kind === "loading";
  const report = state.report;

  useEffect(() => { if (report) reportRef.current?.focus(); }, [report]);

  async function submit(event) {
    event.preventDefault();
    if (loading) return;
    const publicUrl = url.trim();
    const task = sanitizeAgentGoal(goal);
    if (!publicUrl || !task) {
      setState({ kind: "error", message: publicUrl ? copy.errors.goal : copy.errors.invalid_url });
      return;
    }

    setState({ kind: "loading" });
    try {
      const response = await fetch("/api/agent/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: publicUrl }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        const code = error?.code ?? statusErrors[response.status];
        const message = Object.hasOwn(copy.errors, code) ? copy.errors[code] : copy.errors.unavailable;
        setState({ kind: "error", message });
        return;
      }
      const result = await response.json();
      setState({ kind: "complete", report: createAgentReport(result, task, copy) });
    } catch {
      setState({ kind: "error", message: copy.errors.unavailable });
    }
  }

  return (
    <div className="agent-flow">
      <form className="agent-form" method="post" onSubmit={submit} aria-busy={loading}>
        <div>
          <label htmlFor="agent-url">{copy.urlLabel}</label>
          <input id="agent-url" type="text" inputMode="url" placeholder="https://example.com/catalog"
            spellCheck="false" autoCapitalize="none" autoComplete="url"
            aria-describedby="agent-url-hint" maxLength={2048} value={url} required
            onChange={(event) => setUrl(event.target.value)} />
          <p className="note" id="agent-url-hint">{copy.urlHint}</p>
        </div>
        <div>
          <label htmlFor="agent-goal">{copy.goalLabel}</label>
          <textarea id="agent-goal" rows={2} placeholder={copy.goalExample} aria-describedby="agent-goal-hint"
            maxLength={500} value={goal} required onChange={(event) => setGoal(event.target.value)} />
          <p className="note" id="agent-goal-hint">{copy.goalHint}</p>
        </div>
        <button type="submit" className="button primary" disabled={loading}>{copy.submit}</button>
      </form>
      <p className="note check-status" role="status">{loading ? copy.running : ""}</p>
      {state.kind === "error" && <p role="alert" className="error">{state.message}</p>}
      {report
        ? <Report report={report} reportRef={reportRef} locale={locale} copy={copy} />
        : <p className="agent-guide"><GuideLink locale={locale} copy={copy} /></p>}
    </div>
  );
}
