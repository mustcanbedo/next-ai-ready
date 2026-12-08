import { load } from "cheerio/slim";
import robotsParser from "robots-parser";
import { publicUrl } from "./public-url.js";

const normalize = (text) => text.replace(/\s+/gu, " ").trim();
const isNoindex = (value) => /\b(?:noindex|none)\b/i.test(value.split(":")[0]);

function headerForGoogle(value) {
  let scope = "";
  for (const token of value.split(",")) {
    const match = token.match(/^\s*([\w-]+):\s*(.+)$/);
    if (match) {
      if (["max-snippet", "max-image-preview", "max-video-preview", "unavailable_after"].includes(match[1].toLowerCase())) {
        continue;
      }
      scope = match[1].toLowerCase();
    }
    if (["", "googlebot"].includes(scope) && isNoindex(match?.[2] ?? token)) return true;
  }
  return false;
}

function canonicalTarget(raw, finalUrl) {
  try {
    const url = new URL(raw, finalUrl);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

function linkAttributes(attributes) {
  const result = { rel: "", type: "" };
  for (const [, name, quoted, token] of attributes.matchAll(/;\s*([a-z-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s;,]+))/gi)) {
    const key = name.toLowerCase();
    if (Object.hasOwn(result, key) && !result[key]) result[key] = quoted ?? token;
  }
  return result;
}

function inspectDeclaration(href, rel, type, finalUrl, record) {
  if (!href) return;
  let url;
  try {
    url = publicUrl(new URL(href, finalUrl).href);
  } catch {
    return;
  }
  const relations = rel.toLowerCase().split(/\s+/);
  const mediaType = type.toLowerCase().split(";")[0].trim();
  if (relations.includes("alternate") && mediaType === "text/markdown") record("markdown");
  if (/\/llms\.txt$/i.test(url.pathname)) record("llms");
  if (/\/openapi\.(?:json|ya?ml)$/i.test(url.pathname) ||
      (relations.includes("service-desc") && /^application\/vnd\.oai\.openapi\+(?:json|yaml)$/.test(mediaType))) {
    record("openapi");
  }
  if (/\/tools\.json$/i.test(url.pathname)) record("tools");
  if (relations.includes("mcp")) record("mcp");
}

export function inspectResponse(page, { includeDeclarations = false } = {}) {
  const type = page.headers["content-type"] ?? "";
  const html = /^(text\/html|application\/xhtml\+xml)\b/i.test(type) && !page.unreadableBody;
  const headerLinks = Array.from((page.headers.link ?? "").matchAll(/<([^<>]+)>\s*([^<]*)/g));
  const headerCanonical = headerLinks.filter(([, , attributes]) => /\brel\s*=\s*(?:"canonical"|'canonical'|canonical)(?:[\s;,]|$)/i.test(attributes))
    .map(([, target]) => ({ source: "HTTP Link", raw: target }));
  const content = {
    type,
    html,
    truncated: page.truncated,
    title: "",
    heading: "",
    textCount: 0,
    excerpt: "",
    metaRobots: [],
    canonical: headerCanonical,
  };
  const declarations = includeDeclarations && page.status === 200 ? new Map() : null;
  const recordSource = (kind, source) => {
    if (!declarations.has(kind)) declarations.set(kind, new Set());
    declarations.get(kind).add(source);
  };
  if (declarations) {
    const mediaType = type.toLowerCase().split(";")[0].trim();
    if (mediaType === "text/markdown") recordSource("markdown", "response");
    if (["text/plain", "text/markdown", "application/json"].includes(mediaType)) {
      inspectDeclaration(page.finalUrl, "", "", page.finalUrl, (kind) => recordSource(kind, "response"));
    }
    for (const [, href, attributes] of headerLinks) {
      const { rel, type: linkType } = linkAttributes(attributes);
      inspectDeclaration(href, rel, linkType, page.finalUrl, (kind) => recordSource(kind, "link_header"));
    }
  }
  if (html) {
    const charset = type.match(/charset\s*=\s*"?([^;"\s]+)/i)?.[1] ?? "utf-8";
    let decoder;
    try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
    const $ = load(decoder.decode(page.body));
    $("script, style, template, noscript, svg, [hidden]").remove();
    if (declarations) {
      $("head link[href], body a[href]").each((_, node) => {
        const link = $(node);
        inspectDeclaration(link.attr("href"), link.attr("rel") ?? "", link.attr("type") ?? "", page.finalUrl, (kind) => recordSource(kind, "html"));
      });
    }
    content.title = normalize($("head title").first().text());
    content.metaRobots = $("head meta[name]").toArray().map((node) => ({
      name: ($(node).attr("name") ?? "").toLowerCase(),
      value: $(node).attr("content") ?? "",
    })).filter(({ name }) => name === "robots" || name === "googlebot");
    content.canonical.push(...$("head link[rel]").toArray()
      .filter((node) => ($(node).attr("rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"))
      .map((node) => ({ source: "HTML", raw: $(node).attr("href") ?? "" })));
    content.heading = normalize($("body h1").first().text());
    $("nav, footer, aside, [role=navigation]").remove();
    const primary = $("body main, body [role=main], body article").first();
    const body = normalize((primary.length ? primary : $("body")).text());
    content.textCount = [...body].length;
    content.excerpt = [...body].slice(0, 260).join("");
  }
  content.canonical = content.canonical.map((entry) => ({
    ...entry,
    target: entry.raw ? canonicalTarget(entry.raw, page.finalUrl) : null,
  }));
  if (includeDeclarations) {
    content.declarations = [...(declarations?.keys() ?? [])].sort();
    content.declarationSources = Object.fromEntries(content.declarations.map((kind) => [kind, [...declarations.get(kind)].sort()]));
  }
  return content;
}

