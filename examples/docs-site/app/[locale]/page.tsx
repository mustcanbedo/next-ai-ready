import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, BookOpen, Braces, CodeXml, FileText, Layers, Terminal } from "lucide-react";
import { Citations } from "./components/citations";
import { Header } from "./components/header";
import { CopyButton } from "./components/copy-button";
import { SdkLayers } from "./components/sdk-layers";
import { getMessages } from "@/messages";
import { getAllDocs } from "@/lib/docs";
import { locales, type Locale } from "@/lib/i18n";
import { homeMetadata } from "@/lib/seo";
import { getAgentReadinessUrl } from "@/lib/site";
import styles from "./home.module.css";

interface PageProps { params: Promise<{ locale: string }>; }

export async function generateMetadata({ params }: PageProps) {
  const { locale } = await params;
  return homeMetadata(locale as Locale);
}

const install = "pnpm add next-ai-ready";
const repo = "https://github.com/mustcanbedo/next-ai-ready";

export default async function HomePage({ params }: PageProps) {
  const { locale: value } = await params;
  if (!locales.includes(value as Locale)) notFound();
  const locale = value as Locale;
  const t = getMessages(locale);
  const docs = await getAllDocs(locale);
  const base = `/${locale}/docs`;
  const agentGuide = `${base}/guides/agent-task`;
  const label = (zh: string, en: string) => locale === "zh" ? zh : en;
  const paths = [
    { Icon: BookOpen, href: `${base}/guides/quickstart`, title: t.nav.quickstart,
      subtitle: label("用一篇 MDX 验证第一个页面", "Verify your first MDX page") },
    { Icon: Terminal, href: agentGuide, title: t.hero.installSkill,
      subtitle: label("在本地运行一次只读任务", "Test a local read-only task") },
    { Icon: Braces, href: `${base}/api-reference/config`, title: label("API 参考", "API reference"),
      subtitle: label("查阅配置项、类型与默认值", "Look up options, types and defaults") },
  ];

  return <>
    <Header locale={locale} messages={t.nav} docs={docs} />
    <main id="main-content" tabIndex={-1} className={styles.home}>
      <div className="home-container">
        <section className={styles.hero}>
          <div className={styles.intro}>
            <div className={styles.kicker}><Layers size={17} aria-hidden="true" />{label("Next.js SDK 文档", "Next.js SDK documentation")}</div>
            <h1>next-ai-ready</h1>
            <p>{label(
              "让 AI 读取你的 Next.js 页面，引用具体段落，并通过 MCP 调用你授权的工具。",
              "Let AI agents read your Next.js pages, cite specific sections and call the tools you expose through MCP."
            )}</p>
            <div className={styles.actions}>
              <Link href={`${base}/installation`} className={styles.install}>{t.cta.button}<ArrowRight size={16} aria-hidden="true" /></Link>
              <a href={getAgentReadinessUrl(locale)} className={styles.check}>{label(t.hero.checkWebsite, "Check a site")}<ArrowUpRight size={16} aria-hidden="true" /></a>
            </div>
            <div className={styles.command}>
              <span aria-hidden="true">$</span>
              <code>{install}</code>
              <CopyButton text={install} locale={locale} />
            </div>
          </div>
          <SdkLayers />
        </section>
        <nav className={styles.paths} aria-label={label("开发者入口", "Developer resources")}>
          {paths.map(({ Icon, href, title, subtitle }) =>
            <Link href={href} key={href} prefetch={false}>
              <Icon size={22} strokeWidth={1.65} aria-hidden="true" />
              <div><strong>{title}</strong><span>{subtitle}</span></div>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>)}
        </nav>

        <div className={styles.columns}>
          <section>
            <div className={styles.sectionTitle}><BookOpen aria-hidden="true" /><h2>{t.guides.heading}</h2></div>
            {t.guides.items.map(guide =>
              <Link key={guide.href} href={guide.href} prefetch={false} className={styles.guide}>
                <div><h3>{guide.title}</h3><p>{guide.description}</p></div>
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
          </section>
          <section>
            <div className={styles.sectionTitle}><CodeXml aria-hidden="true" /><h2>{label("查看本站生成的文件", "Explore this site’s files")}</h2></div>
            <p>{label("本站使用 next-ai-ready。打开实际文件，看看 AI 能读到什么。", "This site uses next-ai-ready. Open a live file to see what an agent can read.")}</p>
            <div className={styles.files}>
              {t.proof.items.map(item =>
                <a key={item.href} href={item.href}>
                  <FileText size={16} aria-hidden="true" />
                  <code>{item.href}</code><span>{item.label}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>)}
            </div>
            <div className={styles.smallLinks}>
              <a href={`${repo}/tree/main/examples/docs-site`}>{label("查看示例源码", "Browse the example source")}<ArrowUpRight aria-hidden="true" /></a>
              <Link href={`${base}/guides/mcp-integration`} prefetch={false}>{label("MCP 接入指南", "MCP guide")}<ArrowRight aria-hidden="true" /></Link>
            </div>
          </section>
        </div>

        <div className={styles.notes}>
          <section id="catalog-demo">
            <h2>{t.demo.title}</h2>
            <p>{t.demo.description}</p>
            <p>{t.demo.expected}</p>
            <div className={styles.smallLinks}>
              <Link href={`${agentGuide}#${t.demo.anchor}`} prefetch={false}>{t.demo.link}<ArrowRight aria-hidden="true" /></Link>
              <a href="https://github.com/bestofjs/bestofjs/pull/568">{t.demo.pilot}<ArrowUpRight aria-hidden="true" /></a>
            </div>
          </section>
          <section>
            <h2>{t.verification.title}</h2>
            <p>{t.verification.description}</p>
            <p>{t.verification.disclaimer}</p>
            <div className={styles.smallLinks}>
              <a href={`${repo}/blob/main/docs/audit-baselines/vercel-agent-readability-0.5.0-2026-08-01.json`}>{t.verification.evidence}<ArrowUpRight aria-hidden="true" /></a>
              <a href={`${repo}/actions/workflows/agent-readability.yml`}>{t.verification.workflow}<ArrowUpRight aria-hidden="true" /></a>
            </div>
          </section>
        </div>
      </div>
      <Citations locale={locale} route={`/${locale}`} />
    </main>
    <footer className={styles.footer}>
      <div className="home-container">
        <div><span>{t.footer.builtWith}</span><span>{t.footer.license}</span></div>
        <div>
          <a href={`${repo}/issues/new?template=early-adopter.yml`}>{t.proof.help}</a>
          <a href={repo}>GitHub</a>
          <a href="https://www.npmjs.com/package/next-ai-ready">npm</a>
        </div>
      </div>
    </footer>
  </>;
}
