# Guardrails

This build follows one rule: a defect is not fixed until the class of defect is blocked.

| Defect class | Structural guard | Test or check |
|---|---|---|
| A partial JSONL line is lost between polls | `JsonlCarry` is carried in `TailBatch` and reused by `RunWatcher` | `tailer.test.ts` "keeps a partial line across two polls"; `property.test.ts` arbitrary chunking |
| A path escapes a run folder | `resolveInside` uses `realpath` and `path.relative`; `safeArtifactPath` validates the run id and checks both artifact roots | `path-guard.test.ts`, `guardrails.test.ts` |
| A symlinked artifact escapes | IPC artifact reads use the async `resolveInside`, not the sync helper | `path-guard.test.ts` symlink cases; `ipc` review |
| Output caps count characters, not bytes | `command.ts` accumulates buffers and caps by byte count, trimming an incomplete UTF-8 tail | `command.test.ts` multi-byte cap |
| A timed-out child leaks grandchildren | `command.ts` spawns detached on POSIX and kills the process group; Windows uses `taskkill /T` | `command.test.ts` survivor check |
| A shell metacharacter becomes a command | Every spawn uses an argv array with `shell: false`; the preload has one method per action | `command.test.ts` `$(touch /tmp/pwned)`; `guardrails.test.ts` |
| A provider credential is read | No credential path appears in `src`; the app only launches vendor auth | `guardrails.test.ts` credential scan |
| A user prompt starts with a flag | `validateStartRequest` rejects leading dashes and reserved verbs; files reject leading dashes | `property.test.ts`, `guardrails.test.ts` |
| The gate approves an unseen risk | `shared/gate.ts` is the single predicate; `GateDialog.tsx` uses the same rule; the property test uses the shared predicate | `property.test.ts`, `guardrails.test.ts` |
| An early gate click is lost during load | The gate is cleared only when the selected run id changes (`lib/gateSelection.ts`) | `gate-selection.test.ts` |
| An inline boot script is blocked by the CSP | The theme boot script is an external file loaded before the module | `renderer-guards.test.ts` CSP cases |
| Kiro consent survives a terms change | The consent record includes `termsVersion`; `providersWithConsent` checks it | `settings` review; add a consent-version test |
| A demo provider looks signed in | The UI must label demo data; the engine doctor is the source of truth | component review |
| A warning is ignored by lint | Oxlint runs with `--deny-warnings`; warnings fail the build | `package.json` `lint` script, `verify` |
| A test passes because it asserts the implementation | Mutation testing mutates critical modules and requires a failing test | `scripts/mutation-test.mjs`, `docs/MUTATION-REPORT.md` |

## Commands

```bash
cd apps/desktop
npm run lint          # oxlint --deny-warnings
npm run typecheck     # tsc --noEmit
npm test              # vitest
npm run build         # main + renderer
npm run verify        # lint, typecheck, test, build
node scripts/mutation-test.mjs
```

## Policy on permission bypass

`bypassPermissions` / `dangerously-skip-permissions` is a real workflow and is allowed.
It is never the default and never hidden. The default is `workspace`. A run may use
`trusted` only when the user selects it, and the run header must show it. The app must not
silently inherit a provider default. The guardrail is a visible policy, not a ban on the
feature.
