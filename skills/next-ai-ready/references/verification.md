# Verify a real task

Pick fixed inputs, data, required authorization, and expected outputs before execution. Use fixtures or approved test accounts. Exercise the transport and client the user intends to use.

1. Run the applicable project checks, such as typecheck, relevant tests, and a production build. For an SDK integration, include `doctor` when useful and record its exit status and remaining warnings.
2. Inspect the tool schema and invoke the expected callable path. For an SDK HTTP Action, call the configured action route, normally `POST /api/actions/<name>`, with the JSON input and expected test credentials. Assert the status, envelope, output schema, and business result. For MCP, connect with the chosen client/transport, confirm the tool is listed with the intended schema, then call it and assert the decoded result, including tool error status when relevant.
3. Test malformed or out-of-bounds input and, where applicable, rejection for unauthenticated, wrong-role, or wrong-tenant callers using controlled fixture identities. Check that private tools or records remain inaccessible and that the read-only operation leaves relevant business state unchanged. A required safety assertion failure prevents a passing result.
4. Preserve a reproducible command or client setup with credential placeholders, versions where known, exit codes, and enough redacted actual versus expected data to reproduce the verdict. Report checks that could not be executed and why. A direct protocol run proves the asserted behavior on that protocol. Record a model-driven run only if one actually took place.

## Example tasks

- **Existing documentation tool.** For a fixture with a docs page at `/docs/install`, search for “install the SDK” through the already configured tool. Assert that the results include `/docs/install`, then retrieve its expected install command through the same allowed integration. If the existing integration meets the task, record `no_change_needed` and the observed result.
- **Catalog adapter.** Seed a fixture with a $22 insulated mug and a $30 insulated mug. Call the authorized `search_products` tool with `category: "insulated-mugs"`, `maxPriceCents: 2500`, and `limit: 5`. Assert that the expected public product ID is present, that the higher-priced ID is absent, and that a negative `limit` is rejected. For a private catalog, add a separate request proving another tenant's entries cannot be returned.
- **Unsupported setup.** For a statically exported site with a client-side catalog, inspect any existing service that supplies the data. If no authorized callable service exists, propose putting the read-only query in a supported server adapter and mark execution `blocked` on that prerequisite. Keep the current export configuration intact.

## Next AI Ready repository demo

From a checkout of the Next AI Ready repository that contains the demo, run `pnpm verify:agent-task`. Use this command to reproduce the repository's fixture evidence. Verify an adopter's app independently with its own task, inputs, authentication, and assertions.
