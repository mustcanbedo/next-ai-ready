import { z } from "zod";

const PRODUCTS = [
  { id: "hoodie", name: "AI Hoodie", price: 49, tags: ["apparel"] },
  { id: "mug", name: "LLM Mug", price: 18, tags: ["merch"] },
  { id: "stickers", name: "Sticker Pack", price: 9, tags: ["merch"] },
];

export const MAX_QUERY_LENGTH = 80;

export const catalogSearchInput = z.strictObject({
  q: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
});

export function searchProducts(query) {
  const needle = query.toLowerCase();
  return PRODUCTS.filter(
    ({ name, tags }) => name.toLowerCase().includes(needle) || tags.some((tag) => tag.includes(needle)),
  ).map(({ id, name, price }) => ({ id, name, price }));
}
