import { readFile } from "node:fs/promises";
import path from "node:path";
import { SITE_NAME } from "@/lib/site";

export const alt = `${SITE_NAME} · next-ai-ready SDK`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Pre-rendered with the same logo and diagram as the documentation. No font fetch at request time.
export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const file = locale === "zh" ? "zh.png" : "en.png";
  const image = await readFile(path.join(process.cwd(), "app", "social", file));
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=3600" },
  });
}
