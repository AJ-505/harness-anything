# Architecture critique: Electron build

Scope: `apps/desktop`. At review time, the main entry, preload and IPC handlers are absent. `package.json:4` points at `dist-electron/main/index.js`.

## 1. Five most likely failures, in order

**1. The tailer loses every partial line, and the run library parses every full log.**
`tailer.ts:72-74` creates the `JsonlCarry` inside `tailEvents` and returns `offset: size`. The residual bytes are dropped. When a 250 ms poll lands mid-line, the next read starts after the partial bytes, the line fails to parse, and the event is gone.
`run-store.ts:103` also calls `tailEvents(file, 0)` for every run in `scanRuns`, and `:168` parses the whole log again on open. Requirement 2.3 forbids this. A 200-run folder with large logs stalls main, which serves IPC.
Fix: return the residual offset, and keep one `JsonlCarry` per `RunWatcher`. Add a property test that appends the same bytes in random chunks and asserts the same events. For the list, add `readHeadTail(file, bytes)`.

**2. The status model freezes and invents states.**
`deriveStatus` (`run-store.ts:77-96`) reads report, gate, progress, then nothing. Four false results:
- `gate.json` exists: status is `awaiting_approval` forever (`:86`). After approval it still says "needs you".
- A report forces `stage: "done"` (`:85`), so a failed run draws a complete stage rail.
- `cli-result.json`, `mcp-result.json`, `cancel-request.json`, `run_finished` and the last event are ignored. A cancelled run reads `unknown`, and so does a run with events but no `progress.json`.
- `STALE_MS = 90_000` (`:9`) is measured against the last event, not a heartbeat. Real turns exceed 90 s with no event, so live runs flip to `stale`.
Fix: one ordered resolver, tested against every fixture: `run_finished`, `report.json`, `cli/mcp-result.json` (later `finished_at` wins), gate ready without a decision, `progress.json`, last event. Use `providers.turnStallMs` (600 s default) and the words "no recent activity (app estimate)".

**3. The provider screen is demo data shown as live.**
`providers/registry.ts:2,9` returns `demoProviders`. `demo.ts:206-319` reports seven CLIs as `installed: true` and `auth: "signed-in"` with invented versions. Requirement 13.1 requires `doctor --providers --json`, and 13.2 requires UNKNOWN to read "could not confirm". This is a toy simulation presented as real.
Fix: `doctor()` runs the CLI and a pure mapper builds `ProviderView[]`. Keep demo data only when `engine.found === false`, behind a visible banner: "Sample data. No engine found." The registry must not import demo data.

**4. The path guard guards a different folder than the artifacts.**
`run-store.ts:172-176` lists artifacts under `runs/<id>`, but `safeArtifactPath` (`:189-191`) roots the guard at `.osa/runs/<id>`. Every artifact fails, and `readArtifact` can only reach state files. Also `resolveInsideSync` (`path-guard.ts:14-19`) skips `realpath`, so a symlink escapes. Design §8.2 requires `realpath`.
Fix: `artifactRoots(repoDir, runId)` returns both roots, and a path passes only if its real path is inside one of them. Make it async and test with a symlink and `..`.

**5. The engine boundary leaks discovery, environment, Node identity and children.**
- On Windows, `findOnPath` returns `harnessify.cmd`, and `discover.ts:52` drops it, so a working install reads as no engine. `:64` returns on the first failed candidate, so a bad configured path hides a working one.
- `command.ts:22-29` replaces the user environment with a short allowlist. Design §3.2 says the user environment plus secrets. Provider CLIs need `APPDATA`, `LOCALAPPDATA`, `PATHEXT`, `XDG_*`, `SSH_AUTH_SOCK` and `SHELL`; a scrub causes auth failures that look like engine bugs.
- `discover.ts:43,82` resolves `node` twice. The `process.execPath` fallback is Electron, not Node.
- `command.ts:54-60` sets no process group, so a timeout leaves provider children alive. No concurrency cap exists; design §3.2 sets 4.
Fix: one `EngineRuntime { node, entry, env }` value threaded into every spawn. Check `node --version` major 22 or newer at discovery. On POSIX use `detached: true` and `process.kill(-pid)`. On Windows use `CREATE_NEW_PROCESS_GROUP`. Declare `let timer = null` before `finish`.

