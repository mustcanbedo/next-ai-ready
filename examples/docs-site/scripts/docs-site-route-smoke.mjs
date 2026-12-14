#!/usr/bin/env node

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import { assertBreadcrumbTrail, assertIndexableHtml, collectSeoReferences } from "./seo-references.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HOST = "127.0.0.1";
const PORT = Number(process.env.DOCS_SITE_SMOKE_PORT ?? 3100);
const ORIGIN = `http://${HOST}:${PORT}`;
const AGENT_APP_ORIGIN = process.env.NEXT_PUBLIC_AGENT_APP_ORIGIN || "https://luvattu.com";
const agentPreviewQuery = process.env.NEXT_PUBLIC_AGENT_APP_QA === "1" ? "?qa=1" : "";
const START_TIMEOUT_MS = 30_000;
const NEXT_BIN = join(ROOT, "node_modules/next/dist/bin/next");
const MCP_TOKEN = "next-ai-ready-docs-site-smoke-token";

const server = spawn(
  process.execPath,
  [NEXT_BIN, "start", "--hostname", HOST, "--port", String(PORT)],
  {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "production", NEXT_AI_READY_MCP_TOKEN: MCP_TOKEN },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let output = "";
server.stdout.on("data", (chunk) => {
  output += chunk;
});
server.stderr.on("data", (chunk) => {
  output += chunk;
});

function fail(message) {
  throw new Error(`${message}\n\nNext.js output:\n${output.trim()}`);
}

async function waitForServer() {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) fail(`Next.js exited with code ${server.exitCode}`);
    try {
      const response = await fetch(`${ORIGIN}/en`, { redirect: "manual" });
      if (response.status === 200) return;
    } catch {
      // The socket is expected to fail while Next.js is starting.
    }
    await delay(250);
  }
  fail(`Next.js did not become ready within ${START_TIMEOUT_MS}ms`);
}

async function expectResponse(
  path,
  { contentType, excludes, headerIncludes = {}, includes, requestHeaders, status = 200 },
) {
  const response = await fetch(`${ORIGIN}${path}`, {
    headers: requestHeaders,
    redirect: "manual",
  });
  const body = await response.text();

  if (response.status !== status) {
    fail(`${path}: expected ${status}, received ${response.status}`);
  }
  if (contentType && !response.headers.get("content-type")?.includes(contentType)) {
    fail(`${path}: expected content-type containing ${contentType}`);
  }
  const expectedBodyParts = Array.isArray(includes) ? includes : includes ? [includes] : [];
  for (const expected of expectedBodyParts) {
    if (!body.includes(expected)) {
      fail(`${path}: response body is missing ${JSON.stringify(expected)}`);
    }
  }
  const excludedBodyParts = Array.isArray(excludes) ? excludes : excludes ? [excludes] : [];
  for (const excluded of excludedBodyParts) {
    if (body.includes(excluded)) {
      fail(`${path}: response body unexpectedly includes ${JSON.stringify(excluded)}`);
    }
  }
  for (const [name, expected] of Object.entries(headerIncludes)) {
    if (!response.headers.get(name)?.includes(expected)) {
      fail(`${path}: expected ${name} header containing ${JSON.stringify(expected)}`);
    }
  }

  console.log(`  ok ${path} (${response.status})`);
  return body;
}

function expectInstallationLead(path, html, markdown, copyLabel) {
  const command = "npx --yes skills@1.10.1 add https://nextaiready.com/downloads/next-ai-ready-skill.tar.gz --skill next-ai-ready --agent codex claude-code --copy --yes";
  const lead = html.indexOf('class="code-frame code-frame--lead"');
  const order = ['class="doc-summary"', 'class="code-frame code-frame--lead"', 'class="doc-meta"', 'class="mobile-toc"'];
  if (order.some((marker, index) => html.indexOf(marker) <= (index ? html.indexOf(order[index - 1]) : -1))) {
    fail(`${path}: the summary, installation command, metadata and mobile contents are out of order`);
  }
  const figure = html.slice(lead, html.indexOf("</figure>", lead));
  const code = figure.match(/<code>(.*?)<\/code>/s)?.[1].replace(/<[^>]+>/g, "").trim();
  if (!figure.includes(`aria-label="${copyLabel}"`) || code !== command ||
      !markdown.includes(`\`\`\`bash\n${command}\n\`\`\``)) {
    fail(`${path}: HTML and Markdown must contain the same install command with a localized copy action in HTML`);
  }
}

