import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { defineActions, defineAction } from "next-ai-ready/actions";
import { z } from "zod";
import { catalogSearchInput, searchProducts } from "../lib/catalog.mjs";

const PRODUCT_PAGE_IDS = new Set(["hoodie", "mug"]);

export default defineActions([
  defineAction({
    name: "search_products",
    description: "Find public catalog products by name or tag and return their prices in USD.",
    whenToUse: "User asks to find public catalog products or check their prices.",
    public: true,
    mcp: { readOnlyHint: true, structuredOutput: true },
    input: catalogSearchInput,
    output: z.object({
      results: z.array(z.object({ id: z.string(), name: z.string(), price: z.number() })),
    }),
    handler: ({ q }) => ({ results: searchProducts(q) }),
  }),
  defineAction({
    name: "get_product_page",
    description: "Load Markdown content for a product page by route id.",
    whenToUse: "Agent needs full product detail from the knowledge plane.",
    public: true,
    input: z.object({ id: z.string() }),
    output: z.object({ markdown: z.string().nullable() }),
    handler: async ({ id }) => {
      if (!PRODUCT_PAGE_IDS.has(id)) return { markdown: null };

      try {
        const md = await readFile(join(process.cwd(), "content", "products", `${id}.mdx`), "utf8");
        return { markdown: md };
      } catch {
        return { markdown: null };
      }
    },
  }),
]);
