import type { SemanticGraph, SemanticNode } from "@next-ai-ready/core";

export interface PageAiJson {
  route: string;
  page: SemanticNode;
  /** Section + faq + chunk nodes for this page, flat. */
  children: SemanticNode[];
}

// Graph provenance is private. Without a trusted root we cannot safely strip
// a prefix from an absolute path, even if it contains a "content" directory.
function isPublicSource(file: string): boolean {
  if (typeof file !== "string") return false;
  let path = file;
  // Check escaped separators and traversal too. Never publish ambiguous nesting.
  for (let depth = 0; depth < 3; depth++) {
    if (/\p{Cc}/u.test(path)) return false;
    for (const part of path.split(/[/\\]/)) {
      const segment = part.trim();
      if (!segment || segment === ".." || /^(?:~|[a-z][a-z\d+.-]*:)/i.test(segment)) return false;
    }
    if (!/%[\da-f]{2}/i.test(path)) return true;
    try {
      path = decodeURIComponent(path);
    } catch {
      return false;
    }
  }
  return false;
}

function publicNode(node: SemanticNode): SemanticNode {
  if (isPublicSource(node.source.file)) return node;
  return { ...node, source: { ...node.source, file: "[redacted]" } };
}

/**
 * Render `/<route>.ai.json` — a structured, retrieval-ready snapshot of
 * one page. Includes the page node plus all its descendants (sections, FAQ,
 * chunks with embedding hints).
 *
 * This is the canonical RAG-ready format: drop straight into a vector index.
 */
export function renderPageAiJson(graph: SemanticGraph, route: string): PageAiJson | null {
  const id = graph.routes[route];
  if (!id) return null;
  const page = graph.nodes[id];
  if (!page) return null;
  const children: SemanticNode[] = [];
  for (const childId of page.children ?? []) {
    const child = graph.nodes[childId];
    if (child) children.push(publicNode(child));
  }
  return { route, page: publicNode(page), children };
}