async function expectNextraScreenshots(path) {
  const html = await expectResponse(path, { contentType: "text/html" });
  const images = [];
  const paragraphs = [];
  const listItems = [];
  const textContent = (node) => node.value ?? (node.childNodes ?? []).map(textContent).join("");
  function visit(node) {
    if (node.tagName === "img") {
      images.push(Object.fromEntries(node.attrs.map(({ name, value }) => [name, value])));
    }
    if (node.tagName === "p") paragraphs.push(textContent(node));
    if (node.tagName === "li") listItems.push(textContent(node));
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(html));

  const chinese = path.startsWith("/zh/");
  const paragraphContinuation = chinese ? "也不是 外部采用" : "It is not an independent installation";
  const listContinuation = chinese ? "本例通过 prebuild 调用" : "This fixture's prebuild invokes";
  if (!paragraphs.some((text) => text.includes(paragraphContinuation)) ||
      !listItems.some((text) => text.includes(listContinuation))) {
    fail(`${path}: Markdown soft line breaks must stay inside their paragraph or list item`);
  }

  for (const name of ["html", "config"]) {
    const image = images.find(({ src }) => {
      const url = new URL(src, ORIGIN);
      return (url.searchParams.get("url") ?? url.pathname).startsWith(`/_next/static/media/${name}.`);
    });
    if (!image?.alt || image.width !== "1280" || image.height !== "720") {
      fail(`${path}: ${name} screenshot must have alt text and intrinsic dimensions`);
    }
    const response = await fetch(new URL(image.src, ORIGIN));
    if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("image/")) {
      fail(`${path}: optimized ${name} screenshot did not load`);
    }
  }
  console.log(`  ok ${path} (two rendered screenshots)`);
}

async function expectScreenshotAsset(path) {
  const response = await fetch(`${ORIGIN}${path}`, { redirect: "manual" });
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (response.status !== 200 || !response.headers.get("content-type")?.includes("image/jpeg") ||
      bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length < 1000) {
    fail(`${path}: expected a nonempty JPEG screenshot`);
  }
  console.log(`  ok ${path} (JPEG)`);
}

