import { fileURLToPath } from "node:url";

export default {
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  outputFileTracingIncludes: {
    "/api/actions/*": ["./content/products/*.mdx"],
    "/api/mcp/*": ["./content/products/*.mdx"],
  },
};
