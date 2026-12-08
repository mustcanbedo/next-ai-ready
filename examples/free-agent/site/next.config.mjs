import { withAiReady } from "next-ai-ready/config";

export default withAiReady({ agentReadable: { accept: true } })({
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  async rewrites() {
    return [
      { source: "/index.md", destination: "/_ai-ready/md" },
      // The SDK's root Markdown response identifies itself as /.md.
      { source: "/.md", destination: "/_ai-ready/md" },
      { source: "/index.ai.json", destination: "/_ai-ready/ai-json" },
    ];
  },
});