async function callMcp(id, method, params) {
  const response = await fetch(`${ORIGIN}/api/mcp/mcp`, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${MCP_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const body = await response.text();
  if (response.status !== 200 || body.includes('"isError":true')) {
    fail(`MCP ${method}: expected success, received ${response.status}: ${body}`);
  }
  return body;
}

async function callAction(name, input) {
  const response = await fetch(`${ORIGIN}/api/actions/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await response.json();
  if (response.status !== 200 || body.ok !== true) {
    fail(`Action ${name}: expected success, received ${response.status}: ${JSON.stringify(body)}`);
  }
  return body.data;
}

function assertDocPresentation(html, page) {
  let header;
  let metadata;
  const orderedLists = [];
  const textContent = (node) => node.value ?? (node.childNodes ?? []).map(textContent).join("");
  function visit(node) {
    if (node.tagName === "article") {
      header = node.childNodes.find((child) => child.tagName === "header");
    }
    if (node.attrs?.some(({ name, value }) => name === "class" && value === "doc-meta")) metadata = node;
    if (node.tagName === "ol") orderedLists.push(node);
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(html));
  if (!header) fail(`${page.route}: missing documentation header`);
  if (!metadata) fail(`${page.route}: missing documentation metadata`);

  const times = [];
  function collectTimes(node) {
    if (node.tagName === "time") times.push(node);
    for (const child of node.childNodes ?? []) collectTimes(child);
  }
  collectTimes(metadata);
  const expectedDate = page.updatedAt?.slice(0, 10);
  if (times.length !== (expectedDate ? 1 : 0) || (expectedDate && (
    times[0].attrs.find(({ name }) => name === "datetime")?.value !== expectedDate ||
    textContent(times[0]) !== expectedDate
  ))) {
    fail(`${page.route}: visible date must match maintained content, not build time`);
  }
  if (page.author?.name && !textContent(metadata).includes(page.author.name)) {
    fail(`${page.route}: visible author must match the content source`);
  }
  if (page.route.endsWith("/guides/mdx-content")) {
    const items = orderedLists[0]?.childNodes.filter((node) => node.tagName === "li");
    if (items?.length !== 4 || !textContent(items[0]).includes(".mdx") ||
        !textContent(items[3]).includes("next-ai-ready build")) {
      fail(`${page.route}: the four-step workflow must remain a readable ordered list`);
    }
  }
}

async function expectSeoReferences() {
  const graph = JSON.parse(await readFile(join(ROOT, ".next-ai-ready/graph.json"), "utf8"));
  const pages = Object.values(graph.nodes).filter((node) => node.kind === "page");
  const siteUrl = new URL(graph.site.baseUrl);
  const references = new Map();
  const targets = new Map();

  for (const page of pages) {
    const response = await fetch(`${ORIGIN}${page.route}`, { redirect: "manual" });
    const html = await response.text();
    const refs = collectSeoReferences(html, new URL(page.route, siteUrl));
    try {
      assertIndexableHtml(response, refs);
    } catch (error) {
      fail(`SEO ${page.route}: ${error.message}`);
    }
    references.set(page.route, refs);
    if (page.route.includes("/docs/") && refs.breadcrumbs.length !== 1) {
      fail(`SEO ${page.route}: expected one BreadcrumbList`);
    }
    if (page.route.includes("/docs/")) assertDocPresentation(html, page);
    const ancestorUrls = new Set(pages
      .filter((candidate) => candidate.route === "/" || candidate.route === page.route || page.route.startsWith(`${candidate.route}/`))
      .map((candidate) => new URL(candidate.citeUrl).href));
    ancestorUrls.add(siteUrl.href);
    for (const breadcrumb of refs.breadcrumbs) {
      const items = breadcrumb.itemListElement;
      try {
        assertBreadcrumbTrail(items, page.citeUrl, ancestorUrls);
      } catch (error) {
        fail(`SEO ${page.route}: ${error.message}`);
      }
      refs.links.push(...items.map((item) => new URL(item.item)));
    }
    for (const target of refs.links) {
      if (target.origin !== siteUrl.origin) continue;
      if (target.pathname.startsWith("/docs/")) {
        fail(`SEO ${page.route}: internal documentation link loses locale: ${target.href}`);
      }
      targets.set(`${target.pathname}${target.search}`, target);
    }
  }

  for (const [path, target] of targets) {
    if (references.has(target.pathname)) continue;
    const response = await fetch(`${ORIGIN}${path}`, { headers: { accept: "text/html" } });
    if (response.status !== 200 || response.headers.get("x-robots-tag")?.includes("noindex")) {
      fail(`SEO internal target ${path}: expected a real page or artifact, received ${response.status}`);
    }
    if (response.headers.get("content-type")?.includes("text/html")) {
      references.set(target.pathname, collectSeoReferences(await response.text(), target));
    }
  }

  for (const [route, refs] of references) {
    for (const target of refs.links) {
      if (target.origin !== siteUrl.origin || !target.hash) continue;
      const targetRefs = references.get(target.pathname);
      if (targetRefs && !targetRefs.ids.has(decodeURIComponent(target.hash.slice(1)))) {
        fail(`SEO ${route}: internal link has a missing fragment: ${target.href}`);
      }
    }
  }
  console.log(`  ok SEO breadcrumbs, locale links and fragments across ${pages.length} content pages`);
  console.log("  ok maintained dates, authors and bilingual MDX tutorial steps");
  return pages;
}

async function main() {
  console.log(`[docs-site-route-smoke] starting ${ORIGIN}`);
  await waitForServer();
  const pages = await expectSeoReferences();

  await expectResponse("/llms.txt", {
    contentType: "text/plain",
    includes: "# Luvattu",
  });
  await expectResponse("/sitemap.md", {
    contentType: "text/markdown",
    includes: "# Luvattu Sitemap",
  });
  const sitemap = await expectResponse("/sitemap.xml", {
    contentType: "application/xml",
    includes: [
      'hreflang="zh" href="https://nextaiready.com/zh/docs/guides/mcp-integration"',
      "<loc>https://nextaiready.com/en/docs/support</loc>",
      'hreflang="zh" href="https://nextaiready.com/zh/docs/support"',
    ],
    excludes: ["/llms.txt", "/llms-full.txt", "/openapi.json", "/tools.json"],
  });
  const entries = sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? [];
  const expectedReleaseVersion = "0.1.0-alpha.25";
  for (const locale of ["en", "zh"]) {
    for (const slug of ["installation", "guides/mcp-integration", "guides/agent-task"]) {
      const route = `/${locale}/docs/${slug}`;
      const page = pages.find((item) => item.route === route);
      if (!page?.updatedAt) fail(`${route}: missing update date in the content graph`);
      const entry = entries.find((item) => item.includes(`<loc>${page.citeUrl}</loc>`));
      const lastmod = new Date(page.updatedAt).toISOString();
      if (!entry?.includes(`<lastmod>${lastmod}</lastmod>`)) {
        fail(`${route}: expected sitemap lastmod ${lastmod}`);
      }
    }
    await expectResponse(`/${locale}/docs/installation.md`, {
      contentType: "text/markdown",
      includes: [expectedReleaseVersion, "pnpm add next-ai-ready@alpha", "npm create next-ai-ready@alpha"],
    });
    await expectResponse(`/${locale}/docs/guides/mcp-integration.md`, {
      contentType: "text/markdown",
      includes: ["https://your-site.com/api/mcp/mcp", "pnpm add next-ai-ready@alpha"],
    });
  }
  await expectResponse("/_ai-ready/llms-txt", {
    contentType: "text/plain",
    includes: "# Luvattu",
  });
  await expectResponse("/en.md", {
    contentType: "text/markdown",
    headerIncludes: {
      link: '<https://nextaiready.com/en>; rel="canonical"',
    },
    includes: "# Luvattu",
  });
  await expectResponse("/zh.md", {
    contentType: "text/markdown",
    includes: "# Luvattu",
  });
  await expectResponse("/en", {
    contentType: "text/html",
    includes: [
      'property="og:site_name" content="Luvattu"',
      'aria-label="Luvattu"',
      'href="https://github.com/mustcanbedo/next-ai-ready"',
      'content="Make your website usable by AI agents. Install the Skill, verify a local MCP task, and add llms.txt and Markdown to Next.js."',
      'property="og:image"',
      'name="twitter:image"',
      `href="${new URL("/agent" + agentPreviewQuery, AGENT_APP_ORIGIN).href}"`,
      'href="/en/docs/guides/agent-task"',
      "Install the Skill",
      'href="/en/docs/guides/nextjs-llms-txt"',
      'href="/en/docs/guides/mdx-content"',
      "Add llms.txt to Next.js",
      "Build an MDX content collection",
      "Install and verify",
    ],
  });
  await expectResponse("/zh", {
    contentType: "text/html",
    includes: [
      'property="og:site_name" content="Luvattu"',
      'aria-label="Luvattu"',
      'href="https://github.com/mustcanbedo/next-ai-ready"',
      'content="让 AI Agent 用得上你的网站。安装 Skill，验证本地 MCP 任务，并为 Next.js 添加 llms.txt 和 Markdown。"',
      '<link rel="canonical" href="https://nextaiready.com/zh"',
      `href="${new URL("/zh/agent" + agentPreviewQuery, AGENT_APP_ORIGIN).href}"`,
      'href="/zh/docs/guides/agent-task"',
      "安装 Skill",
      'href="/zh/docs/guides/nextjs-llms-txt"',
      'href="/zh/docs/guides/mdx-content"',
      "为 Next.js 添加 llms.txt",
      "建立 MDX 内容集合",
      "开始安装并验证",
    ],
  });
  await expectResponse("/en", {
    contentType: "text/markdown",
    includes: "# Luvattu",
    requestHeaders: { accept: "text/markdown" },
  });
  await expectResponse("/en", {
    contentType: "text/markdown",
    includes: "# Luvattu",
    requestHeaders: { "user-agent": "Vercel-Agent/1.0" },
  });
  const checksums = await expectResponse("/downloads/SHA256SUMS.txt", { contentType: "text/plain" });
  for (const name of ["next-ai-ready-skill.tar.gz", "next-ai-ready-catalog-demo.tar.gz"]) {
    const response = await fetch(`${ORIGIN}/downloads/${name}`, { redirect: "error" });
    if (!response.ok) fail(`${name}: HTTP ${response.status}`);
    const digest = createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
    if (!checksums.split(/\r?\n/).includes(`${digest}  ${name}`)) fail(`${name}: SHA-256 mismatch`);
  }
  for (const [locale, title, demoAnchor, copyLabel] of [
    ["en", "Install the Skill and verify an agent task", "run-the-local-demo", "Copy command"],
    ["zh", "安装 Skill 并验证一项 Agent 任务", "运行本地演示", "复制命令"],
  ]) {
    const path = `/${locale}/docs/guides/agent-task`;
    const html = await expectResponse(path, {
      contentType: "text/html",
      includes: [
        title,
        `id="${demoAnchor}"`,
        'href="/downloads/next-ai-ready-skill.tar.gz"',
        'href="/downloads/next-ai-ready-catalog-demo.tar.gz"',
        'href="https://github.com/bestofjs/bestofjs/pull/568"',
        `href="${new URL((locale === "zh" ? "/zh/agent" : "/agent") + agentPreviewQuery, AGENT_APP_ORIGIN).href}"`,
      ],
    });
    const markdown = await expectResponse(`${path}.md`, {
      contentType: "text/markdown",
      headerIncludes: { link: `<https://nextaiready.com${path}>; rel="canonical"` },
      includes: [`# ${title}`, "corepack pnpm verify:agent-task", "catalog.search.v1 PASS"],
    });
    expectInstallationLead(path, html, markdown, copyLabel);
  }
  await expectResponse("/en/docs/introduction.md", {
    contentType: "text/markdown",
    headerIncludes: {
      link: '<https://nextaiready.com/en/docs/introduction>; rel="canonical"',
    },
    includes: [
      "# Introduction",
      "[Add llms.txt to a Next.js site](/en/docs/guides/nextjs-llms-txt)",
    ],
  });
  await expectResponse("/zh/docs/introduction.md", {
    contentType: "text/markdown",
    includes: "# ",
  });
  await expectResponse("/en/docs/support", {
    contentType: "text/html",
    includes: [
      "Support and services",
      "Fixed-scope diagnostic",
      "USD 299",
      ">khuangnanyeji0113@gmail.com</a>",
      'aria-label="Copy email"',
    ],
  });
  await expectResponse("/en/docs/support.md", {
    contentType: "text/markdown",
    includes: ["# Support next-ai-ready", "## Evidence boundary", "[khuangnanyeji0113@gmail.com](mailto:"],
  });
  await expectResponse("/zh/docs/support", {
    contentType: "text/html",
    includes: ["支持与服务", "固定范围诊断", "299 美元起", ">khuangnanyeji0113@gmail.com</a>", 'aria-label="复制邮箱"'],
  });
  await expectResponse("/zh/docs/support.md", {
    contentType: "text/markdown",
    includes: ["# 支持 next-ai-ready", "## 证据边界", "[khuangnanyeji0113@gmail.com](mailto:"],
  });
  await expectResponse("/en/docs/guides/nextjs-llms-txt", {
    contentType: "text/html",
    includes: [
      "Add llms.txt and Markdown endpoints to Next.js App Router",
      'id="compare-the-tools-before-installing"',
      'id="see-a-production-example"',
      'href="https://www.fumadocs.dev/docs/integrations/llms"',
      'href="https://github.com/garmeeh/next-seo#readme"',
      'href="./mdx-content"',
    ],
  });
  await expectResponse("/zh/docs/guides/nextjs-llms-txt", {
    contentType: "text/html",
    includes: [
      'id="安装前先比较工具职责"',
      'id="查看生产案例"',
      'href="https://www.fumadocs.dev/docs/integrations/llms"',
      'href="./mdx-content"',
    ],
  });
  await expectResponse("/en/docs/guides/nextjs-llms-txt.md", {
    contentType: "text/markdown",
    includes: [
      "# Add llms.txt and Markdown endpoints to Next.js App Router",
      "### Inspect the implementation evidence",
      "page=/en/docs/guides/nextjs-llms-txt",
      "## Compare the tools before installing",
      "### Keep one owner per output",
      "[Fumadocs' native LLM integration](https://www.fumadocs.dev/docs/integrations/llms)",
      "[Production route smoke checks](https://github.com/mustcanbedo/next-ai-ready/blob/main/examples/docs-site/scripts/docs-site-route-smoke.mjs)",
      "[MDX content collection guide](./mdx-content)",
      "### A Markdown endpoint returns HTML",
      "### A page returns 200 but is missing",
      'document_status: "not_found"',
    ],
  });
  await expectResponse("/zh/docs/guides/nextjs-llms-txt.md", {
    contentType: "text/markdown",
    includes: [
      "# 为 Next.js App Router 添加 llms.txt 与 Markdown 端点",
      "### 检查实现证据",
      "page=/zh/docs/guides/nextjs-llms-txt",
      "## 安装前先比较工具职责",
      "### 每种输出只保留一个负责人",
      "[Fumadocs 自带的 LLM 集成](https://www.fumadocs.dev/docs/integrations/llms)",
      "[MDX 内容集合指南](./mdx-content)",
      "### Markdown 端点返回 HTML",
      "### 返回 200 但页面实际缺失",
      'document_status: "not_found"',
    ],
  });
  await expectResponse("/en/docs/installation.md", {
    contentType: "text/markdown",
    includes:
      "[Next.js App Router llms.txt walkthrough](./guides/nextjs-llms-txt)",
  });
  await expectResponse("/zh/docs/api-reference/cli.md", {
    contentType: "text/markdown",
    includes:
      "[Next.js App Router llms.txt 实战教程](../guides/nextjs-llms-txt)",
  });
  await expectResponse("/en/docs/guides/mcp-integration", {
    contentType: "text/html",
    includes: "How to add an MCP server to Next.js App Router",
  });
  await expectResponse("/zh/docs/guides/robots-txt", {
    contentType: "text/html",
    includes: "在 Next.js 中分别配置 AI 搜索与训练爬虫",
  });
  for (const [locale, install, fixture, troubleshooting, verification] of [
    ["en", "1-install-and-initialize", "executable-reference", "nextra-4-6-1-and-zod-4-4-compatibility", "verify-html-and-markdown-for-the-same-page"],
    ["zh", "1-安装并初始化", "可执行参考实现", "nextra-4-6-1-与-zod-4-4-兼容说明", "验证同一页面的-html-和-markdown"],
  ]) {
    const installHeading = `<h2 id="${install}">`;
    const fixtureHeading = `<h2 id="${fixture}">`;
    const html = await expectResponse(`/${locale}/docs/guides/nextra-ai-ready`, {
      contentType: "text/html",
      includes: [installHeading, fixtureHeading, `<h3 id="${troubleshooting}">`, `<h3 id="${verification}">`],
    });
    if (html.indexOf(installHeading) > html.indexOf(fixtureHeading)) {
      fail(`${locale} Nextra setup must precede the runnable fixture`);
    }
    const index = JSON.parse(await expectResponse(`/${locale}/search-index.json`, {
      contentType: "application/json",
      headerIncludes: { "x-robots-tag": "noindex" },
    }));
    if (!index["guides/nextra-ai-ready"]?.some(({ heading, text }) => heading?.id === troubleshooting && text.includes("4.4.x"))) {
      fail(`${locale} search index must link to the Nextra troubleshooting heading with its prose`);
    }
  }
  await expectNextraScreenshots("/en/docs/guides/nextra-ai-ready");
  await expectNextraScreenshots("/zh/docs/guides/nextra-ai-ready");
  await expectScreenshotAsset("/guides/nextra/html.jpg");
  await expectScreenshotAsset("/guides/nextra/config.jpg");
  await expectResponse("/en/docs/guides/nextra-ai-ready.md", {
    contentType: "text/markdown",
    includes: [
      "# Nextra llms.txt and Markdown endpoint setup",
      "curl -fsS -i -H 'Accept: text/html' https://docs.example.com/getting-started",
      "curl -fsS -i https://docs.example.com/getting-started.md",
      "[Next.js App Router llms.txt walkthrough](./nextjs-llms-txt)",
      "](/guides/nextra/html.jpg)",
      "](/guides/nextra/config.jpg)",
    ],
  });
  await expectResponse("/zh/docs/guides/nextra-ai-ready.md", {
    contentType: "text/markdown",
    includes: [
      "# 为 Nextra 4 添加 llms.txt 与 Markdown 端点",
      "curl -fsS -i -H 'Accept: text/html' https://docs.example.com/getting-started",
      "curl -fsS -i https://docs.example.com/getting-started.md",
      "](/guides/nextra/html.jpg)",
      "](/guides/nextra/config.jpg)",
    ],
  });
  for (const [locale, heading, boundary, selectionAnchor] of [
    ["en", "Add llms.txt and Markdown endpoints to Fumadocs", "Choose native Fumadocs or next-ai-ready", "compare-the-tools-before-installing"],
    ["zh", "为 Fumadocs 添加 llms.txt 与 Markdown 端点", "选择原生 Fumadocs 还是 next-ai-ready", "安装前先比较工具职责"],
  ]) {
    await expectResponse(`/${locale}/docs/guides/fumadocs-ai-ready`, {
      contentType: "text/html",
      includes: [heading, boundary, "https://www.fumadocs.dev/docs/integrations/llms", `href="./nextjs-llms-txt#${selectionAnchor}"`],
      excludes: locale === "en" ? "Fumadocs search serves people inside the documentation UI." : "Fumadocs 搜索服务于文档界面中的人类用户",
    });
    await expectResponse(`/${locale}/docs/guides/fumadocs-ai-ready.md`, {
      contentType: "text/markdown",
      includes: [
        `# ${heading}`,
        boundary,
        `./nextjs-llms-txt#${selectionAnchor}`,
        "npx @fumadocs/cli feature llms",
        "npx @fumadocs/cli feature mcp",
        "withAiReady({ agentReadable: true })(withMDX(nextConfig))",
        'document_status: "not_found"',
      ],
    });
  }
  await expectResponse("/en/docs/guides/mdx-content", {
    contentType: "text/html",
    includes: ["Next.js MDX content collections for AI-readable docs", 'href="./nextjs-llms-txt"'],
  });
  await expectResponse("/zh/docs/guides/mdx-content", {
    contentType: "text/html",
    includes: ["用 Next.js MDX 内容集合生成 AI 可读文档", 'href="./nextjs-llms-txt"'],
  });
  await expectResponse("/en/docs/guides/mdx-content.md", {
    contentType: "text/markdown",
    includes: [
      "# Next.js MDX content collections for AI-readable docs",
      "[Next.js llms.txt walkthrough](./nextjs-llms-txt)",
      "### The collection is empty",
      "### Production output contains local URLs",
      "curl -i https://docs.example.com/docs/installation.md",
    ],
  });
  await expectResponse("/zh/docs/guides/mdx-content.md", {
    contentType: "text/markdown",
    includes: [
      "# 用 Next.js MDX 内容集合生成 AI 可读文档",
      "[Next.js llms.txt 实战教程](./nextjs-llms-txt)",
      "### 内容集合为空",
      "### 生产产物出现本地 URL",
      "curl -i https://docs.example.com/docs/installation.md",
    ],
  });
  await expectResponse("/en/docs/introduction.ai.json", {
    contentType: "application/json",
    includes: '"route": "/en/docs/introduction"',
  });
  await expectResponse("/en/docs/introduction", {
    contentType: "text/html",
    headerIncludes: { vary: "Accept" },
    includes: "text/markdown",
  });
  await expectResponse("/en/docs/introduction", {
    contentType: "text/markdown",
    includes: "# Introduction",
    requestHeaders: { accept: "text/markdown" },
  });
  await expectResponse("/en/docs/introduction", {
    contentType: "text/markdown",
    includes: "# Introduction",
    requestHeaders: { "user-agent": "Vercel-Agent/1.0" },
  });
  await expectResponse("/en/docs/does-not-exist.md", {
    status: 200,
    contentType: "text/markdown",
    headerIncludes: { "x-robots-tag": "noindex" },
    includes: "document_status: \"not_found\"",
  });
  await expectResponse("/en/docs/does-not-exist", {
    status: 200,
    contentType: "text/markdown",
    headerIncludes: { "x-robots-tag": "noindex" },
    includes: "document_status: \"not_found\"",
    requestHeaders: { accept: "text/markdown" },
  });
  await expectResponse("/en/docs/does-not-exist", {
    status: 404,
    contentType: "text/html",
    requestHeaders: { accept: "text/html" },
  });

  const httpSearch = await callAction("search_docs", {
    query: "installation",
    locale: "en",
    limit: 1,
  });
  if (httpSearch.results[0]?.route !== "/en/docs/installation") {
    fail("HTTP search_docs did not rank the English installation page first");
  }
  console.log("  ok HTTP search_docs uses shared ranked retrieval");

  const unauthorizedMcp = await fetch(`${ORIGIN}/api/mcp/mcp`, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "tools/list", params: {} }),
  });
  if (unauthorizedMcp.status !== 401) {
    fail(`MCP without a token: expected 401, received ${unauthorizedMcp.status}`);
  }
  console.log("  ok MCP rejects missing bearer token (401)");
  const initialized = await callMcp(1, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "docs-site-smoke", version: "1.0.0" },
  });
  if (!initialized.includes('"protocolVersion":"2025-03-26"')) {
    fail("MCP initialize response is missing the negotiated protocol version");
  }
  const listed = await callMcp(2, "tools/call", {
    name: "list_pages",
    arguments: { limit: 2 },
  });
  if (!listed.includes("/en")) fail("MCP list_pages did not return a page route");
  const searched = await callMcp(3, "tools/call", {
    name: "search_pages",
    arguments: { query: "installation", limit: 1 },
  });
  if (!searched.includes("/en/docs/installation")) {
    fail("MCP search_pages did not rank the English installation page first");
  }
  const page = await callMcp(4, "tools/call", {
    name: "get_page",
    arguments: { route: "/en/docs/installation" },
  });
  if (!page.includes(expectedReleaseVersion)) {
    fail("MCP get_page did not return the current installation content");
  }
  const frameworkGuide = await callMcp(5, "tools/call", {
    name: "search_pages",
    arguments: { query: "Nextra llms.txt", locale: "en", limit: 1 },
  });
  if (!frameworkGuide.includes("/en/docs/guides/nextra-ai-ready")) {
    fail("MCP search_pages did not rank the Nextra compatibility guide first");
  }
  console.log("  ok MCP auth, initialize, list_pages, search_pages, get_page");

  console.log("[docs-site-route-smoke] ALL CHECKS PASSED");
}

try {
  await main();
} finally {
  if (server.exitCode === null) {
    server.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => server.once("exit", resolve)),
      delay(5_000).then(() => server.kill("SIGKILL")),
    ]);
  }
}
