import { agentCopy } from "../lib/agent-copy.js";
import { agentBenchmarkPath, agentPath } from "../lib/agent-routes.js";
import { alternatesFor, localizedPath } from "../lib/locale.js";
import AgentFlow from "./agent-flow.js";
import AgentLink from "./agent-link.js";

export function agentMetadata(locale) {
  const { title, description } = agentCopy[locale];
  return { title, description, alternates: alternatesFor(agentPath, locale) };
}

export default function AgentPage({ locale }) {
  const { title, description } = agentCopy[locale];
  return (
    <main className="shell case-page agent-page">
      <header className="article-head agent-heading">
        <h1>{title}</h1>
        <p className="dek">{description}</p>
        <p className="agent-guide">
          <AgentLink href={localizedPath(agentBenchmarkPath, locale)}>
            {locale === "zh" ? "查看 GUI 与 MCP 任务对比" : "Compare GUI and MCP on the same tasks"}
          </AgentLink>
        </p>
      </header>
      <AgentFlow locale={locale} />
    </main>
  );
}
