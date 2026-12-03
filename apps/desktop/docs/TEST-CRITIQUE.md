# Test critique

94 tests pass in 7.0 s. Security coverage is the problem.

I read the tests and their targets: `runs/*`, `engine/*`, `ipc.ts`, `settings.ts`, `protocol.ts`, `shared/*`, `preload`, `SafeMarkdown`. I ran the suite and proved one escape with the built module.

## 1. Weak, tautological, or self-referential tests

- `sanitizer.test.ts:17` defines its own `sanitizeMarkdown`, with `img` and `src` allowed, and never imports `SafeMarkdown.tsx`. Line 77 says no production component exists, but it does. This tests a policy copy that differs from production.
- That test claims to strip every payload, but its config emits `<img src="data:image/svg+xml,...">`. `assertNoDanger` checks only `javascript:`, `vbscript:`, `on*` and a few tags, with no `data:` or `srcdoc` rule.
- `provider-shims.test.ts` imports nothing from `src`. It tests fixtures, not the app, and would pass with all production code deleted.
- `property.test.ts:229` builds `expected` from `riskyAssumptions`, then asserts `canApprove`, which calls the same function. The oracle mirrors the implementation. Line 233 repeats it.
- `property.test.ts:36` flushes a trailing partial line. Production `tailEvents` never flushes, so the property proves behaviour the app does not have.
- `path-guard.test.ts:100` asserts the `.osa` fallback for a file that does not exist. It passes even if the `runs/` root is deleted, so it proves the fallback branch, not precedence.
- `path-guard.test.ts:81` is conditional. On POSIX it always takes the `target` branch, so Windows resolution is never exercised.
- `status.test.ts:128` enshrines a fixture whose last event is year 2999 as "running". Future timestamps are clock skew, but the test locks in the wrong result.
- `guardrails.test.ts:24` is regex scanning. `shell:!0` and `globalThis["eval"]` bypass it. It is a tripwire, not proof.

## 2. Missing edge cases in security paths

- **IPC sender:** `trustedSender` (`ipc.ts:17`) has no test. No case for `app://evil`, `app://bundle.evil`, `http://localhost:5174`, `https://localhost:5173`, `file://`, or a null frame.
- **Artifact roots:** no test for `runs/` versus `.osa/` precedence, a directory, the 5 MB cap, or `truncated`. I proved a hole: `safeArtifactPath` uses `resolveInsideSync`, which never calls `realpath`. With `link.md -> /etc/hostname`, it returned the symlink and `existsSync` accepted it. The async guard rejects this.
- **`run:start`:** `repoDir` is only checked as a non-empty string. `ipc.ts:67` does not check absolute or directory, unlike `runs:list` and `runs:open`.
- **Settings:** `validateSettings` has no test. `SettingsStore.load` (`settings.ts:37`) spreads the file with no validation, so a hand-edited file can put any type in `theme` or `enginePath`. Only save validates. No corrupt-JSON test.
- **Kiro consent:** no test. Nothing proves that stale `termsVersion` revokes consent, that a malformed file denies, or that a grant writes the current `KIRO_TERMS_VERSION`.
- **Prompt and argv:** `property.test.ts:188` tests length only. No test for a leading `-`, whitespace then `-`, reserved `watch|status|resume|cancel`, dash-prefixed `files`, or budget `0`, `NaN`, `Infinity`, `10001`. NUL and control characters are not rejected today and are untested.
- **ANSI and bidi:** no C1 `0x9B`, DCS, OSC ended by `ESC \`, or lone `ESC`. `SUSPICIOUS` misses U+2028, U+2029, U+2060-2064, soft hyphen and tag characters.
- **Markdown:** no test of the real component. No test that image alt text is escaped, that raw HTML becomes `md-raw`, that `javascript:` yields label text, or that images never render as `img`. `SafeMarkdown.safeHref` allows `http:`, while `text.ts:20` and `ipc.ts:172` allow only `https:`. A rendered http link opens, then `shell:open-external` rejects it.
- **Protocol:** `registerAppProtocol` is untested and `resolveRendererFile` is dead code. Renderer-root symlink escape is unchecked.

## 3. Property tests

The UTF-8 every-cut test (`property.test.ts:96`) is strong. The arbitrary-chunk test is real for boundaries, but its oracle shares the decoder, so it proves invariance, not correctness. No fixed `seed`, so CI failures are hard to reproduce; set `seed` and `verbose`. The path property uses `path.posix` only, so backslash and win32 semantics are unchecked. The hostile-markdown property only recombines a fixed corpus, so it cannot find a new sink class.

## 4. CLI shim tests

`command.test.ts` proves the shell part: argv array, no shell, sentinel file not created. Cleanup is good: PID files, wait, SIGKILL. The timeout test proves SIGTERM is ignored and SIGKILL lands. Gaps: no proof `minimalEnvironment` drops unknown secrets; no stdin test; no stderr cap; no signal-death case (`code` null, `timedOut` false); no grandchild kill; and the Unicode cap uses an even 1000 bytes, so `completeUtf8Length` never trims a partial character.

## 5. Prioritized improvements

| # | File | Change |
|---|------|--------|
| 1 | `test/safe-markdown.test.tsx` (new) | **Must add before demo.** Render real `SafeMarkdown` in jsdom with the hostile corpus. Assert no dangerous DOM, no `data:`, no `img`, correct links, escaped HTML. Delete the copy. |
| 2 | `test/ipc-security.test.ts` (new) | **Must add before demo.** Table-test sender predicate and artifact resolver: roots, precedence, symlink, 5 MB cap, directory. |
| 3 | `test/validation.test.ts` (new) | **Must add before demo.** Table-test leading dash, reserved commands, dash files, budget bounds, NUL and control chars, `repoDir` checks. |
| 4 | `test/kiro-consent.test.ts` (new) | Prove stale, future, missing and malformed `termsVersion` revoke consent, and a grant writes `KIRO_TERMS_VERSION`. |
| 5 | `test/path-guard.test.ts` | Add a `safeArtifactPath` symlink case and a root-precedence case with real files. Fix the sync guard to use `realpath`. |
| 6 | `test/command.test.ts` | Add env allowlist, stdin, stderr cap, signal death, grandchild kill, and a multi-byte cut at every byte. |
| 7 | `test/property.test.ts` | Independent gate oracle, fixed seed, backslash/win32 generator, no flush. |
| 8 | `test/run-store-status.test.ts` (new) | Prove `loadRun` rejects a malformed `gate.json` (cast unchecked; `validateGateView` unused), plus cancelled/stale order, future timestamps, root dedupe. |

## 6. Already strong, do not weaken

- Real-filesystem path tests: symlink outside and inside, traversal, absolute, NUL.
- Tailer: multi-byte carry, CRLF, long line, shrink and truncation, offset preserved on unreadable, carry across polls.
- Status: exact stale boundary both sides, unknown-stage fallback, terminal report precedence.
- The every-cut property, parser `never throws`, and the `parseEngineEvent` corpus.
- Argv injection with a sentinel, pipe drain, SIGTERM-then-SIGKILL timeout.
- `dangerouslySetInnerHTML` confined to `SafeMarkdown`, and the one-method-per-action preload.


Evidence: 94/94 pass. Reproduced with `node` against the built `run-store.js`: `safeArtifactPath(repo, "run-1", "link.md")` returned a path resolving to `/etc/hostname`.
