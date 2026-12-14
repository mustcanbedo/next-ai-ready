import { readFile, writeFile } from "node:fs/promises";
import { headingId } from "../lib/heading-id.mjs";

const file = ".next-ai-ready/graph.json";
const graph = JSON.parse(await readFile(file, "utf8"));
for (const [route, id] of Object.entries(graph.routes)) {
  if (!/^\/(en|zh)\/docs\//.test(route)) continue;
  const page = graph.nodes[id];
  const children = page.children.map(key => graph.nodes[key]);
  const sections = children.filter(node => node.kind === "section");
  if (page.body.trimStart().split(/\r?\n/, 1)[0] !== "# " + sections[0].title) {
    throw new Error("Unexpected first heading on " + route);
  }
  // Children can be breadth-first. Pair each chunk with its section by the
  // original full citation, including the suffix on repeated headings.
  const urls = new Map();
  const ids = new Set();
  for (const section of sections) {
    const fragment = section === sections[0] ? "doc-title" : headingId(section.title);
    if (!fragment || ids.has(fragment) || urls.has(section.citeUrl)) {
      throw new Error("Ambiguous heading on " + route);
    }
    ids.add(fragment);
    urls.set(section.citeUrl, page.citeUrl + "#" + fragment);
  }
  for (const node of children) {
    if (node.kind !== "section" && node.kind !== "chunk") continue;
    if (node.citeUrl === page.citeUrl) continue;
    if (!urls.has(node.citeUrl)) throw new Error("Unmatched citation on " + route);
    node.citeUrl = urls.get(node.citeUrl);
  }
}
await writeFile(file, JSON.stringify(graph, null, 2) + "\n");
