---
inclusion: fileMatch
fileMatchPattern: ["src/**/*.ts", "scripts/**/*.ts"]
---

# Testing and checks

The ground rules (`npm run check` must pass, no comments in code) are in `.kiro/steering/harness-anything.md`. Commands come from `package.json` and `CONTRIBUTING.md`.

## Order of work

1. Bug fix: write the failing test first, next to the code (`src/<area>/<name>.test.ts`), and watch it fail. Then fix.
2. While working, run only the tests you touched: `node --test src/<area>/<name>.test.ts`. Node 22.18+ runs the TypeScript directly, no build step.
3. Run `npm run typecheck` (`tsc -p tsconfig.json`, strict, zero diagnostics). The `Typecheck on TypeScript save` hook in `.kiro/hooks/` runs it on save.
4. Run the full suite once, at the end: `npm run test`. It is slow (budget about 28 minutes on Windows), so do not run it after every edit.
5. Before a PR: `npm run check` once. It runs the typecheck, the full suite and `node src/cli/main.ts doctor --boundary`, in that order.

## Things that look wrong but are normal

- Many tests create real git repositories in temp folders and run real `git` commands. On Windows, git prints `LF will be replaced by CRLF` warnings in their output. These are not failures.
- Some tests set `core.autocrlf` on purpose (for example `src/dispatch/record.test.ts`). Do not change the global git config to silence them.

## Rules for tests

- Never call a real provider or the network from a test. Use the existing fakes and fixtures.
- In non-test source, `child_process` belongs only in `src/util/exec.ts` (rule B10 in `src/verify/boundary-rules.ts`). The boundary scan skips `*.test.ts` files.
- Do not weaken, skip or delete a failing test to get green. Report it with its name and output.
- Report results exactly: which command, how many passed and failed. Never say a suite passed if you did not run it in this session.
