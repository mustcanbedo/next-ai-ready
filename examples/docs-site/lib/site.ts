import type { Locale } from "./i18n";

/** Production site URL — used for metadata, sitemap, and Open Graph. */
export function getSiteBaseUrl(): string {
  if (process.env.SITE_URL) {
    return process.env.SITE_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "https://nextaiready.com";
}

export const SITE_NAME = "next-ai-ready";
export const AGENT_APP_ORIGIN = "https://next-ai-ready-agent.vercel.app";

export function getAgentReadinessUrl(locale: Locale): string {
  const origin = process.env.NEXT_PUBLIC_AGENT_APP_ORIGIN || AGENT_APP_ORIGIN;
  const url = new URL(locale === "zh" ? "/zh/agent" : "/agent", origin);
  if (process.env.NEXT_PUBLIC_AGENT_APP_QA === "1") url.searchParams.set("qa", "1");
  return url.href;
}

export function getSiteTitle(locale: Locale): string {
  return locale === "zh"
    ? "next-ai-ready — 让 AI Agent 用得上你的网站"
    : "next-ai-ready — Make your website usable by AI agents";
}

export const SITE_DESCRIPTIONS = {
  en: "Make your website usable by AI agents. Install the Skill, verify a local MCP task, and add llms.txt and Markdown to Next.js.",
  zh: "让 AI Agent 用得上你的网站。安装 Skill，验证本地 MCP 任务，并为 Next.js 添加 llms.txt 和 Markdown。",
} as const;

export const SITE_DESCRIPTION = SITE_DESCRIPTIONS.en;

export function getSiteDescription(locale: keyof typeof SITE_DESCRIPTIONS): string {
  return SITE_DESCRIPTIONS[locale];
}
