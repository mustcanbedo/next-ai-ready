import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SemanticGraph } from "next-ai-ready";
import { parseDocBlocks } from "@/lib/doc-content";
import type { Locale } from "@/lib/i18n";
import { getMessages } from "@/messages";
import { MdxContent } from "./mdx-content";

export async function Citations({ locale, route }: { locale: Locale; route: string }) {
  const file = path.join(process.cwd(), ".next-ai-ready", "graph.json");
  const graph: SemanticGraph = JSON.parse(await readFile(file, "utf8"));
  const page = graph.nodes[graph.routes[route]];
  // A newly added local MDX file may precede the next graph rebuild.
  if (!page && process.env.NODE_ENV === "development") return null;
  if (!page) throw new Error("Missing citation graph for " + route);
  const children = (page.children ?? []).map(id => graph.nodes[id]);
  // Two inferred questions already point to visible headings.
  const headings = new Set(children.filter(n => n.kind === "section").map(n => n.citeUrl));
  const questions = children.filter(n => n.kind === "faq" && !headings.has(n.citeUrl));
  const home = route === "/" + locale;
  if (!home && !questions.length) return null;

  return <section data-citations="" className={home ? "home-container py-8" : "mt-10"}>
    {home && <details className="mb-6">
      <summary className="cursor-pointer font-medium">{getMessages(locale).nav.quickstart}</summary>
      <MdxContent blocks={parseDocBlocks((page.body ?? "").replace(/^# /, "## "))} locale={locale} />
    </details>}
    {questions.length > 0 && <details>
      <summary className="cursor-pointer font-medium">{locale === "zh" ? "常见问题" : "Frequently asked questions"}</summary>
      <dl>{questions.map(question =>
        <div key={question.id} className="mt-5">
          <dt id={question.citeUrl?.split("#")[1]} className="font-medium">{question.title}</dt>
          <dd className="mt-2 text-sm leading-6 text-text-secondary">{question.body}</dd>
        </div>
      )}</dl>
    </details>}
  </section>;
}
