import { createRequire } from "node:module";
import { resolve } from "node:path";

const browserDependencyRoot = process.env.NEXT_AI_READY_BENCHMARK_BROWSER_ROOT;
const requireBrowser = createRequire(browserDependencyRoot ? resolve(browserDependencyRoot, "package.json") : import.meta.url);
const timeout = 8_000;
const docsPath = /^\/en\/docs(?:\/[a-z0-9-]+)+$/;

const view = {
  name: "browser_view", description: "Inspect the visible fixture page, controls, and results.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};
const search = (name, description, maxLength) => ({
  name, description,
  inputSchema: {
    type: "object", properties: { query: { type: "string", minLength: 1, maxLength } },
    required: ["query"], additionalProperties: false,
  },
});
const catalogTools = [
  view,
  search("browser_search_catalog", "Fill and submit the visible product catalog search form. Return the rendered results.", 80),
];
const docsTools = [
  view,
  search("browser_search_docs", "Use the visible documentation search control. Return the rendered matching links.", 200),
  {
    name: "browser_follow_link",
    description: "Click a visible internal link identified by a linkId from your last browser observation.",
    inputSchema: {
      type: "object", properties: { linkId: { type: "string", pattern: "^link-[1-9][0-9]?$" } },
      required: ["linkId"], additionalProperties: false,
    },
  },
];

function loopbackOrigin(value) {
  const url = new URL(value);
  if (url.origin !== value || url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port) {
    throw new Error("The fixture must use an explicit HTTP loopback origin and port.");
  }
  return url.origin;
}

function requestInScope(request, origin, catalog) {
  const url = new URL(request.url());
  if (request.method() !== "GET" || url.origin !== origin) return false;
  if (url.pathname.startsWith("/_next/static/")) return !request.isNavigationRequest();
  if (catalog) return url.pathname === "/" && [...url.searchParams.keys()].every((key) => key === "q");
  if (url.pathname === "/en/search-index.json") return !request.isNavigationRequest() && !url.search;
  return (url.pathname === "/en" || docsPath.test(url.pathname)) &&
    [...url.searchParams.keys()].every((key) => key === "_rsc");
}

function clean(text, maxLength = 300) {
  return text.replace(/\s+/gu, " ").trim().slice(0, maxLength);
}

function requireOnly(args, field) {
  const keys = Object.keys(args ?? {});
  if (keys.length !== (field ? 1 : 0) || (field && keys[0] !== field)) {
    throw new Error("Invalid browser action arguments.");
  }
}

function formQuery(args, maxLength) {
  requireOnly(args, "query");
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query || query.length > maxLength || /[\x00-\x1f\x7f]/u.test(query)) {
    throw new Error("Enter a short search query.");
  }
  return query;
}

function catalogActions(page) {
  const main = page.getByRole("main");
  const field = main.getByRole("searchbox", { name: "Search by product name or tag", exact: true });
  const button = main.getByRole("button", { name: "Search", exact: true });

  async function observe() {
    const heading = clean(await main.getByRole("heading", { level: 1 }).innerText());
    if (heading !== "Demo Shop Catalog" || !await field.isVisible() || !await button.isVisible()) {
      throw new Error("The catalog fixture controls are missing.");
    }
    const products = [];
    const rows = await main.locator("tbody").getByRole("row").all();
    for (const row of rows) {
      const name = clean(await row.getByRole("rowheader").innerText());
      const [id, price] = (await row.getByRole("cell").allTextContents()).map((text) => clean(text));
      if (!name || !/^[a-z0-9-]{1,64}$/.test(id ?? "") || !/^\d+\.\d{2}$/.test(price ?? "")) {
        throw new Error("A catalog row is missing its public ID or price.");
      }
      products.push({ id, name, price: Number(price) });
    }
    return {
      page: "/", heading, controls: [{ label: "Search by product name or tag", submit: "Search" }],
      query: (await field.inputValue()).slice(0, 80) || null,
      products,
    };
  }

  return {
    browser_view: async (args) => { requireOnly(args); return observe(); },
    browser_search_catalog: async (args) => {
      const query = formQuery(args, 80);
      await field.fill(query);
      await Promise.all([
        page.waitForURL((url) => url.pathname === "/" && url.searchParams.get("q") === query),
        button.click(),
      ]);
      return observe();
    },
  };
}