## 2. What is already right

- `DesktopApi` (`types.ts:178-192`) is one method per action, with typed arguments. Keep this shape.
- `validation.ts` checks run ids, commit refs, relative paths, the 40k prompt, 20 files and the 64-hex spec hash. Call it in main, not only in tests.
- `command.ts` uses `shell: false`, drains both streams, caps output, and treats a result as final only on close.
- `tailer.ts:17-42` decodes complete lines from raw bytes, so a split multibyte character is safe.
- `path-guard.ts:4-12` does `realpath` plus `relative`. That is the correct pattern.
- No code embeds the engine or spawns a provider. The CLI stays the only orchestrator.

## 3. Boundary checks

**Engine.** Pass on no embedding and no provider spawn. Fail on entry resolution: design §3.1 says resolve to `dist/cli/main.js`, and the code passes a PATH shim to `node`. Fail on `--json`: no start, gate or approve command exists.

**IPC.** Not built. One `ipcMain.handle` per `DesktopApi` key, no generic `invoke`, and `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Add one `assertSender(event)` that requires `event.senderFrame.url` to start with `app://`. Two argument holes exist. `readArtifact` takes `repoDir` from the renderer (`types.ts:190`); main must choose the root from its own run index. `saveSettings` accepts the whole object (`:189`), including `enginePath`, so a compromised renderer can point the app at any binary. Set it only by dialog. `index.html` has no CSP and Vite serves `http://localhost` in dev. Register `app://` and send the CSP header before the demo.

**Status.** Beyond failure 2: `RunSummary` (`types.ts:91-107`) has no `exitCode` or `exitName`, so Requirement 4.5 cannot render. `RunStatus` includes `stale` (`:7`), which invites showing an estimate as a status; Requirement 4.4 forbids that. `report.status: "stopped"` is valid per GAP-02, but `statusFromReport` (`run-store.ts:41`) drops it, so the run falls through to `progress.json`.

**Providers.** Pass on no credential handling: no token read, no OAuth, no proxy. Pass on keeping the transport ladder inside the engine. Fail on honesty: static `auth` and `transport` imply the app tested something. `grantConsent(providerId)` (`types.ts:187`) is not restricted to `kiro-cli`, and `settings.ts:70` hardcodes consent `version: 1`, so a terms change never re-asks. Requirement 13.6 and proposal §4.9 require the re-ask. `demo.ts:299` paraphrases the Kiro clause; show the exact quote.

**Docs versus proposal.** Four:
1. The proposal supersedes design §2 and rejects Electron, yet this build is Electron. Record the decision or the work is off-spec.
2. Design §3.1 and Requirement 1.5 forbid bundling the engine. Proposal §3.5 requires a bundled runtime. `discover.ts` implements only the first. Decide before packaging.
3. Requirements 14.8-14.10 require `safeStorage` for engine secrets. No SecretStore exists, and proposal §4.5 covers only provider credentials. Requirement 14 cannot pass.
4. `shared/types.ts` drops `defaulted` assumptions from `GateView` (Requirement 5.2) and adds `decision: "changes"`, which GAP-04 has no flag for. `StartRunRequest` carries `policy` and `budgetUsd`, but design §3.2 lists no engine flag for either. A control the engine ignores is a fake control.
Also `demo.ts:140,153` emits stage `plan`, which is not in `Stage`. `stageFrom` silently maps it to `intake`.

## Top 3 fixes before demo

1. **Fix the tailer and list reads.** Return the residual offset, keep the carry per watcher, add the property test, and read only head and tail in `scanRuns`.
2. **Replace `deriveStatus`.** Use the ordered resolver and a fixture table test. Read `run_finished`, `report.json` and `cli/mcp-result.json`. Keep the real stage. Use 600 s and the "app estimate" wording.
3. **Build the IPC gate before the renderer.** One handler per `DesktopApi` key, sender check, context isolation, sandbox, and a main-owned `repoDir`. Then wire the registry to `doctor`.
