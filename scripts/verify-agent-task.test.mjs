import assert from "node:assert/strict";
import test from "node:test";
import { assertHttpTaskResult, assertMcpTaskResult } from "./verify-agent-task.mjs";

const expectedPayload = {
  results: [
    { id: "mug", name: "LLM Mug", price: 18 },
    { id: "stickers", name: "Sticker Pack", price: 9 },
  ],
};

function toolResult(payload) {
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}

test("the task accepts the exact public catalog result", () => {
  assert.deepEqual(assertMcpTaskResult(toolResult(expectedPayload)), expectedPayload);
  assert.deepEqual(assertHttpTaskResult(200, { ok: true, data: expectedPayload }), expectedPayload);
});

test("a successful MCP response with incorrect catalog data fails the task", () => {
  const incorrectPayloads = [
    { results: [] },
    { results: [expectedPayload.results[0]] },
    { results: [{ ...expectedPayload.results[0], price: 19 }, expectedPayload.results[1]] },
    { results: [...expectedPayload.results, { id: "hoodie", name: "AI Hoodie", price: 49 }] },
  ];
  for (const payload of incorrectPayloads) {
    assert.throws(() => assertMcpTaskResult(toolResult(payload)), /does not match the expected products and prices/);
  }
});

test("a non-success MCP response fails even when its text contains the expected products", () => {
  assert.throws(
    () => assertMcpTaskResult({ ...toolResult(expectedPayload), isError: true }),
    /MCP tool reported an error/,
  );
});

test("malformed MCP JSON fails instead of being read as catalog evidence", () => {
  assert.throws(
    () => assertMcpTaskResult({ content: [{ type: "text", text: "not JSON" }] }),
    /MCP result is not valid JSON/,
  );
});

test("HTTP status and action status both need to indicate success", () => {
  assert.throws(() => assertHttpTaskResult(401, { ok: true, data: expectedPayload }), /status 200/);
  assert.throws(() => assertHttpTaskResult(200, { ok: false, data: expectedPayload }), /ok: true/);
});
