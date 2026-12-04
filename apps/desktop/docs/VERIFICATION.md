# Verification

Date: 3 December 2026. Build window: about 2 hours.

## Automated checks

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass. Oxlint with `--deny-warnings`, React, JSX a11y, Vitest, Node, Promise and Import plugins |
| Typecheck (app) | `tsc -p tsconfig.json --noEmit` | Pass |
| Typecheck (tests) | `tsc -p tsconfig.test.json --noEmit` | Pass |
| Unit, property, security and reliability tests | `npm test` | 111 passed, 11 files |
| Production build | `npm run build` | Pass. Main `tsc`, renderer Vite |
| Mutation testing | `node scripts/mutation-test.mjs` | 19 of 20 killed; 1 equivalent on POSIX (absolute-path check on Windows drives) |

The test suite covers:

- JSONL carry across polls, CRLF, split UTF-8, malformed lines, truncation, unreadable files.
- Status derivation from report, gate, progress, stale heartbeat, and terminal stage.
- Run scanning and ordering, artifact roots, symlink escape, path traversal, NUL, Windows drive path.
- Gate invariant: every risky assumption must be accepted or corrected; no second approval.
- Real `SafeMarkdown` rendering with a hostile corpus and a 50-run property test.
- IPC sender allowlist, start-request guards, settings guards, Kiro consent version expiry.
- CLI shims for Claude, Codex and Gemini; argv-only spawn, no shell injection, timeout kill,
  byte cap, stderr, exit code, no leaked child.
- Structural guardrails: no shell, no unsafe Electron flags, no credential paths, no
  `dangerouslySetInnerHTML` outside `SafeMarkdown`, no approval shortcut in `RunDetail`.

## Renderer verification

The renderer runs in the live Electron window, started with `--remote-debugging-port=9222`.
Captures and checks go through the DevTools Protocol, using `scripts/capture.mjs`.

Live proofs on 4 Dec 2026:

- Early gate click: Open gate was pressed 245 to 271 ms after reload. The approval dialog stayed
  open in every sample over 3 seconds.
- Light theme: chosen in Settings from Dark. The `dark` class was removed, the choice survived a
  reload, and Dark restored the original look.
- Renderer console: zero errors or warnings in a 10 second window after reload.

The screens in `docs/screens` are from the earlier design. The T3-copy captures are over the
400 KB limit and are not committed.

## What was not verified

- Live Electron 44.10.1 was launched from the built bundle. The 45 binary download stalled, so
  44.10.1 is the verified runtime. The window loaded `app://bundle/index.html` and rendered the
  thread view.
- No real engine spawn, no real ACP or SDK session, no provider login.
- No packaging, signing, notarization or updater. No installer was built.
- No macOS or Windows run. The UI was rendered in Linux Chrome.
- No screen reader pass. Accessibility was checked through structure and lint, not NVDA or
  Narrator.
- Provider auth and versions are fixtures. The UI labels them as demo data.

## Defects found and blocked

| Defect | Guard |
|---|---|
| A partial event line was dropped between polls | Carry is part of `TailBatch`; `RunWatcher` reuses it; cross-poll test |
| Artifact path resolved under the wrong root | `resolveArtifactPath` checks `runs/<id>` and `.osa/runs/<id>` |
| Sync path guard skipped `realpath` | Artifact reads use the async `resolveInside`; symlink artifact test |
| Output cap counted characters, not bytes | Buffer-based cap with UTF-8 tail trimming; multi-byte cap test |
| Timed-out child left grandchildren | Detached process group and tree kill; survivor check |
| Run detail offered "Approve as written" | Removed; only the gate can approve; guardrail test |
| Kiro consent did not expire on a terms change | Consent stores `termsVersion`; guardrail test |
| Provider demo data looked live | Demo banner on the provider page |
| An early Open gate click was lost during load | Gate cleared only when the run id changes; `gate-selection.test.ts` |
| An inline boot script was blocked by the CSP | Theme boot is an external file; `renderer-guards.test.ts` |

## Commands for a reviewer

```bash
cd apps/desktop
npm install
npm run verify
node scripts/mutation-test.mjs
```

The live proofs are listed in the renderer verification section above.
