# Harnessify Desktop

A native-feeling Electron control room for Harnessify runs. This is a vertical slice built
in the 3 December 2026 build window. It is pinned to Electron 44.10.1 for this build; the 45
binary download stalled on the build machine. It is usable as a demo and as the base for the full app.

## What works

- Sidebar with search, card rows for each run, and Working and Settled shelves.
- Thread view with a header, a structured timeline and a docked details panel.
- Approval gate as a dialog. Approve stays disabled until every risky assumption is
  accepted or corrected and the "Not covered" section is opened. The spec hash is shown and
  checked. Reject requires a reason.
- Providers panel with transport, auth, terms, capabilities, consent state and last check.
- Kiro consent dialog with the exact pricing FAQ quote and a one-time acknowledgement.
- Settings with engine path, theme (Dark, Light or System, applied at once and kept after a
  reload), notifications, update check and privacy statement.
- Command palette (`Cmd/Ctrl+K`).
- Demo data for four runs: gate, running, completed and failed.

## T3 mapping

| T3 Code | This app |
|---|---|
| Project | A repository folder under `apps/desktop` data |
| Thread | An OSA run |
| Thread title | The run title from the PRD or report |
| Thread status | OSA run status: needs you, running, done, failed |
| Composer | Starts a new OSA run |
| Details panel | Evidence: changes, tests, review, cost |
| Approval dialog | The OSA gate |
| Provider settings | The agent registry and Kiro consent |

T3 Connect, analytics, hosted teams, hosted billing and the marketing site are not included.
The PR and terminal controls are not wired in this slice.

## What is stubbed

- `run:start` creates a demo run in memory. It does not spawn the CLI yet.
- Provider detection returns fixture states. The engine `doctor` is the real source.
- Gate approval updates the in-memory demo run. The real command is not wired.
- No packaging, signing or updater. `electron-builder` is not installed.
- No live ACP or SDK transport. The engine is the intended ACP client; the app only observes
  and commands it.
- Renderer screenshots come from the live Electron window over the DevTools port, not from a
  headless browser.

## Commands

```bash
cd apps/desktop
npm install
npm run lint          # oxlint --deny-warnings
npm run typecheck     # tsc --noEmit
npm test              # vitest
npm run build         # main + renderer
npm run verify        # lint, typecheck, test, build
node scripts/mutation-test.mjs
```

`npm start` launches Electron. Do not run it on a low-memory machine.

To capture the live window, start Electron with `./node_modules/.bin/electron --remote-debugging-port=9222 .`
and run `node scripts/capture.mjs --out shot.png --width 1020 --height 579 --scale 1.8`. Add
`--theme dark` or `--theme light` to force a theme. Without it, the app's own theme is used.
Add `--eval "<js>"` to print a value from the page.

## Visual direction

The renderer copies the T3 Code UI literally. It uses T3's stack: Tailwind v4, Base UI and
lucide. Tokens and primitives are copied from T3 into `src/renderer/index.css` and
`src/renderer/components/ui`. OSA runs take the place of T3 threads. T3 Connect, analytics and
the hosted services are not included.

## Architecture

```
src/main       Electron main, app:// protocol, IPC, engine discovery, run store, tailer
src/preload    one typed method per action; no generic invoke
src/renderer   React UI; no Node, no remote content
src/shared     types, validation, gate predicate, text safety, demo fixtures, security
test           unit, property, security, shim reliability and guardrail tests
docs           critiques, pre-mortem, test critique, mutation report, guardrails
```

The app never embeds the engine. The intended path is a child process with an argv array,
`--json`, and the append-only event log. The current slice reads run folders and demo data.

Security posture:

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- Custom `app://bundle` protocol with CSP; navigation and new windows denied.
- One preload method per action; every handler checks the sender and validates arguments.
- Artifact paths use `realpath` and a relative-path check inside `runs/<id>` or
  `.osa/runs/<id>`. Symlinks outside are rejected.
- Markdown is escaped and sanitized. Remote images are not fetched. Links are shown as text.
- ANSI OSC 8/OSC 52 and bidi/zero-width characters are stripped or revealed.
- No telemetry, no remote fonts, no analytics.

## Guardrails

See [docs/GUARDRAILS.md](docs/GUARDRAILS.md). Every bug class has a test, a lint rule, or a
single shared helper. Oxlint runs with `--deny-warnings`. Mutation testing runs from a script
and does not add a dependency.

## Demo views

Append `?view=gate` or `?view=providers` to the renderer URL to open those screens directly.

The screenshot below is from the earlier design, before the T3 copy. Captures of the current UI
are not committed yet, because each one is over the 400 KB limit for `docs/screens`.

![Earlier design, live Electron](docs/screens/electron-live.png)