function docsActions(page, origin) {
  const dialog = page.getByRole("dialog", { name: "Search documentation", exact: true });
  const open = page.getByRole("button", { name: "Search documentation", exact: true });
  const field = dialog.getByRole("searchbox", { name: "Search documentation", exact: true });
  const status = dialog.getByRole("status");
  const openLinks = new Map();

  async function observeLinks(scope) {
    openLinks.clear();
    const links = [];
    const seen = new Set();
    for (const link of await scope.getByRole("link").all()) {
      const href = await link.getAttribute("href");
      if (!href || !await link.isVisible()) continue;
      const target = new URL(href, page.url());
      if (target.origin !== origin || target.search || !docsPath.test(target.pathname) || seen.has(target.href)) continue;
      const label = clean(await link.innerText());
      if (!label) continue;
      seen.add(target.href);
      const linkId = "link-" + (links.length + 1);
      openLinks.set(linkId, { href, target, link });
      links.push({ linkId, label });
      if (links.length === 24) break;
    }
    return links;
  }

  async function observe() {
    const route = new URL(page.url()).pathname;
    if (await dialog.isVisible()) {
      return { route, controls: ["Search documentation"], links: await observeLinks(dialog) };
    }
    const content = route === "/en" ? page.getByRole("main") : page.getByRole("article");
    const heading = clean(await content.getByRole("heading", { level: 1 }).innerText());
    const links = await observeLinks(content);
    const headings = (await content.getByRole("heading").allTextContents()).slice(0, 40).map((text) => clean(text));
    return {
      route, heading, headings, controls: ["Search documentation"], links,
      ...(docsPath.test(route) ? { text: (await content.innerText()).trim().slice(0, 20_000) } : {}),
    };
  }

  return {
    browser_view: async (args) => { requireOnly(args); return observe(); },
    browser_search_docs: async (args) => {
      const query = formQuery(args, 200);
      if (!await dialog.isVisible()) await open.click();
      // A completed prior search can show the same count as the new query.
      if (await field.inputValue()) await field.fill("");
      await status.filter({ hasText: /^Start reading$/ }).waitFor();
      await field.fill(query);
      await status.filter({ hasText: /\d+ results|full search index could not load/i }).waitFor();
      return observe();
    },
    browser_follow_link: async (args) => {
      requireOnly(args, "linkId");
      const selected = openLinks.get(args.linkId);
      if (!selected || !await selected.link.isVisible() || await selected.link.getAttribute("href") !== selected.href) {
        throw new Error("Choose a link from the most recent browser observation.");
      }
      await Promise.all([
        page.waitForURL((url) => url.href === selected.target.href),
        selected.link.click(),
      ]);
      return observe();
    },
  };
}

export async function openGuiAdapter({ taskId, catalogOrigin, docsOrigin }) {
  const catalog = taskId === "catalog.search.v1";
  if (!catalog && taskId !== "docs.auth.v1") throw new Error("Unknown browser benchmark task.");
  const origin = loopbackOrigin(catalog ? catalogOrigin : docsOrigin);
  const { chromium } = requireBrowser("playwright-core");
  const browser = await chromium.launch({
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: "chrome" }),
    args: [
      "--disable-background-networking", "--disable-component-update", "--disable-sync",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    ],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 850 }, acceptDownloads: false, serviceWorkers: "block",
    });
    await context.routeWebSocket("**/*", (socket) => socket.close());
    await context.route("**/*", async (route) => {
      if (!requestInScope(route.request(), origin, catalog)) return route.abort();
      const response = await route.fetch({ maxRedirects: 0, timeout });
      // Playwright continuation may follow redirects without running this route guard again.
      if (response.status() >= 300 && response.status() < 400) return route.abort();
      await route.fulfill({ response });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    const firstPage = await page.goto(origin + (catalog ? "/" : "/en"));
    if (!firstPage?.ok()) throw new Error("The local browser fixture did not load.");
    const actions = catalog ? catalogActions(page) : docsActions(page, origin);
    return {
      tools: catalog ? catalogTools : docsTools,
      metadata: {
        browser: "Chromium " + browser.version(),
        client: "playwright-core " + requireBrowser("playwright-core/package.json").version,
      },
      async call(name, args) {
        if (!Object.hasOwn(actions, name)) throw new Error("Browser action is outside this task.");
        try {
          return await actions[name](args);
        } catch (error) {
          if (error.name === "TimeoutError") throw new DOMException("Browser action timed out.", "TimeoutError");
          if (error instanceof Error && !error.message.startsWith("locator.") && !error.message.startsWith("page.")) throw error;
          throw new Error("The browser action failed in the local fixture.");
        }
      },
      async close() {
        await context.close().finally(() => browser.close());
      },
    };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
