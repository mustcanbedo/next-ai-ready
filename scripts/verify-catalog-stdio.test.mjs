import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const fixture = fileURLToPath(new URL("../examples/ecommerce/", import.meta.url));
const binary = resolve(fixture, "../../packages/meta/dist/cli.js");
const require = createRequire(resolve(fixture, "package.json"));
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

test("the next-ai-ready binary serves catalog tools over stdio", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [binary, "mcp", "--no-resources"],
    cwd: fixture,
  });
  const client = new Client({ name: "catalog-stdio-test", version: "1.0.0" });
  const requestOptions = { timeout: 5_000 };

  try {
    await client.connect(transport, requestOptions);
    const { tools } = await client.listTools(undefined, requestOptions);
    assert.ok(tools.some(({ name }) => name === "search_products"));

    const result = await client.callTool(
      { name: "search_products", arguments: { q: "merch" } },
      undefined,
      requestOptions,
    );
    assert.notEqual(result.isError, true);
    assert.equal(result.content[0]?.type, "text");
    assert.deepEqual(JSON.parse(result.content[0].text), {
      results: [
        { id: "mug", name: "LLM Mug", price: 18 },
        { id: "stickers", name: "Sticker Pack", price: 9 },
      ],
    });
  } finally {
    await client.close();
  }
});
