# Prior work

This file records the code in this repository that existed before Harness Anything.

## Imported from OSA

- Source: https://github.com/Kaide-LABS/osa (MIT)
- The repository's first commit (`3c296f2`) is based on OSA v0.5.0 (`c8ecd5a`, 24 October 2026), with changes to
  four files: `src/adapters/opencode-cli.ts`, `src/adapters/opencode-cli.test.ts`, `src/osa/untrusted.ts` and
  `src/osa/untrusted.test.ts`.
- Commit `745da69` brings the rest up to OSA `main` at `49efd2b` (28 November 2026) and keeps those four files.
- This covers the base harness: the plan, spec and build pipeline, provider adapters, research, memory, code index,
  MCP server, tests, evals and the documents under `docs/osa/`.

## New work

Everything committed after `745da69` is new work for Harness Anything, apart from any import listed here. Add an
entry to this file whenever code or text is brought in from another project: what, from where, under which licence,
and which files.
