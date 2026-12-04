# Security critique: Harnessify desktop

Scope: `apps/desktop`, 3 Dec 2026. Line numbers are from that snapshot. Design 8.1 and RUNE 6.6 describe the right controls; the tree does not.

## Verdict

Three escapes are present: a symlink read (S1), renderer-controlled code execution (S2) and flag injection in run arguments (S3, live once `run:start` spawns). The untrusted-text path is partial (S4). `run:start` (ipc.ts:55) never starts a process, so the spawn path is not exercised by the app.

## Findings

**S1 Critical, artifact and PRD reads follow symlinks.** `artifact:read` (ipc.ts:139) calls `safeArtifactPath` (run-store.ts:200), which uses `resolveInsideSync` (path-guard.ts:14) and does no `realpath`. The async guard exists and is tested at test/path-guard.test.ts:38, but is not wired. `loadRun` reads `runs/<id>/baby-prd.md` with a plain join (run-store.ts:121, 174). Exploit: a cloned repo has `baby-prd.md` symlinked to `~/.ssh/id_rsa`; the title and artifact view return the key. Fix: delete the sync guard, make `safeArtifactPath` async, realpath each run root and assert it is inside `<repo>/.osa/runs` or `<repo>/runs`; cap the read at 5 MB on the open fd.

**S2 Critical, renderer arguments become code.** `settings:set` (ipc.ts:127) saves any object; `load` merges it with a type assertion (settings.ts:29-43) and `save` spreads it (settings.ts:46). `enginePath` is what `discoverEngine` runs as `node <path> --version` (discover.ts:45, 57). Discovery has no caller yet, so that execution is latent, but the demo needs discovery and a stored path is already accepted. Exploit: a renderer script stores `/tmp/x.js` now, and gets execution as the user when discovery is wired. `runs:list` and `runs:open` (ipc.ts:40-52) take any `folder`/`repoDir`. Fix: allowlist folders opened through a dialog; validate Settings field by field; accept `enginePath` only from a main-process dialog and confirm the first run.

**S3 Critical (latent), prompts and files become flags.** `validateStartRequest` (validation.ts:54-77) accepts `prompt: "--yes --accept-risky"` and `files: ["--repo-dir"]`. `unattended` comes from the renderer (validation.ts:75) and will turn on `--yes --accept-risky`. `run:start` (ipc.ts:55-75) writes a fake summary only, and drops `level`, `files`, `policy` and `budgetUsd`, so the bug is live the hour spawn is wired. Fix: reject prompts that start with `-`, are one word, or start with `watch|status|resume|cancel`; reject `-` or outside files; use the prompt-file gap; confirm `unattended` in main. If spawn is not wired, disable Start.

**S4 High, terminal text is unfiltered and the hostile fixture cannot pass.** `SafeMarkdown` now escapes raw HTML, runs DOMPurify last and shows images as text (SafeMarkdown.tsx:42-72), which is good. But no code handles ANSI, OSC 8/52, bidi or zero-width characters. Logs are text nodes today, so OSC 52 is inert, but any ANSI-to-class mapper added later will interpret attacker bytes, and U+202E still spoofs "Approve" because it is not tokenized. CSP allows `style-src 'unsafe-inline'` (protocol.ts:8); `safeHref` allows http (SafeMarkdown.tsx:17) and `onLinkClick` is never wired, so links are inert and show no address. Fix: add `untrusted.ts` (SGR-only ANSI, OSC stripper with BEL, ST and split chunks, bidi/zero-width tokens, 20k clamp) and use it on every log and title; drop `'unsafe-inline'`; require https; add `hostile-run` and a jsdom test for no script, no fetch, unchanged clipboard and visible tokens.

**S5 High, Kiro consent is a timestamp, not consent to the terms shown.** `grantKiroConsent` writes `{at, version: 1}` (settings.ts:70); `getConsent` reads only `at` (settings.ts:60); `providers:consent` takes no terms hash (ipc.ts:121); `providersWithConsent` checks presence only (registry.ts:11). Exploit: the exact quote changes to a prohibition, and the old grant keeps Kiro enabled with no new sheet. `isEnabled` (Providers.tsx:41) ignores consent. Fix: hash the exact quote, `checkedAt`, note and app version; store `{termsHash, accepted, at}` in userData; invalidate on mismatch; include consent in `isEnabled`; test the change.

