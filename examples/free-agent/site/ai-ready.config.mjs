import { defineConfig } from "next-ai-ready";
import { filesystemContentSource } from "@next-ai-ready/core";
import { siteUrl } from "./lib/site.js";

const source = filesystemContentSource();

export default defineConfig({
  site: { name: "Next AI Ready Agent Check", baseUrl: siteUrl,
    description: "A free check of what an agent can read from one public webpage.", defaultLocale: "en" },
  content: ["content/**/*.mdx"],
  contentSource: {
    ...source,
    async scan(options) {
      return (await source.scan(options)).map(entry => ({ ...entry, locale: entry.locale ?? "en" }));
    },
  },
  emit: { openapi: false },
  robots: { sitemap: true, aiBots: { search: "allow", training: "disallow", user: "allow" } },
});
