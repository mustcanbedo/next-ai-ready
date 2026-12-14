const zh = {
  nav: {
    docs: "文档",
    quickstart: "快速开始",
    api: "API",
    support: "支持",
    github: "GitHub",
  },
  hero: {
    title: "让 AI Agent 用得上你的网站",
    subtitle:
      "用 Luvattu 的开源 SDK next-ai-ready 接入一项只读任务，比如搜索商品，再核对 AI Agent 拿到的商品和价格。",
    checkWebsite: "检查我的网站",
    installSkill: "安装 Skill",
  },
  demo: {
    title: "验证一次商品搜索",
    description: "构建本地演示商店，验证 HTTP Action 和 MCP 工具是否返回相同的商品与价格。",
    anchor: "运行本地演示",
    link: "运行本地演示",
    terminal: "构建演示后运行",
    expected: "脚本会搜索 merch，预期看到 catalog.search.v1 PASS，以及 mug（18 美元）和 stickers（9 美元）。",
    pilot: "Best of JS PR #568",
    pilotStatus: "我方已在本地验证，等待维护者独立复跑。",
  },
  verification: {
    label: "第三方工具基线",
    score: "100/100",
    title: "Vercel Agent Readability",
    description:
      "生产文档站于 2026 年 8 月 1 日使用固定版本的开源 CLI v0.5.0，通过全部 25 项检查。",
    evidence: "查看机器可读原始结果",
    workflow: "查看定期审计",
    disclaimer: "该分数仅衡量技术可读性，不保证排名、收录或引用。",
  },
  proof: {
    label: "线上生产证据",
    title: "这个文档站正在使用 next-ai-ready",
    description:
      "直接检查当前生产部署提供的真实产物。普通网页、AI 可读内容和 Agent 能力均来自同一个仓库。",
    source: "查看生产站源码",
    help: "申请免费接入协助",
    capacity: "首批开放 5 个接入名额",
    items: [
      { href: "/llms.txt", label: "内容发现", value: "/llms.txt" },
      { href: "/zh/docs/installation.md", label: "页面 Markdown", value: "/:page.md" },
      { href: "/openapi.json", label: "能力描述", value: "/openapi.json" },
      { href: "/tools.json", label: "工具清单", value: "/tools.json" },
    ],
  },
  features: {
    heading: "为 Next.js 站点建立 AI 可读基础",
    subheading: "现有 Next.js 应用自动获得完整的 AI 接口 —— 发现、检索、工具调用。",
    items: [
      {
        title: "AI 内容发现",
        description:
          "通过 llms.txt、逐页 Markdown 和结构化元数据，为 AI 消费者提供清晰的发现与读取路径。",
        icon: "search",
      },
      {
        title: "Agent 工具调用",
        description:
          "使用类型安全的 Schema 定义并显式暴露 Action；兼容的 Agent 可在你的鉴权策略下调用。",
        icon: "zap",
      },
      {
        title: "语义图谱",
        description:
          "MDX 页面编译为丰富的知识图谱，AI 系统获取摘要、主题、问答对和语义关系。",
        icon: "network",
      },
      {
        title: "MCP 协议",
        description:
          "一等公民的 MCP 服务器支持。Claude Desktop、Cursor 及任何 MCP 客户端可直连你的站点。",
        icon: "plug",
      },
      {
        title: "零锁定",
        description:
          "仅使用开放标准 —— OpenAPI、JSON-LD、llms.txt、MCP。兼容任何 AI 提供商。MIT 许可。",
        icon: "unlock",
      },
      {
        title: "开发者体验",
        description:
          "init、build、doctor CLI。类型安全配置。CI 友好检查。开发时热更新。适用于任何 Next.js 应用。",
        icon: "terminal",
      },
    ],
  },
  planes: {
    knowledge: {
      label: "知识平面",
      title: "AI 可以阅读你的内容",
      description:
        "MDX 页面编译为语义图谱，AI 搜索引擎通过 llms.txt、Markdown 和 JSON-LD 获取结构化、可引用的内容。",
    },
    capability: {
      label: "能力平面",
      title: "AI 可以调用你的功能",
      description:
        "使用 Zod Schema 定义 Action，自动生成 OpenAPI 端点、MCP 工具和 tools.json —— 一次定义，多处暴露。",
    },
  },
  artifacts: {
    heading: "自动生成的产出物",
    items: [
      { path: "/llms.txt", label: "LLM 站点索引" },
      { path: "/openapi.json", label: "OpenAPI 3.1 规范" },
      { path: "/api/mcp", label: "MCP 服务器" },
      { path: "/<page>.md", label: "逐页 Markdown" },
      { path: "/tools.json", label: "工具清单" },
      { path: "JSON-LD", label: "结构化数据" },
    ],
  },
  guides: {
    heading: "Next.js 实战指南",
    subheading: "从可落地的标准和集成开始，让搜索引擎、AI 系统与 Agent 更容易发现生产环境中的 Next.js 站点。",
    items: [
      {
        href: "/zh/docs/guides/nextjs-llms-txt",
        title: "为 Next.js 添加 llms.txt",
        description: "无需重写 UI，生成有用的 llms.txt 索引与逐页 Markdown。",
      },
      {
        href: "/zh/docs/guides/mcp-integration",
        title: "连接 MCP 客户端",
        description: "通过生产级 MCP 端点暴露可搜索内容与经过许可的工具。",
      },
      {
        href: "/zh/docs/guides/robots-txt",
        title: "为 AI 爬虫配置 robots.txt",
        description: "在保留搜索引擎抓取能力的同时，为 AI 消费者声明明确策略。",
      },
      {
        href: "/zh/docs/guides/mdx-content",
        title: "建立 MDX 内容集合",
        description: "将本地 MDX 文件映射为路由、元数据、llms.txt 与逐页 Markdown。",
      },
    ],
  },
  cta: {
    title: "安装 Next.js SDK",
    subtitle: "先添加 llms.txt 和逐页 Markdown，需要时再开启 Action 和 MCP。",
    button: "开始安装并验证",
    badge: "alpha.25 候选版本 · 可用版本以 npm dist-tags 为准",
  },
  footer: {
    license: "MIT 许可证",
    builtWith: "Luvattu · 基于 Next.js 构建",
  },
  docs: {
    sidebar: {
      "getting-started": "快速上手",
      concepts: "核心概念",
      guides: "指南",
      "api-reference": "API 参考",
      decisions: "架构决策",
    },
  },
};

export default zh;
