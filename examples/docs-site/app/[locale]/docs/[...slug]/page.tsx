import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight, FileText, SquarePen } from "lucide-react";
import { notFound } from "next/navigation";
import { getPageJsonLd } from "next-ai-ready/json-ld";
import { JsonLd } from "../../../components/json-ld";
import { getDoc, getAllDocs } from "@/lib/docs";
import { parseDocBlocks } from "@/lib/doc-content";
import { MdxContent } from "../../components/mdx-content";
import { TableOfContents } from "../../components/toc";
import { locales, type Locale } from "@/lib/i18n";
import { docPageMetadata, graphRoute } from "@/lib/seo";
import { getMessages } from "@/messages";

interface PageProps {
  params: Promise<{ locale: string; slug: string[] }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  const params: { locale: string; slug: string[] }[] = [];
  for (const locale of locales) {
    const docs = await getAllDocs(locale);
    for (const doc of docs) {
      params.push({ locale, slug: doc.slug.split("/") });
    }
  }
  return params;
}

export async function generateMetadata({ params }: PageProps) {
  const { locale, slug } = await params;
  const doc = await getDoc(slug.join("/"), locale as Locale);
  if (!doc) return {};
  return docPageMetadata({
    locale: locale as Locale,
    slug: slug.join("/"),
    title: doc.title,
    summary: doc.summary,
    updatedAt: doc.updatedAt,
    author: doc.author,
  });
}

export default async function DocPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const doc = await getDoc(slug.join("/"), locale as Locale);

  if (!doc) notFound();

  const pageJsonLd = await getPageJsonLd(graphRoute(locale as Locale, doc.slug));

  const allDocs = await getAllDocs(locale as Locale);
  const currentIndex = allDocs.findIndex((d) => d.slug === doc.slug);
  const prev = currentIndex > 0 ? allDocs[currentIndex - 1] : null;
  const next = currentIndex < allDocs.length - 1 ? allDocs[currentIndex + 1] : null;
  const blocks = parseDocBlocks(doc.content);
  const installLeadEnd = doc.slug === "guides/agent-task"
    ? blocks.findIndex((block) => block.type === "code") + 1
    : 0;
  const headings = blocks.flatMap((block) => block.type === "heading"
    ? [{ id: block.id, text: block.content, level: block.level }]
    : []);
  const sectionLabels = getMessages(locale as Locale).docs.sidebar;
  const sectionLabel = sectionLabels[doc.section as keyof typeof sectionLabels] ?? doc.section;
  const documentMeta = (
    <div className="doc-meta">
      {doc.author && <span>{doc.author}</span>}
      {doc.updatedAt && (
        <span>
          {locale === "en" ? "Last updated: " : "最后更新："}
          <time dateTime={doc.updatedAt}>{doc.updatedAt}</time>
        </span>
      )}
    </div>
  );

  return (
    <div className="doc-grid">
      <JsonLd data={pageJsonLd} />
      <article className={installLeadEnd ? "doc-article doc-article--skill-guide" : "doc-article"}>
        <header className="doc-header">
          <div className="doc-toolbar">
            <nav className="doc-breadcrumb" aria-label={locale === "zh" ? "面包屑导航" : "Breadcrumb"}>
              <Link href={`/${locale}/docs/introduction`}>{locale === "zh" ? "文档" : "Docs"}</Link>
              <ChevronRight aria-hidden="true" /><span>{sectionLabel}</span>
            </nav>
            <a href={`/${locale}/docs/${doc.slug}.md`} className="doc-markdown"><FileText size={13} aria-hidden="true" />Markdown</a>
          </div>
          <h1>
            {doc.title}
          </h1>
          {doc.summary && (
            <p className="doc-summary">
              {doc.summary}
            </p>
          )}
          {!installLeadEnd && documentMeta}
        </header>
        {installLeadEnd > 0 && (
          <>
            <MdxContent blocks={blocks.slice(0, installLeadEnd)} locale={locale as Locale} leadCommand />
            {documentMeta}
          </>
        )}
        {headings.length > 0 && <details className="mobile-toc"><summary>{locale === "zh" ? "本页目录" : "On this page"}</summary><ul>{headings.map((heading) => <li key={heading.id}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ul></details>}
        <MdxContent blocks={blocks.slice(installLeadEnd)} locale={locale as Locale} />
        <a className="doc-edit" href={`https://github.com/mustcanbedo/next-ai-ready/edit/main/examples/docs-site/content/${locale}/docs/${doc.slug}.mdx`}><SquarePen size={14} aria-hidden="true" />{locale === "zh" ? "在 GitHub 上编辑此页" : "Edit this page on GitHub"}</a>

        {/* Prev / Next */}
        <nav className="doc-pagination" aria-label={locale === "zh" ? "相邻文档" : "Adjacent documentation"}>
          {prev ? (
            <Link
              href={`/${locale}/docs/${prev.slug}`}
              className="previous-page"
              prefetch={false}
            >
              <span className="page-label"><ArrowLeft size={13} aria-hidden="true" />
                {locale === "en" ? "Previous" : "上一篇"}
              </span>
              <span className="page-title">
                {prev.title}
              </span>
            </Link>
          ) : <div />}
          {next ? (
            <Link
              href={`/${locale}/docs/${next.slug}`}
              className="next-page"
              prefetch={false}
            >
              <span className="page-label">
                {locale === "en" ? "Next" : "下一篇"}
                <ArrowRight size={13} aria-hidden="true" />
              </span>
              <span className="page-title">
                {next.title}
              </span>
            </Link>
          ) : <div />}
        </nav>
      </article>

      {/* Right-side Table of Contents */}
      {headings.length > 0 && (
        <TableOfContents headings={headings} locale={locale as Locale} />
      )}
    </div>
  );
}
