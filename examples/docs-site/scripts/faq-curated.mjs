/**
 * Curated FAQ frontmatter per docs page (locale → slug → questions[]).
 * Slugs are paths under content/{locale}/docs/ without .mdx extension.
 */
export const CURATED_FAQ = {
  en: {
    introduction: [
      {
        q: "What is next-ai-ready?",
        a: "A Next.js App Router toolkit that generates llms.txt and page Markdown from your content. OpenAPI, MCP, and callable actions are optional.",
      },
      {
        q: "How is next-ai-ready different from SEO?",
        a: "SEO helps search engines discover and understand your pages. next-ai-ready gives compatible clients machine-readable content and can expose approved actions.",
      },
      {
        q: "Do I need to change my existing pages?",
        a: "No. The framework adds AI routes and build artifacts alongside your current App Router UI.",
      },
    ],
    installation: [
      {
        q: "What are the prerequisites for next-ai-ready?",
        a: "Node.js 20+, Next.js 14.2+ with App Router, and Zod v4 for actions. Next.js 15+ is recommended.",
      },
      {
        q: "Do I need to install @next-ai-ready/* packages separately?",
        a: "No. Install only the next-ai-ready meta package; it re-exports handlers and the CLI.",
      },
      {
        q: "What does next-ai-ready init create?",
        a: "By default, ai-ready.config and Knowledge Plane routes under app/%5Fai-ready/. Pass --with-capabilities to also add Actions, MCP, OpenAPI routes, and instrumentation.",
      },
    ],
    "guides/quickstart": [
      {
        q: "How long does the quickstart take?",
        a: "Plan for about ten minutes from install through verification; dependency downloads and production builds can take longer.",
      },
      {
        q: "Which endpoints should work after build?",
        a: "Default init enables /llms.txt, /llms-full.txt, and per-page Markdown when the Next.js server is running. OpenAPI, tools, and MCP require explicit Capability setup.",
      },
      {
        q: "When should I run next-ai-ready build?",
        a: "After changing content or configuration, and before deploy so public/ and .next-ai-ready/ artifacts stay fresh.",
      },
    ],
    "getting-started/project-structure": [
      {
        q: "What files does next-ai-ready add to my project?",
        a: "By default, ai-ready.config and Knowledge Plane routes under app/%5Fai-ready/. Capability and instrumentation files are added only with --with-capabilities.",
      },
      {
        q: "Where does the semantic graph live?",
        a: ".next-ai-ready/graph.json is written by next-ai-ready build and read at runtime by handlers and JSON-LD helpers.",
      },
    ],
    "concepts/two-planes": [
      {
        q: "What are the Knowledge and Capability planes?",
        a: "Knowledge makes content AI-readable (llms.txt, Markdown, JSON-LD). Capability makes features AI-callable (OpenAPI, MCP, actions).",
      },
      {
        q: "Why are the planes separate?",
        a: "Content ingestion and tool execution have different consumers, security models, and build steps.",
      },
    ],
    "concepts/knowledge-plane": [
      {
        q: "What does the Knowledge plane produce?",
        a: "llms.txt, llms-full.txt (with FAQ sections when questions exist), per-page .md and .ai.json routes, JSON-LD, and a semantic graph from MDX.",
      },
      {
        q: "What content formats are scanned?",
        a: "MDX and Markdown files matched by the content globs in ai-ready.config.mjs.",
      },
    ],
    "concepts/capability-plane": [
      {
        q: "What does the Capability plane produce?",
        a: "OpenAPI 3.1, tools.json, ai-plugin.json, MCP tools, and POST /api/actions/<name> endpoints.",
      },
      {
        q: "How do I define a callable feature?",
        a: "Use defineAction with Zod input/output schemas, then run next-ai-ready build to expose it to agents.",
      },
    ],
    "concepts/how-it-works": [
      {
        q: "What happens during next-ai-ready build?",
        a: "Load config, scan MDX, compile semantic nodes, load actions, assemble the graph, and write public/ plus .next-ai-ready/ artifacts.",
      },
      {
        q: "Is the build deterministic?",
        a: "Yes. Same source tree and config produce byte-identical graph and llms output, suitable for CI diffing.",
      },
    ],
    "guides/actions": [
      {
        q: "How do I expose an action to AI agents?",
        a: "Define it with defineAction, mark public or add auth, register in actions/index, and run build.",
      },
      {
        q: "What is whenToUse for?",
        a: "It tells agents when to invoke the action versus alternatives, improving tool selection quality.",
      },
    ],
    "guides/analytics": [
      {
        q: "How do I track AI bot traffic?",
        a: "Use registerAiHooks from next-ai-ready/hooks with onAiRequest for artifact fetches and onInvoke for action calls.",
      },
      {
        q: "Why split instrumentation.ts and instrumentation-node.ts?",
        a: "Next.js loads instrumentation on Edge; Node-only hooks must stay in a separate file dynamically imported on nodejs runtime.",
      },
    ],
    "guides/robots-txt": [
      {
        q: "Can I allow AI search crawlers while blocking training crawlers?",
        a: "Yes. Use a purpose-based aiBots policy that allows search and user access while disallowing training crawlers.",
      },
      {
        q: "Are OAI-SearchBot and GPTBot the same?",
        a: "No. OAI-SearchBot controls visibility in ChatGPT search, while GPTBot is used for content that may contribute to model training.",
      },
      {
        q: "Which Anthropic bots affect search visibility?",
        a: "Claude-SearchBot supports search indexing and Claude-User fetches pages at a user's direction; ClaudeBot is the model-training crawler.",
      },
      {
        q: "Do llms.txt comments in robots.txt make crawlers read llms.txt?",
        a: "No. They are human-readable pointers, not standardized robots.txt directives, and they do not guarantee discovery or citation.",
      },
      {
        q: "Does Google-Extended control normal Google Search indexing?",
        a: "No. Google-Extended controls certain Gemini training and grounding uses; it does not affect Google Search inclusion or ranking.",
      },
    ],
    "guides/mcp-integration": [
      {
        q: "How do MCP clients connect to my site?",
        a: "For 0.1.0-alpha.26, use Streamable HTTP at /api/mcp/mcp. For local stdio, install next-ai-ready@alpha and @modelcontextprotocol/sdk. Run pnpm exec next-ai-ready mcp from the project root containing the config created by init. Only HTTP needs mcp-handler.",
      },
      {
        q: "How do I secure MCP in production?",
        a: "Set NEXT_AI_READY_MCP_TOKEN and send Authorization: Bearer <token> on HTTP requests. This grants endpoint access. Verify user identity separately.",
      },
      {
        q: "Can an MCP server search my Next.js documentation?",
        a: "Yes. next-ai-ready exposes list_pages, search_pages, and get_page over the same pre-built SemanticGraph used for Markdown and llms.txt.",
      },
      {
        q: "Do I need a vector database for MCP page search?",
        a: "No. The default search is deterministic local lexical search over the build-time graph and requires no database, embeddings, or external API.",
      },
    ],
    "guides/i18n-ai-urls": [
      {
        q: "How do locale prefixes affect AI routes?",
        a: "Each recognized locale path becomes a separate route, and the graph adds locale metadata plus a routesByLocale index.",
      },
      {
        q: "Can MCP page tools filter by locale?",
        a: "Yes. search_pages accepts an optional locale filter; list_pages remains a locale-annotated global index.",
      },
      {
        q: "Should middleware redirect AI artifact URLs?",
        a: "No. Exclude paths with dots, /api, and _ai-ready from locale middleware so crawlers fetch artifacts without redirects.",
      },
    ],
    "guides/mdx-content": [
      {
        q: "How do I create an MDX content collection in Next.js?",
        a: "Initialize the Next.js integration, keep Markdown or MDX files in a source directory, match that directory with the content globs in ai-ready.config.*, and run next-ai-ready build.",
      },
      {
        q: "Does next-ai-ready replace my MDX renderer or content collection library?",
        a: "No. It reads the same source files to build machine-readable outputs while your existing Next.js, Fumadocs, Nextra, or MDX renderer continues to serve the human interface.",
      },
      {
        q: "Which MDX frontmatter fields should I add?",
        a: "Start with title and summary, then add updatedAt, author, tags, and questions when the page can support them.",
      },
      {
        q: "Does the content compiler call an LLM?",
        a: "No. File scanning, metadata extraction, chunking, and output generation are deterministic and run locally.",
      },
    ],
    "api-reference/config": [
      {
        q: "What is ai-ready.config.mjs?",
        a: "The central config for site metadata, content globs, actions path, llms curation, robots policy, and emit toggles.",
      },
      {
        q: "Can I use TypeScript for config?",
        a: "Yes. ai-ready.config.ts is supported via the bundled jiti runtime dependency; no separate install is needed.",
      },
    ],
    "api-reference/cli": [
      {
        q: "What CLI commands does next-ai-ready provide?",
        a: "init scaffolds a project; build compiles artifacts; doctor validates local wiring; audit verifies a deployed page; dev watches content; mcp runs stdio MCP.",
      },
      {
        q: "Which package provides the CLI binary?",
        a: "The next-ai-ready meta package. Use npx next-ai-ready or pnpm exec next-ai-ready.",
      },
    ],
    "api-reference/define-action": [
      {
        q: "What is defineAction?",
        a: "A helper to declare type-safe, Zod-validated actions that become OpenAPI operations and MCP tools.",
      },
      {
        q: "When should an action be public?",
        a: "Only when it is safe for unauthenticated agents. Otherwise use auth or keep it private.",
      },
    ],
    "api-reference/define-semantic": [
      {
        q: "What is the semantic export in MDX?",
        a: "An optional export or frontmatter block with summary, topics, questions, and entities for richer graph nodes.",
      },
      {
        q: "Do I need semantic metadata on every page?",
        a: "No, but pages with questions and topics produce better FAQ JSON-LD and llms.txt entries.",
      },
    ],
    "api-reference/with-ai-ready": [
      {
        q: "What does withAiReady() do in next.config?",
        a: "Wraps your Next config to add rewrites for AI routes and optional monorepo outputFileTracingRoot defaults.",
      },
      {
        q: "Can I disable automatic rewrites?",
        a: "Yes. Pass { rewrites: false } to mount AI routes manually under app/%5Fai-ready/.",
      },
    ],
    "decisions/adr-index": [
      {
        q: "What are ADRs in this project?",
        a: "Architecture Decision Records documenting why the framework chose specific designs over alternatives.",
      },
      {
        q: "Are ADRs normative for users?",
        a: "They explain intent and trade-offs; the API reference and doctor checks are the operational source of truth.",
      },
    ],
  },
  zh: {
    introduction: [
      {
        q: "什么是 next-ai-ready？",
        a: "为 Next.js App Router 从现有内容生成 llms.txt 和逐页 Markdown 的工具。OpenAPI、MCP 和可调用操作按需启用。",
      },
      {
        q: "next-ai-ready 和 SEO 有什么区别？",
        a: "SEO 帮助搜索引擎发现和理解页面。next-ai-ready 向兼容客户端提供机器可读的内容，并可以开放经过许可的操作。",
      },
      {
        q: "需要改动现有页面吗？",
        a: "不需要。框架在现有 App Router 之外增加 AI 路由与构建产物。",
      },
    ],
    installation: [
      {
        q: "安装 next-ai-ready 需要什么环境？",
        a: "Node.js 20+、Next.js 14.2+ App Router，以及用于 action 的 Zod v4；推荐 Next.js 15+。",
      },
      {
        q: "需要单独安装 @next-ai-ready/* 包吗？",
        a: "不需要。只安装 next-ai-ready 聚合包即可，已包含 handler 与 CLI。",
      },
      {
        q: "next-ai-ready init 会生成什么？",
        a: "默认生成 ai-ready.config 与 app/%5Fai-ready/ 下的知识平面路由；传入 --with-capabilities 后才会增加 Actions、MCP、OpenAPI 路由与 instrumentation。",
      },
    ],
    "guides/quickstart": [
      {
        q: "快速开始需要多久？",
        a: "预留约十分钟完成接入与验证；依赖下载和生产构建可能需要更长时间，具体取决于网络和项目情况。",
      },
      {
        q: "build 之后应能访问哪些端点？",
        a: "构建并启动应用后，检查 /llms.txt、/llms-full.txt 和示例对应的 /docs/quickstart.md；逐页响应应包含正确标题与正文，而不是 not_found 恢复文档。",
      },
      {
        q: "什么时候需要运行 next-ai-ready build？",
        a: "修改内容或配置后、部署前，确保 public/ 与 .next-ai-ready/ 产物最新。",
      },
    ],
    "getting-started/project-structure": [
      {
        q: "next-ai-ready 会在项目里添加哪些文件？",
        a: "默认生成 ai-ready.config 与 app/%5Fai-ready/ 下的知识平面路由；能力平面与 instrumentation 文件仅由 --with-capabilities 添加。",
      },
      {
        q: "语义图谱保存在哪里？",
        a: "next-ai-ready build 写入 .next-ai-ready/graph.json，运行时由 handler 与 JSON-LD 助手读取。",
      },
    ],
    "concepts/two-planes": [
      {
        q: "知识平面和能力平面分别是什么？",
        a: "知识平面让内容 AI 可读（llms.txt、Markdown、JSON-LD）；能力平面让功能 AI 可调用（OpenAPI、MCP、action）。",
      },
      {
        q: "为什么要分成两个平面？",
        a: "内容摄取与工具调用的消费者、安全模型和构建步骤不同，分离更清晰。",
      },
    ],
    "concepts/knowledge-plane": [
      {
        q: "知识平面产出什么？",
        a: "llms.txt、llms-full.txt（有 questions 时含 FAQ 块）、逐页 .md/.ai.json 路由、JSON-LD，以及由 MDX 编译的语义图谱。",
      },
      {
        q: "扫描哪些内容格式？",
        a: "ai-ready.config.mjs 中 content glob 匹配的 MDX 与 Markdown 文件。",
      },
    ],
    "concepts/capability-plane": [
      {
        q: "能力平面产出什么？",
        a: "OpenAPI 3.1、tools.json、ai-plugin.json、MCP 工具，以及 POST /api/actions/<name> 端点。",
      },
      {
        q: "如何定义可被调用的功能？",
        a: "用 defineAction 声明 Zod schema，再运行 next-ai-ready build 暴露给 Agent。",
      },
    ],
    "concepts/how-it-works": [
      {
        q: "next-ai-ready build 做了什么？",
        a: "加载配置、扫描 MDX、编译语义节点、加载 action、组装 graph，并写入 public/ 与 .next-ai-ready/。",
      },
      {
        q: "构建是确定性的吗？",
        a: "是。相同源码与配置会产生字节级一致的 graph 与 llms 输出，适合 CI diff。",
      },
    ],
    "guides/actions": [
      {
        q: "如何把 action 暴露给 AI Agent？",
        a: "用 defineAction 定义，设置 public 或 auth，在 actions/index 注册，然后 build。",
      },
      {
        q: "whenToUse 有什么用？",
        a: "告诉 Agent 何时应调用该 action，提升工具选择质量。",
      },
    ],
    "guides/analytics": [
      {
        q: "如何追踪 AI 爬虫访问？",
        a: "通过 next-ai-ready/hooks 的 registerAiHooks，用 onAiRequest 记录产物请求，onInvoke 记录 action 调用。",
      },
      {
        q: "为什么要拆分 instrumentation 文件？",
        a: "Next.js 在 Edge 也会加载 instrumentation；Node 专用 hooks 需在 nodejs 运行时动态 import。",
      },
    ],
    "guides/robots-txt": [
      {
        q: "可以允许 AI 搜索爬虫，同时阻止训练爬虫吗？",
        a: "可以。使用按用途分类的 aiBots 策略，允许 search 与 user，同时将 training 设为 disallow。",
      },
      {
        q: "OAI-SearchBot 和 GPTBot 是同一种爬虫吗？",
        a: "不是。OAI-SearchBot 决定内容能否进入 ChatGPT 搜索；GPTBot 用于可能参与模型训练的内容抓取。",
      },
      {
        q: "Anthropic 的哪些爬虫会影响搜索可见性？",
        a: "Claude-SearchBot 用于搜索索引，Claude-User 按用户要求读取页面，ClaudeBot 则是模型训练爬虫。",
      },
      {
        q: "robots.txt 中的 llms.txt 注释会让爬虫读取 llms.txt 吗？",
        a: "不会。它只是方便人类查看的提示，不是标准 robots.txt 指令，也不能保证发现或引用。",
      },
      {
        q: "Google-Extended 会控制普通 Google 搜索收录吗？",
        a: "不会。Google-Extended 控制部分 Gemini 训练与 grounding 用途，不影响 Google 搜索收录或排名。",
      },
    ],
    "guides/mcp-integration": [
      {
        q: "MCP 客户端如何连接我的站点？",
        a: "0.1.0-alpha.26 的网络连接请使用 Streamable HTTP，地址为 /api/mcp/mcp。本地 stdio 需安装 next-ai-ready@alpha 和 @modelcontextprotocol/sdk，在含有 init 生成配置的项目根目录运行 pnpm exec next-ai-ready mcp。只有 HTTP 需要 mcp-handler。",
      },
      {
        q: "生产环境如何保护 MCP？",
        a: "设置 NEXT_AI_READY_MCP_TOKEN，并在 HTTP 请求中发送 Authorization: Bearer <token>。此令牌授予端点访问权限，用户身份须另行验证。",
      },
      {
        q: "MCP Server 可以搜索 Next.js 文档吗？",
        a: "可以。next-ai-ready 通过同一个预构建 SemanticGraph 提供 list_pages、search_pages 和 get_page。",
      },
      {
        q: "MCP 页面搜索需要向量数据库吗？",
        a: "不需要。默认使用构建期图谱上的确定性本地词法搜索，不依赖数据库、Embedding 或外部 API。",
      },
    ],
    "guides/i18n-ai-urls": [
      {
        q: "locale 前缀如何影响 AI 路由？",
        a: "每个已识别的 locale 路径都是独立路由，graph 同时写入 locale 元数据和 routesByLocale 索引。",
      },
      {
        q: "MCP 页面工具可以按 locale 过滤吗？",
        a: "可以。search_pages 支持可选的 locale 过滤；list_pages 仍是带 locale 元数据的全站索引。",
      },
      {
        q: "middleware 应 redirect AI 产物 URL 吗？",
        a: "不应。matcher 需排除带点路径、/api、_ai-ready，避免爬虫被重定向。",
      },
    ],
    "guides/mdx-content": [
      {
        q: "如何在 Next.js 中创建 MDX 内容集合？",
        a: "先初始化 Next.js 接入，将 Markdown 或 MDX 源文件放在固定目录，用 ai-ready.config.* 的 content glob 匹配该目录，然后运行 next-ai-ready build。",
      },
      {
        q: "next-ai-ready 会替换现有 MDX 渲染器或内容集合工具吗？",
        a: "不会。它读取同一批源文件生成机器可读产物，现有 Next.js、Fumadocs、Nextra 或 MDX 渲染流程继续负责网页 UI。",
      },
      {
        q: "MDX frontmatter 应该包含哪些字段？",
        a: "先写 title 和 summary，再根据页面真实内容增加 updatedAt、author、tags 与 questions。",
      },
      {
        q: "内容编译过程会调用大模型吗？",
        a: "不会。文件扫描、元数据提取、分块和产物生成均在本地确定性执行。",
      },
    ],
    "api-reference/config": [
      {
        q: "ai-ready.config.mjs 是什么？",
        a: "全站配置：site 元数据、content glob、actions 路径、llms 分区、robots 策略与 emit 开关。",
      },
      {
        q: "可以用 TypeScript 写配置吗？",
        a: "可以。ai-ready.config.ts 通过随运行时依赖提供的 jiti 加载，无需单独安装。",
      },
    ],
    "api-reference/cli": [
      {
        q: "next-ai-ready 有哪些 CLI 命令？",
        a: "init 脚手架、build 编译产物、doctor 校验本地接线、audit 验证线上页面、dev 监听内容、mcp 启动 stdio 服务。",
      },
      {
        q: "CLI 来自哪个包？",
        a: "next-ai-ready 聚合包。使用 npx next-ai-ready 或 pnpm exec next-ai-ready。",
      },
    ],
    "api-reference/define-action": [
      {
        q: "defineAction 是什么？",
        a: "声明带 Zod 校验的类型安全 action，并生成 OpenAPI 操作与 MCP 工具。",
      },
      {
        q: "何时应设为 public action？",
        a: "仅当对未认证 Agent 也安全时。否则使用 auth 或保持私有。",
      },
    ],
    "api-reference/define-semantic": [
      {
        q: "MDX 中的 semantic 是什么？",
        a: "可选 export 或 frontmatter，包含 summary、topics、questions、entities，用于丰富图谱节点。",
      },
      {
        q: "每页都必须写 semantic 吗？",
        a: "不必须，但有 questions 与 topics 的页面会产生更好的 FAQ JSON-LD 与 llms 条目。",
      },
    ],
    "api-reference/with-ai-ready": [
      {
        q: "withAiReady() 在 next.config 里做什么？",
        a: "包装 Next 配置，添加 AI 路由 rewrite，以及可选的 monorepo outputFileTracingRoot 默认值。",
      },
      {
        q: "可以关闭自动 rewrite 吗？",
        a: "可以。传入 { rewrites: false }，手动在 app/%5Fai-ready/ 挂载路由。",
      },
    ],
    "decisions/adr-index": [
      {
        q: "本项目中的 ADR 是什么？",
        a: "架构决策记录，说明框架为何选择某种设计而非替代方案。",
      },
      {
        q: "ADR 对用户是强制规范吗？",
        a: "ADR 解释意图与权衡；API 参考与 doctor 检查才是运行时的权威来源。",
      },
    ],
  },
};