**S6 High, `extra` env reintroduces code execution.** `minimalEnvironment` applies `...extra` after the allowlist (command.ts:56). A caller can pass `NODE_OPTIONS=--require /tmp/x.js`, `NODE_PATH`, `LD_PRELOAD` or `DYLD_INSERT_LIBRARIES` into the process that holds secrets. Fix: reject these keys, allow only a fixed provider-secret list, and build env at the spawn site.

**S7 High, reads and strings are unbounded.** `scanOne` reads the whole log with `tailEvents(eventsFile, 0)` (run-store.ts:115); `loadRun` does the same, then keeps 5000 (run-store.ts:179). `tailEvents` allocates `size - offset` (tailer.ts:72), and `JsonlCarry` grows until a newline. `titleFrom` returns a full heading (run-store.ts:75). Fix: list reads first 4 KB and last 8 KB; load reads last 2 MB at an offset; cap lines at 256 KB, carry at 1 MB, state JSON at 1 MB, titles at 200, bodies at 20k.

**S8 Medium, git ref hardening has no code.** `isCommitRef` is duplicated (validation.ts:20, path-guard.ts:22). No git caller exists, so Requirement 6.10 is untested. Fix: one guard, one `gitDiff(from, to)` running `git diff --end-of-options <from> <to> --`, and a test with `--output=/tmp/pwn`.

**S9 Medium, sender and link checks are string tests.** `trustedSender` accepts any frame starting `app://bundle/` or `http://localhost:5173/` (ipc.ts:16-18); it does not compare to the main frame and trusts localhost in packaged builds. `VITE_DEV_SERVER_URL` loads any URL with the preload attached (index.ts:40-42). `shell:open-external` tests `/^https:\/\//` (ipc.ts:148), which accepts a URL that carries credentials in its userinfo part (the text before the host) and accepts control characters. Fix: compare `senderFrame === mainWindow.webContents.mainFrame`; allow localhost only when `!app.isPackaged`; parse URLs, require `https:`, reject credentials and control characters, and confirm the address.

**S10 Medium, no fuses and no packaging config.** `package.json` has no electron-builder or `@electron/fuses`; defaults keep `RunAsNode`, `NODE_OPTIONS` and inspect enabled. Exploit: `ELECTRON_RUN_AS_NODE=1 ./harnessify` or `NODE_OPTIONS=--require` on the shipped binary. Fix: an `afterPack` fuses step with the Requirement 18.2 list, and a CI fuse check.

**S11 Medium, provider status is demo data shown as live.** `providers:doctor` returns `demoProviders` (ipc.ts:116). Seven providers show `installed: true`, a fabricated version and `auth: "signed-in"` (demo.ts:214-302). A judge with no CLIs sees "Signed in". Fix: when the engine is absent, set `auth: "could-not-confirm"` and `installed: false`, label the table "demo", and never show "Signed in" without doctor output.

## The Claude `bypassPermissions` problem

No `bypassPermissions` string exists here, but that is not a pass. `StartRunRequest.policy` is validated (validation.ts:64) and stored in the gate, yet no code maps it to a flag or env. The engine's Claude adapter still uses `bypassPermissions` (RUNE 4.6). A user who selects `read` gets the engine default, and with Claude that is full bypass. The UI asserts a policy the system does not enforce.

Add `buildEngineArgs(request)` that maps `read|workspace|trusted` to explicit flags and env, and fails closed when the engine cannot honor it. Forbid `bypassPermissions` and `--dangerously-skip-permissions` in `src/` with a test. Until the integration lands, label the policy "recorded, not enforced" and never pass `--yes` or `--accept-risky` without a confirmation in main.

## Must fix before the demo

1. **S1**: realpath every run root and artifact; fixture needs a symlink and an outside path.
2. **S2**: validate Settings by field, take `enginePath` only from a dialog, allowlist folders.
3. **S3**: block `-` prompts and files, or disable Start; do not claim a budget the app does not apply.
4. **S4**: ship the ANSI/OSC/bidi sanitizer, the strict CSP and the hostile fixture test.
5. **S5**: bind Kiro consent to a terms hash, and re-ask on change.

## What is already right

No code reads `~/.claude`, `~/.codex/auth.json` or a Kiro token store. There is no OAuth flow or proxy. `telemetry` is forced false (settings.ts:35, 46). `command.ts` uses argv with `shell: false`, kills the process group, caps on bytes and completes UTF-8 at the cut. The `app://` handler decodes, then rejects escapes (protocol.ts:32-38). The renderer sets context isolation, sandbox and no Node integration (index.ts:27-30). Keep these.
