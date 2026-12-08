import { agentBenchmarkPath, agentPath } from "../lib/agent-routes.js";
import { localizedPath, locales } from "../lib/locale.js";
import { siteUrl } from "../lib/site.js";
import "./style.css";

export function siteMetadata(locale) {
  const { siteName } = locales[locale];
  const preview = process.env.VERCEL_ENV === "preview";
  return {
    metadataBase: new URL(siteUrl),
    title: { default: siteName, template: "%s | " + siteName },
    ...(preview && { robots: { index: false, follow: false } }),
  };
}

export default function SiteLayout({ children, locale }) {
  const alternate = locale === "en" ? "zh" : "en";
  const { lang, siteName } = locales[locale];
  return (
    <html lang={lang}>
      <body>
        <header className="site-header shell">
          <a href={localizedPath(agentPath, locale)} className="wordmark">
            <span aria-hidden="true" className="mark" />{siteName}
          </a>
          <nav aria-label={locale === "zh" ? "主导航" : "Main navigation"}>
            <a href={localizedPath(agentBenchmarkPath, locale)}>{locale === "zh" ? "任务对比" : "Benchmark"}</a>
            <a className="language-link" lang={locales[alternate].lang} href={localizedPath(agentPath, alternate)}>
              {locales[alternate].name}
            </a>
          </nav>
        </header>
        {children}
        <footer className="site-footer shell">
          <span>{locale === "zh" ? "免费公开网页检测" : "Free public webpage check"}</span>
          <div><a href="/llms.txt">llms.txt</a><a href="/sitemap.xml">{locale === "zh" ? "站点地图" : "Sitemap"}</a></div>
        </footer>
      </body>
    </html>
  );
}
