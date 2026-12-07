import { join } from "node:path";
import { createRequire } from "node:module";

const candidateProducts = new Set(["hoodie", "mug", "stickers"]);
const catalogExpected = [{ id: "mug", priceUsd: 18 }, { id: "stickers", priceUsd: 9 }];
const docExpected = {
  variable: "NEXT_AI_READY_MCP_TOKEN",
  header: "Authorization",
  scheme: "Bearer",
  pagePath: "/en/docs/guides/mcp-integration",
};

const object = (properties) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const string = { type: "string" };

export const tasks = {
  "catalog.search.v1": {
    fixture: "ecommerce",
    entry: "/",
    sdkTools: ["search_products"],
    prompt: "Find the public catalog products tagged merch. Return each product ID and its price in US dollars.",
    schema: object({ products: { type: "array", items: object({ id: string, priceUsd: { type: "number" } }) } }),
  },
  "docs.auth.v1": {
    fixture: "docs-site",
    entry: "/en",
    sdkTools: ["search_pages", "get_page"],
    prompt: "In the English Next AI Ready docs, find how a client authenticates to the deployed documentation MCP server. Return the server environment variable name, request header name and authentication scheme, and the documentation page path that supports your answer.",
    schema: object({ variable: string, header: string, scheme: string, pagePath: string }),
  },
};

export const browserEnvironmentNames = ["NEXT_AI_READY_BENCHMARK_BROWSER_ROOT", "CHROME_BIN"];

export function localEnvironment(source, extra = []) {
  const names = ["HOME", "PATH", "TMPDIR", "LANG", "LC_ALL", "USER", "LOGNAME", ...extra];
  return Object.fromEntries(names.filter((key) => source[key]).map((key) => [key, source[key]]));
}

export function mcpDependencies(repo) {
  const require = createRequire(join(repo, "examples/ecommerce/package.json"));
  return {
    ...require("@modelcontextprotocol/sdk/client/index.js"),
    ...require("@modelcontextprotocol/sdk/client/stdio.js"),
    ...require("@modelcontextprotocol/sdk/server/index.js"),
    ...require("@modelcontextprotocol/sdk/server/stdio.js"),
    ...require("@modelcontextprotocol/sdk/types.js"),
    version: require("./package.json").dependencies["@modelcontextprotocol/sdk"],
  };
}

function recordProducts(rows, priceKey) {
  if (!Array.isArray(rows) || rows.length > 20) return null;
  return rows.map((product) => {
    const candidate = product?.[priceKey];
    return {
      id: candidateProducts.has(product?.id) ? product.id : null,
      priceUsd: Number.isFinite(candidate) && candidate >= 0 && candidate <= 10000 ? candidate : null,
    };
  }).sort((a, b) => (a.id ?? "").localeCompare(b.id ?? ""));
}

function matchesProducts(products) {
  return JSON.stringify(products) === JSON.stringify(catalogExpected);
}

function canonicalDocsPath(value) {
  if (typeof value !== "string") return null;
  const candidate = value.trim().replace(/\/$/, "");
  return candidate === docExpected.pagePath ? candidate : null;
}

export function observe(taskId, args, payload) {
  if (taskId === "catalog.search.v1") {
    const query = payload?.query ?? payload?.q ?? args?.q ?? args?.query;
    return {
      taskQuery: typeof query === "string" && query.trim().toLowerCase() === "merch",
      products: recordProducts(payload?.products ?? payload?.results ?? payload?.rows, "price"),
    };
  }
  const page = canonicalDocsPath(payload?.route ?? payload?.path ?? payload?.pagePath);
  const content = [payload?.markdown, payload?.text, payload?.content].find((value) => typeof value === "string") ?? "";
  const auth = {
    variable: /\bNEXT_AI_READY_MCP_TOKEN\b/.test(content),
    headerAndScheme: /\bAuthorization\b[\s`*_]*(?::?\s*[`*_]*)\bBearer\b/i.test(content),
  };
  return { page, auth };
}

export function verify(taskId, candidate, trace, modelCalls) {
  const checks = [{ name: "model_called_fixture_tool", pass: modelCalls > 0 }];
  let result;
  if (taskId === "catalog.search.v1") {
    result = candidate ? { products: recordProducts(candidate.products, "priceUsd") } : null;
    checks.push(
      { name: "catalog_result_matches_expected_ids_and_prices", pass: matchesProducts(result?.products) },
      { name: "queried_catalog_tool_or_rendered_results", pass: trace.some(({ status, evidence }) =>
        status === "ok" && evidence?.taskQuery && matchesProducts(evidence.products)) },
    );
  } else {
    const equal = (field) => typeof candidate?.[field] === "string" &&
      candidate[field].toLowerCase() === docExpected[field].toLowerCase();
    result = candidate ? {
      variable: candidate.variable === docExpected.variable ? docExpected.variable : null,
      header: equal("header") ? docExpected.header : null,
      scheme: equal("scheme") ? docExpected.scheme : null,
      pagePath: canonicalDocsPath(candidate.pagePath),
    } : null;
    checks.push(
      { name: "auth_details_and_link_match", pass: JSON.stringify(result) === JSON.stringify(docExpected) },
      { name: "read_supporting_document", pass: trace.some(({ status, evidence }) =>
        status === "ok" && evidence?.page === docExpected.pagePath && evidence.auth.variable && evidence.auth.headerAndScheme) },
    );
  }
  return { assertions: checks, result, passed: checks.every(({ pass }) => pass) };
}

export function orderRuns(taskIds, pairs, firstMode = "gui") {
  const secondMode = firstMode === "gui" ? "mcp" : "gui";
  const modes = [firstMode, secondMode];
  return Array.from({ length: pairs }, (_, pair) => taskIds.flatMap((taskId, index) =>
    [modes[(pair + index) % 2], modes[(pair + index + 1) % 2]].map((mode) => ({ taskId, mode, pair: pair + 1 })),
  )).flat();
}
