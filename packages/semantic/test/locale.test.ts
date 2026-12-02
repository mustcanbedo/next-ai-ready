import { describe, expect, it } from "vitest";
import { buildGraph } from "../src/graph.js";
import { searchGraphPages } from "../src/search.js";

const SITE = { name: "Acme", baseUrl: "https://acme.com" };

describe("buildGraph locale index (P6-06)", () => {
  it("sets locale on nodes and builds routesByLocale", () => {
    const page = {
      id: "p1",
      route: "/en/about",
      kind: "page" as const,
      source: { file: "content/en/about.mdx" },
      children: [],
    };
    const graph = buildGraph({ site: SITE, pages: [{ page, children: [] }], generatedAt: "x" });
    expect(graph.nodes.p1.locale).toBe("en");
    expect(graph.routesByLocale?.en["/about"]).toBe("p1");
  });

  it("includes unprefixed pages and citation nodes in the configured language", () => {
    const page = {
      id: "english",
      route: "/",
      kind: "page" as const,
      title: "Indexing Checker",
      source: { file: "content/index.mdx" },
      children: ["evidence"],
    };
    const evidence = {
      id: "evidence",
      route: "/",
      kind: "section" as const,
      source: page.source,
    };
    const zh = { ...page, id: "chinese", route: "/zh", children: [] };
    const graph = buildGraph({
      site: { ...SITE, defaultLocale: "en" },
      pages: [{ page, children: [evidence] }, { page: zh, children: [] }],
    });

    expect(graph.nodes.english.locale).toBe("en");
    expect(graph.nodes.evidence.locale).toBe("en");
    expect(graph.nodes.chinese.locale).toBe("zh");
    expect(graph.routesByLocale).toEqual({ en: { "/": "english" }, zh: { "/": "chinese" } });
    expect(searchGraphPages(graph, { query: "Indexing Checker", locale: "en" }).results.map((item) => item.route))
      .toEqual(["/"]);
  });

  it("keeps content-source locales and prefers an explicit prefix for duplicate paths", () => {
    const sourcePage = {
      id: "spanish",
      route: "/guide",
      kind: "page" as const,
      locale: "es",
      source: { file: "content/guide.mdx" },
      children: [],
    };
    const graph = buildGraph({
      site: { ...SITE, defaultLocale: "en" },
      pages: [
        { page: sourcePage, children: [] },
        { page: { ...sourcePage, id: "fallback", route: "/about", locale: undefined }, children: [] },
        { page: { ...sourcePage, id: "prefixed", route: "/en/about" }, children: [] },
      ],
    });

    expect(graph.nodes.spanish.locale).toBe("es");
    expect(graph.nodes.prefixed.locale).toBe("en");
    expect(graph.routesByLocale).toEqual({ es: { "/guide": "spanish" }, en: { "/about": "prefixed" } });
  });
});
