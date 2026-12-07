# Integration

## Choose the smallest integration

- Inspect the actual capabilities rather than inferring them from dependencies. Fumadocs or Nextra may already have a documented search API, and the app may already expose HTTP or MCP. Prefer the existing callable path when it matches the goal, client, and access rules.
- Reuse the app's configured `defineActions()` registry and existing routes where appropriate. In a Knowledge-only install, add only the authorized capability wiring. Preserve discovery metadata, crawler policy, and the existing build pipeline.
- The SDK integration path targets a Next.js App Router app with server Route Handlers and the Node.js runtime. Pages Router, Edge-only execution, and static export need a project-native alternative or a separately approved architecture change. Confirm the framework and SDK versions in the lockfile before using their documented commands and exports. Action schema generation uses Zod 4. HTTP MCP needs the compatible `@modelcontextprotocol/sdk` and `mcp-handler` peers.
- A static export can contain all the values a query needs without providing a server to call. Ask which existing backend owns the public data and can be inspected within scope. Consider a small read-only adapter only after that check. Until the client can invoke the task, record its actual state as blocked or not run, along with an expected match and an empty-result case for a search.
- Select HTTP for an existing HTTP client or MCP for an existing MCP client. For HTTP MCP, use the running app's configured endpoint and initialize a client session. For stdio, run the project's local `next-ai-ready mcp` binary from the correct app root. Match the client transport to the intended auth context. Browser WebMCP is a separate integration and is optional for this workflow.

## Use the CLI from the app root

These examples use an already installed, lockfile-pinned executable in a pnpm project. Use the project's equivalent for another package manager. Review the code, package scripts, and config being loaded before executing them. Run only the commands needed for the selected task and mode.

```bash
pnpm exec next-ai-ready --help
pnpm exec next-ai-ready doctor --json
pnpm exec next-ai-ready audit https://example.com/docs --version 3 --json
```

Use an authorized URL in place of the illustrative URL. `doctor` can load project modules. `audit` issues network requests and returns diagnostic evidence about a site. Both are optional for analyzing source and neither executes the business task.

For a new App Router installation with approval for the full scaffold, `pnpm exec next-ai-ready init --with-capabilities` can write route stubs, a public `ping` action, instrumentation, and app/build config. Review the scaffold in an isolated checkout if only a subset is in scope. Apply a small manual patch when the target already has some wiring. Avoid `--force` and check the resulting registry and routes for accidental additional exposure. Plain `init` initializes Knowledge-only scaffolding.

`pnpm exec next-ai-ready build` writes generated files, including `.next-ai-ready` artifacts and configured files under `public/`. Review output paths and `emit` settings before running it where it could overwrite existing files such as `robots.txt`. If the project's build already runs this command, use that build entry point. Repeating Enable for the same task should reuse the existing tool and produce no duplicate declarations, routes, dependency entries, or build hooks.