export async function readRobots(pageUrl, signal, readPublicPage, { requirePlainText = false } = {}) {
  const url = new URL("/robots.txt", pageUrl).href;
  try {
    const file = await readPublicPage(url, signal);
    if (file.status === 404 || file.status === 410) {
      return { status: file.status, url, isAllowed: () => true };
    }
    const type = file.headers["content-type"] ?? "";
    const supportedBody = requirePlainText
      ? type.split(";")[0].trim().toLowerCase() === "text/plain"
      : !/^text\/html\b/i.test(type);
    if (file.status === 200 && !file.truncated && !file.unreadableBody && supportedBody) {
      const rules = robotsParser(url, new TextDecoder().decode(file.body));
      return { status: file.status, url, isAllowed: (target, agent) => rules.isAllowed(target, agent) ?? null };
    }
    return { status: file.status, url, isAllowed: () => null };
  } catch {
    return { status: null, url, isAllowed: () => null };
  }
}

function verdictFor({ status, finalUrl, content, robots, noindex }) {
  if (status !== 200) return {
    code: "http",
    tone: "block", title: "This request did not return HTTP 200.",
    detail: "Check the final URL and its server response before investigating indexing.",
  };
  if (noindex) return {
    code: robots.allowed === false ? "noindexAndRobots" : "noindex",
    tone: "block", title: "The response asks Google to leave this page out.",
    detail: robots.allowed === false
      ? "A noindex directive is present and robots.txt also blocks Googlebot for this URL."
      : "A noindex directive is present. Verify that this is the intended production URL and trace which layer added it.",
  };
  if (robots.allowed === false) return {
    code: "robots",
    tone: "block", title: "robots.txt blocks Googlebot from this URL.",
    detail: "Review the matching rules for this path on the production host.",
  };
  if (!content.html || content.textCount === 0 || content.truncated || robots.allowed === null) return {
    code: "incomplete",
    tone: "review", title: "Some signals need a closer look.",
    detail: "The initial body or crawl rules could not be fully verified. Compare the page and rendered output in Search Console.",
  };
  if (content.canonical.some(({ target }) => target !== finalUrl)) return {
    code: "canonical",
    tone: "review", title: "The canonical needs review.",
    detail: "A canonical is missing its target or points away from the final URL. Confirm which version you want indexed.",
  };
  return {
    code: "clear",
    tone: "clear", title: "No obvious blocker in this response.",
    detail: "This page returned text and passed the public checks. Use Search Console to verify the actual indexing status.",
  };
}

export async function inspectUrl(rawUrl, readPublicPage) {
  const submittedUrl = publicUrl(rawUrl).href;
  const page = await readPublicPage(submittedUrl, AbortSignal.timeout(9000));
  const content = inspectResponse(page);
  const policy = await readRobots(page.finalUrl, AbortSignal.timeout(5000), readPublicPage);
  const robots = { allowed: policy.isAllowed(page.finalUrl, "Googlebot"), status: policy.status, url: policy.url };
  const noindex = page.robotsHeaders.some(headerForGoogle) || content.metaRobots.some(({ value }) => isNoindex(value));
  const signals = {
    status: page.status,
    finalUrl: page.finalUrl,
    content,
    robots,
    noindex,
  };
  return {
    ...signals,
    submittedUrl,
    checkedAt: new Date().toISOString(),
    redirects: page.redirects,
    robotsHeaders: page.robotsHeaders,
    verdict: verdictFor(signals),
  };
}
