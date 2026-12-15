---
"next-ai-ready": patch
"@next-ai-ready/next": patch
---

Stop `next-ai-ready init` before it writes files when `prebuild` is exactly
`next-ai-ready build`. Check that no script or CI job needs the standalone
hook before running `next-ai-ready init --merge-prebuild` with no other flags.
For supported builds, this moves generation into the main build or keeps
the existing SDK prefix so generation runs once even with hooks disabled.
Reject conflicting postbuild commands and recognize direct local CLI paths
with or without a leading `./` for standalone `build` and `build --silent`.
