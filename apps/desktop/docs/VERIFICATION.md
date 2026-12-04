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

The renderer was built and served from `dist-renderer` on `127.0.0.1:8790`. It was loaded in
headless Chrome, not Electron, to avoid the memory cost of a live Electron process.

Screens captured at 1440 px wide (headless Chrome) plus the live Electron window:

- `docs/screens/run-detail.png`: run list, stage rail, gate card, timeline, evidence rail.
- `docs/screens/gate.png`: full gate page, four risky assumptions, disabled approve, non-goals.
- `docs/screens/providers.png`: provider table, terms, capabilities, Kiro consent, disabled list,
  and the demo-data banner.
- `docs/screens/electron-live.png`: the live Electron window at 1920 px, captured through the
  DevTools Protocol from the running app.

DOM check: the approve button has `disabled=""` while assumptions are unresolved.

## What was not verified

- Live Electron 44.10.1 was launched from the built bundle. The 45 binary download stalled, so
  44.10.1 is the verified runtime. The window loaded `app://bundle/index.html` and rendered the
  run detail.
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

## Commands for a reviewer

```bash
cd apps/desktop
npm install
npm run verify
node scripts/mutation-test.mjs
```

Open `docs/screens/run-detail.png`, `docs/screens/gate.png` and `docs/screens/providers.png`.
