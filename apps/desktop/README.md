# Harnessify Desktop

A native-feeling Electron control room for Harnessify runs. This is a vertical slice built
in the 3 December 2026 build window. It is pinned to Electron 44.10.1 for this build; the 45
binary download stalled on the build machine. It is usable as a demo and as the base for the full app.

## What works

- Run library with `Needs you`, `Running`, `Recent`, status shapes, keyboard navigation.
- Run detail with an eight-stage rail, structured timeline, evidence rail, cost and seats.
- Approval gate as a full page. Approve stays disabled until every risky assumption is
  accepted or corrected and the "Not covered" section is opened. The spec hash is shown and
  checked. Reject requires a reason.
- Providers table with transport, auth, terms, capabilities, consent state and last check.
- Kiro consent sheet with the exact pricing FAQ quote and a one-time acknowledgement.
- Settings page with engine path, theme, notifications, update check and privacy statement.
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
| Right panel | Evidence: changes, tests, review, cost |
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
- Live Electron 44.10.1 was launched and the window rendered the app. The 45 binary download
  stalled, so 44.10.1 is the verified runtime. Renderer screenshots also come from headless
  Chrome against the built bundle.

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

## Visual direction

The UI copies the T3 Code desktop shell: near-black canvas, compact 13px type, a project and
thread sidebar with search, a single-line thread header, a blue primary action, and a composer
docked under the thread. OSA runs take the place of T3 threads. T3 Connect, analytics and the
hosted services are not included.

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

![Electron live](docs/screens/electron-live.png)
