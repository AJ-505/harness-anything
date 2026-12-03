# Mutation report

Generated: 2026-12-03T22:31:26.749Z

Source: working tree

Dev-only artifact. `scripts/mutation-test.mjs` copies `src` and `test` to a temporary directory, applies one semantic mutation at a time, and runs the targeted test file with Vitest. The repository and its dependencies are not modified. Set `MUTATION_REF=<git ref>` to pin the source snapshot.

- Mutations: 20
- Killed: 18
- Survived: 1
- Equivalent on POSIX: 1
- Baseline: 6/6 targeted test files pass unmutated
- Runtime: 181.0s

| Module | Mutation | Test command | Result |
| --- | --- | --- | --- |
| src/main/runs/tailer.ts | remove the carry assignment | `npx vitest run test/tailer.test.ts` | KILLED |
| src/main/runs/tailer.ts | change newline detection to CR | `npx vitest run test/tailer.test.ts` | KILLED |
| src/main/runs/tailer.ts | advance offset before decoding | `npx vitest run test/tailer.test.ts` | KILLED |
| src/main/runs/tailer.ts | drop the shrink check | `npx vitest run test/tailer.test.ts` | KILLED |
| src/main/runs/path-guard.ts | remove the parent-directory check | `npx vitest run test/path-guard.test.ts` | KILLED |
| src/main/runs/path-guard.ts | remove the absolute-path check | `npx vitest run test/path-guard.test.ts` | EQUIVALENT |
| src/main/runs/path-guard.ts | skip realpath on the target | `npx vitest run test/path-guard.test.ts` | KILLED |
| src/shared/validation.ts | accept a prompt of 40,001 characters | `npx vitest run test/property.test.ts` | KILLED |
| src/shared/validation.ts | accept 21 files | `npx vitest run test/property.test.ts` | KILLED |
| src/shared/validation.ts | allow a leading dash in file paths | `npx vitest run test/property.test.ts` | SURVIVED |
| src/shared/validation.ts | skip the run id regex when parsing events | `npx vitest run test/property.test.ts` | KILLED |
| src/main/runs/run-store.ts | report every terminal status as running | `npx vitest run test/status.test.ts` | KILLED |
| src/main/runs/run-store.ts | remove the gate branch | `npx vitest run test/status.test.ts` | KILLED |
| src/main/runs/run-store.ts | remove the stale check | `npx vitest run test/status.test.ts` | KILLED |
| src/main/runs/run-store.ts | drop the run id guard in loadRun | `npx vitest run test/status.test.ts` | KILLED |
| src/shared/text.ts | skip OSC stripping | `npx vitest run test/text.test.ts` | KILLED |
| src/shared/text.ts | skip bidi and zero-width reveal | `npx vitest run test/text.test.ts` | KILLED |
| src/main/engine/command.ts | enable the shell | `npx vitest run test/command.test.ts` | KILLED |
| src/main/engine/command.ts | remove the maxBytes cap | `npx vitest run test/command.test.ts` | KILLED |
| src/main/engine/command.ts | skip the timeout SIGTERM kill | `npx vitest run test/command.test.ts` | KILLED |

## Survived mutations

Each survivor is a real gap. The assertion below kills it.

### src/shared/validation.ts: allow a leading dash in file paths

Missing test: Call `validateStartRequest({ ...validRequest, files: ["-x.ts"] })` and assert it throws `files must be a list`, so a path cannot be mistaken for a command flag.

