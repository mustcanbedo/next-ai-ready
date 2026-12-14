const en = {
  nav: {
    docs: "Docs",
    quickstart: "Quickstart",
    api: "API",
    support: "Support",
    github: "GitHub",
  },
  hero: {
    title: "Make your website usable by AI agents",
    subtitle:
      "Use Luvattu’s open-source next-ai-ready SDK to connect a read-only task, such as a catalog search, and verify the products and prices an AI agent receives.",
    checkWebsite: "Check my website",
    installSkill: "Install the Skill",
  },
  demo: {
    title: "Verify a catalog search",
    description: "Build the local Demo Shop and check that the HTTP action and MCP tool return the same products and prices.",
    anchor: "run-the-local-demo",
    link: "Run the local demo",
    terminal: "From the built demo",
    expected: "The merch query should give catalog.search.v1 PASS, with mug at $18 and stickers at $9.",
    pilot: "Best of JS PR #568",
    pilotStatus: "Locally verified. Awaiting an independent rerun by the maintainer.",
  },
  verification: {
    label: "Third-party tool baseline",
    score: "100/100",
    title: "Vercel Agent Readability",
    description:
      "The production documentation passed all 25 checks with the pinned open-source CLI v0.5.0 on August 1, 2026.",
    evidence: "View machine-readable evidence",
    workflow: "View recurring audit",
    disclaimer:
      "Technical readability score only. It does not guarantee ranking, indexing, or citation.",
  },
  proof: {
    label: "Live production proof",
    title: "This documentation site runs on next-ai-ready",
    description:
      "Inspect the exact outputs served by this production deployment. The regular interface, AI-readable content, and agent capabilities are built from the same repository.",
    source: "View the production source",
    help: "Get free setup help",
    capacity: "Five early-adopter setup slots",
    items: [
      { href: "/llms.txt", label: "Discovery", value: "/llms.txt" },
      { href: "/en/docs/installation.md", label: "Page Markdown", value: "/:page.md" },
      { href: "/openapi.json", label: "Capabilities", value: "/openapi.json" },
      { href: "/tools.json", label: "Tool manifest", value: "/tools.json" },
    ],
  },
  features: {
    heading: "AI-readable foundations for your Next.js site",
    subheading:
      "Your existing Next.js app gains a complete AI interface — discovery, retrieval, and tool execution.",
    items: [
      {
        title: "AI Search Discovery",
        description:
          "Give AI consumers clean discovery and retrieval paths with llms.txt, per-page Markdown, and structured metadata.",
        icon: "search",
      },
      {
        title: "Agent Tool Calling",
        description:
          "Define explicitly exposed actions with type-safe schemas. Compatible agents can invoke them under your authentication policy.",
        icon: "zap",
      },
      {
        title: "Semantic Graph",
        description:
          "Your MDX pages compile into a rich knowledge graph. AI systems get summaries, topics, Q&A pairs, and relationships.",
        icon: "network",
      },
      {
        title: "MCP Protocol",
        description:
          "First-class MCP server support. Claude Desktop, Cursor, and any MCP client can connect to your site directly.",
        icon: "plug",
      },
      {
        title: "Zero Lock-in",
        description:
          "Open standards only — OpenAPI, JSON-LD, llms.txt, MCP. Works with any AI provider. MIT licensed.",
        icon: "unlock",
      },
      {
        title: "Developer Experience",
        description:
          "init, build, doctor CLI. Type-safe config. CI-friendly checks. Hot reload in development. Works with any Next.js app.",
        icon: "terminal",
      },
    ],
  },
  planes: {
    knowledge: {
      label: "Knowledge Plane",
      title: "AI can read your content",
      description:
        "MDX pages are compiled into a semantic graph. AI search engines get structured, citable content via llms.txt, Markdown, and JSON-LD.",
    },
    capability: {
      label: "Capability Plane",
      title: "AI can call your features",
      description:
        "Define actions with Zod schemas. They become OpenAPI endpoints, MCP tools, and tools.json manifests — all from one definition.",
    },
  },
  artifacts: {
    heading: "What gets generated",
    items: [
      { path: "/llms.txt", label: "LLM site index" },
      { path: "/openapi.json", label: "OpenAPI 3.1 spec" },
      { path: "/api/mcp", label: "MCP server" },
      { path: "/<page>.md", label: "Per-page Markdown" },
      { path: "/tools.json", label: "Tools manifest" },
      { path: "JSON-LD", label: "Structured data" },
    ],
  },
  guides: {
    heading: "Practical Next.js guides",
    subheading:
      "Start with the standards and integrations that make a production Next.js site easier for search engines, AI systems, and agents to discover.",
    items: [
      {
        href: "/en/docs/guides/nextjs-llms-txt",
        title: "Add llms.txt to Next.js",
        description: "Generate a useful llms.txt index and per-page Markdown without rebuilding your UI.",
      },
      {
        href: "/en/docs/guides/mcp-integration",
        title: "Connect an MCP client",
        description: "Expose searchable content and approved tools through a production MCP endpoint.",
      },
      {
        href: "/en/docs/guides/robots-txt",
        title: "Configure robots.txt for AI crawlers",
        description: "Keep search crawling intact while declaring explicit policies for AI consumers.",
      },
      {
        href: "/en/docs/guides/mdx-content",
        title: "Build an MDX content collection",
        description: "Map local MDX files to routes, metadata, llms.txt, and page Markdown.",
      },
    ],
  },
  cta: {
    title: "Install the Next.js SDK",
    subtitle: "Add llms.txt and page Markdown, then opt into callable actions and MCP when needed.",
    button: "Install and verify",
    badge: "alpha.25 candidate · check npm dist-tags for availability",
  },
  footer: {
    license: "MIT License",
    builtWith: "Luvattu · Built with Next.js",
  },
  docs: {
    sidebar: {
      "getting-started": "Getting Started",
      concepts: "Concepts",
      guides: "Guides",
      "api-reference": "API Reference",
      decisions: "Decisions",
    },
  },
};

export default en;
