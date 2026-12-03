# Harnessify Desktop: Rune proposal

Status: proposal for review. Date: 2 December 2026, updated 3 December 2026.
Supersedes the stack and agent transport sections of `.kiro/specs/harnessify-desktop/design.md`.
The requirements in `.kiro/specs/harnessify-desktop/requirements.md` still apply unless this
document changes them.

## 1. Decision

Build a native desktop control room for Harness Anything with **Rune**, the Rust UI framework
from the OpenCode team. Run the **Harnessify CLI underneath** as the orchestrator and the only
source of truth. The CLI is also the **ACP client**. The app never talks to a provider.

Use this transport ladder for every downstream agent:

1. **ACP** when the vendor supports it and documents third-party clients.
2. **The vendor's official agent SDK** when ACP is not blessed but an SDK exists.
3. **A one-shot CLI adapter** only for compatibility, clearly marked, and never for auth.
4. **Nothing** when the vendor's terms are unclear or prohibit it.

Ship seven agents in v1, with Kiro behind a one-time terms acknowledgement:

| Agent | Transport | Why |
|---|---|---|
| Claude Code | Claude Agent SDK | Official SDK. Anthropic does not publish ACP. |
| OpenAI Codex | Codex app-server / SDK | Official embedding path with auth, history, approvals and streaming. |
| Gemini CLI | ACP | Native ACP mode in the open-source CLI. |
| Google Antigravity | ACP | Native `agy acp`, and the terms explicitly allow wrapping through ACP. |
| GitHub Copilot CLI | ACP | Official ACP server, public preview. |
| OpenCode | ACP | Native ACP, MIT. |
| Kiro CLI | ACP | Native ACP. Works with one consent. The pricing FAQ bans third-party harnesses that bypass native interfaces; see 4.9. |

Do not ship Cursor, Amp, Cline or Antigravity community wrappers in v1. Their vendor position is
unverified or the adapter is third-party. Add them only after a written vendor answer.

The app is **not** a generic chat client. It is an instrument for expensive, long-running,
multi-stage runs that need a human decision at one gate. The run is the primary object. The
transcript is evidence, not the product.

## 2. What the app is

### 2.1 The job

A person wants to turn a rough goal into reviewed, tested work without watching a terminal for
40 minutes. They need to know four things at a glance:

1. What is happening now.
2. What has been produced.
3. What needs their decision.
4. Whether the result is trustworthy.

The app answers those four questions. It does not try to be a better chat box.

### 2.2 The shape

```
Projects -> Runs -> Run detail -> Gate
```

A **project** is a folder with a git repository and an `osa.config.json`. A **run** is one pass
of plan, research, spec, gate, build, verify and review. A **gate** is the single approval point
after the spec and before the build.

The main surfaces:

- **Runs**: grouped by `Needs you`, `Running`, `Failed`, `Done`.
- **Run detail**: stage rail, live timeline, evidence rail, console.
- **Gate**: a full page, not a modal.
- **Providers**: which agents are installed, signed in, allowed, and what they can do.
- **Harness**: the adapt layer, token budget, candidate pieces and Prove results.
- **Memory**: project and global memory, with edit and forget.
- **Settings**: engine, appearance, notifications, updates, privacy.

### 2.3 Non-goals for v1

- A general chat app for any ACP agent.
- A code editor.
- A full terminal emulator.
- A model router or a model proxy.
- A hosted service.
- A marketplace.
- A mobile app.

The same engine and protocol can support those later. The v1 app should not.

### 2.4 Why not Electron or Tauri

| Option | Strength | Cost | Verdict |
|---|---|---|---|
| Electron 45 | Mature, one Chromium, Node in the main process, every desktop API solved | 80 to 100 MB download, high memory, a web runtime and a renderer security model to maintain | Rejected. The existing spec chose it for engine-language fit, but the app is text and diff heavy and does not need a DOM. |
| Tauri 2 | Small binaries, Rust backend, a mature updater and a large web ecosystem | Three webview engines, a Rust plus web split, WebKitGTK differences on Linux | Fallback. Keep the engine protocol and state model portable. If Rune blocks a release, port the shell. |
| Rune | Native GPU UI, one codebase, built-in Markdown, diff, tree and table, AccessKit, MIT | Pre-release, no semver, no updater, no terminal, a Rust-only team requirement | Chosen. It fits the content and the interaction model better than a webview. |

The choice is Rune because the app is closer to a native instrument than a web page. The
fallback is Tauri 2, not Electron, if Rune becomes a delivery risk. The engine, the event
schema and the domain model do not change in either case.

## 3. Architecture

### 3.1 The three planes

```
+----------------------------- Rune app (Rust) ------------------------------+
|  Shell: windows, menus, tray, notifications, deep links, updates          |
|  Views: Runs, Run detail, Gate, Providers, Harness, Memory, Settings      |
|  State: projects, runs, timeline, selection, filters, settings            |
|  Services: engine supervisor, run watcher, control client, git reader      |
+------------------------------------|---------------------------------------+
                                     | spawn, argv only
                                     v
+-------------------------- Harnessify CLI (Node 22) ------------------------+
|  Orchestrator: plan -> research -> spec -> gate -> build -> verify        |
|  Agent transport: ACP client, Claude SDK host, Codex SDK host, CLI shim    |
|  Policy: workspace roots, tool permissions, env scrub, budget, timeouts    |
|  Event log: .osa/runs/<id>/events.jsonl + report.json + artifacts          |
|  MCP server: memory, code index, evidence, harness tools                   |
+------------------|-----------------------------|---------------------------+
                   | ACP over stdio              | SDK / app-server
                   v                             v
        +---------------------+        +----------------------+
        | Gemini, Antigravity |        | Claude Code binary   |
        | Copilot, OpenCode   |        | Codex app-server     |
        | Kiro                |        |                      |
        +---------------------+        +----------------------+
```

### 3.2 Why the CLI is the ACP client

This is the most important boundary in the design.

If the app were the ACP client:

- Closing the app would kill or orphan every agent session.
- The same run could not execute in CI, a terminal, or a remote host.
- Permission policy would live in the UI, where it cannot be tested headlessly.
- The event log would not contain the agent session, so replay would be incomplete.
- The app would need a filesystem and terminal implementation for ACP v1, and a PTY.
- Every new client would duplicate the policy engine.

With the CLI as the ACP client:

- One policy engine, one event schema, one replay format.
- Runs survive the window. The app reattaches from the run folder.
- The app stays a view and control surface. It can be replaced without touching orchestration.
- Headless runs and desktop runs are the same code path.
- A fake ACP agent can test the whole pipeline in CI.

The app sees **normalized agent events**, not raw provider payloads. That keeps the UI stable
when a provider changes its wire format.

### 3.3 The control plane

The app starts a run by spawning the CLI with an argv array and no shell:

```
node <runtime>/cli/main.js "<prompt>" --repo-dir <dir> --run-id <uuid> --json
```

`--run-id` is new. It removes the race where the app must discover a run folder after the
process starts. The app creates the id, watches `.osa/runs/<id>/`, and can show the run before
the first token arrives.

Every other action is a short-lived command:

| Action | Command |
|---|---|
| Start | `harnessify "<prompt>" --repo-dir D --run-id ID --json` |
| Status | `harnessify status <id> --repo-dir D --json` |
| Gate | `harnessify gate <id> --repo-dir D --json` |
| Approve | `harnessify approve <id> --repo-dir D --spec-sha256 H [--accept N]... [--correct N=TEXT]...` |
| Cancel | `harnessify cancel <id> --repo-dir D` |
| Resume | `harnessify resume <id> --repo-dir D` |
| Doctor | `harnessify doctor --agents --json` |
| Config | `harnessify config validate --json` / `config schema --json` |
| Version | `harnessify version --json` |
| Memory | `harnessify memory ... --json` |

All commands are argv arrays. The Windows `.cmd` shim is never launched. On Windows the app
launches `node.exe` with the CLI's JavaScript entry.

The control plane is file-based and idempotent. The app sends an approve command. The CLI
records the decision in its control folder, then emits an event. The app never edits run files
to force a state. Cancel and resume have the same shape as the existing worktree CLI.

### 3.4 The observation plane

The CLI writes an append-only event log:

```
.osa/runs/<id>/events.jsonl
```

Each line is:

```json
{ "schema_version": 1, "at": "2026-12-02T15:00:00.000Z", "run_id": "...", "event": "...", "data": {} }
```

The app tails the log by byte offset. It uses `fs.watch` or `notify` plus a 250 ms poll
fallback. It holds a partial last line, strips a trailing CR, and reports a warning row for
malformed JSON. It never writes to the log.

A second set of small files holds snapshots:

```
progress.json, build-turns.json, suite-runs.json, parts.json, gate.json,
report.json, prd.lock.json, resume-state.json, cli-run.json, cli-result.json
```

The app reads `report.json` first for the final summary, then falls back to the last event.

### 3.5 Bundled runtime

The existing spec says the app never bundles the engine. That was right for a developer tool.
It is wrong for a desktop product.

The app should ship a **pinned engine runtime**:

```
Harnessify.app/
  Contents/
    MacOS/Harnessify
    Resources/runtime/
      node (or node.exe)
      cli/main.js
      providers.json
      schemas/
```

Rules:

- The bundled runtime is the default. A developer can point at a system engine in Settings.
- The app and the engine ship together. Schema versions always match.
- The engine is not modified at runtime. The app runs it as published.
- The runtime is signed with the app. On macOS it is notarized. On Windows it is Authenticode
  signed.
- Updates replace the runtime and the app together.
- The runtime version is shown in Settings and in every run header.

This removes the Node 22 and `npm install` prerequisite. It also removes a whole class of
"works on my machine" support tickets. The cost is roughly 100 to 180 MB per platform, which is
small next to the Rune binary and the installers.

Git remains a prerequisite. The first-run check verifies `git --version` and explains how to
install it.

## 4. Agent transport

### 4.1 One interface, three primary transports

The engine gets a new port:

```ts
export interface AgentTransport {
  readonly id: AgentId;
  readonly capabilities: AgentCapabilities;
  detect(): Promise<AgentInstall>;
  authMethods(): Promise<AuthMethod[]>;
  open(request: AgentSessionRequest): Promise<AgentSession>;
}

export interface AgentSession {
  readonly id: string;
  readonly provider: AgentId;
  readonly model: string | null;
  send(turn: AgentTurn): Promise<AgentTurnResult>;
  cancel(): Promise<void>;
  resume(sessionRef: string): Promise<void>;
  close(): Promise<void>;
  onUpdate(handler: (update: AgentUpdate) => void): () => void;
}
```

Implementations:

- `AcpTransport`: speaks ACP v1 and v2 over stdio. Uses the official TypeScript SDK.
- `ClaudeSdkTransport`: uses `@anthropic-ai/claude-agent-sdk`.
- `CodexSdkTransport`: uses `@openai/codex-sdk` and the Codex app-server.
- `CliTransport`: the current one-shot adapters, kept for compatibility.
- `FakeTransport`: replays a recorded session for tests and fixtures.

The rest of the engine does not know which transport is in use. It sees a session that emits
normalized updates and returns a turn result.

### 4.2 ACP version policy

ACP v1 is the stable baseline. ACP v2 is in Preview. The registry's protocol matrix on
1 December 2026 shows 42 agents, 41 successful initializations, and every reported agent on
protocol version 1. The engine should:

1. Send `protocolVersion: 1` by default.
2. Negotiate v2 only behind an opt-in flag and only when the agent returns v2.
3. Keep a v1 handler and a v2 handler side by side.
4. Treat v2 as additive. Do not drop v1.

ACP v2 removes the client filesystem and terminal methods and recommends client-provided MCP
servers instead. That makes the harness MCP server the main integration surface. It also means
the engine should not depend on intercepting every file write. It must compute diffs from git
before and after each turn.

### 4.3 Normalized updates

```ts
type AgentUpdate =
  | { kind: "message"; text: string; done?: boolean }
  | { kind: "thought"; text: string }
  | { kind: "tool"; id: string; name: string; toolKind: ToolKind; title: string; status: ToolStatus; input?: unknown; output?: unknown; diff?: string; locations?: string[] }
  | { kind: "plan"; id: string; entries: PlanEntry[] }
  | { kind: "usage"; inputTokens?: number; outputTokens?: number; costUsd?: number }
  | { kind: "permission"; id: string; title: string; options: PermissionOption[] }
  | { kind: "notice"; level: "info" | "warn" | "error"; text: string }
  | { kind: "state"; state: "running" | "idle" | "requires_action" | "unknown"; stopReason?: string }
  | { kind: "error"; code: string; message: string; retryable: boolean };
```

The engine maps these to two places:

- **Coarse events** in `events.jsonl`: session start, tool start and end, plan, permission,
  usage, error, session end.
- **A per-turn transcript** at `.osa/runs/<id>/agent/<turn>/transcript.jsonl`: message and
  thought chunks, coalesced every 100 ms.

The split keeps the main log small and replayable. The app tails the transcript for the live
view and reads the coarse log for the stage rail. On completion, the transcript is an artifact.

### 4.4 Provider registry as data

Provider support changes faster than the app. Keep it in a signed JSON manifest, not in Rust
code:

```json
{
  "schema": 1,
  "checked_at": "2026-12-02",
  "agents": [
    {
      "id": "claude",
      "label": "Claude Agent",
      "transport": "claude-sdk",
      "command": "claude",
      "blessing": "vendor-sdk",
      "auth": { "kind": "existing-login", "command": ["claude"], "api_key_env": ["ANTHROPIC_API_KEY"] },
      "terms": { "status": "conditional", "url": "https://code.claude.com/docs/en/legal-and-compliance", "note": "Unmodified binary. Sign-in in Anthropic's own flow. No token handling." },
      "capabilities": { "web_search": true, "images": true, "mcp": true, "resume": true, "subagents": true }
    }
  ]
}
```

The app and the engine read the same manifest. The app shows the terms status and the check
date. A new manifest can disable an agent without an app release. The manifest is signed with
the same key as the update feed. If the signature fails, the app uses the copy shipped in the
bundle.

### 4.5 Auth

Hard rule: **the app never holds a provider credential.**

- The app never reads `~/.claude`, `~/.codex/auth.json`, Kiro tokens, or any vendor store.
- The app never implements an OAuth flow for a provider.
- The app never proxies model requests.
- The app can trigger an auth method that the agent advertises.
- The app can launch the agent's own login command in a terminal.
- The app can pass an API key from the user's environment, but it does not store it.

ACP auth is a good fit. The agent advertises `authMethods` in `initialize`. The client either
calls `auth/login` with an advertised method id, or launches a terminal login command. The
agent owns the credential. The registry requires every listed agent to expose a working auth
method.

For Claude Code, use the Agent SDK and the unmodified binary. Anthropic permits an end user to
sign in to the unmodified binary with their own subscription, including when a platform hosts
it. It does not permit the app to offer claude.ai login, collect tokens, or route plan
credentials. The app must not cross that line. For new users, recommend an API key. For
existing Claude Code users, reuse the login that Anthropic's own flow created.

For Codex, the Codex app-server and SDK are the official embedding path. The user signs in with
`codex login` or an API key. The app triggers the vendor's flow and never sees the token.

For Gemini, Antigravity, Copilot, OpenCode and Kiro, the agent handles auth over ACP. Copilot's
`/login` is not available over ACP, so the onboarding step is "run `copilot` once, sign in,
then connect".

### 4.6 Permissions

The current Claude adapter uses `--permission-mode bypassPermissions`. That must stop.

Every turn gets a policy:

| Policy | Reads | Writes | Commands | Network | Use |
|---|---|---|---|---|---|
| `read` | repo | no | no | no | research, spec, review |
| `workspace` | repo | repo only | repo only, with allowlist | no | build |
| `trusted` | repo | repo only | repo only | allowlist | dependency install, explicit user approval |

The policy is enforced in the transport:

- **Claude SDK**: `permissionMode: "default"` plus `canUseTool` and `disallowedTools`. Never
  `bypassPermissions`. Use a `PreToolUse` hook to catch calls that an allow rule would skip.
- **Codex SDK**: `sandboxMode: "workspace-write"` and an approval policy callback. Never
  `danger-full-access`.
- **ACP v1**: answer `session/request_permission` from the policy. Never auto-approve `execute`
  or `edit` outside the workspace.
- **ACP v2**: the agent owns more of the permission loop. Rely on the agent's sandbox plus the
  harness's pre/post git snapshot and path checks. Record every tool call.

The engine scrubs its own secrets from the child environment. It passes only the provider's
auth variables and the minimum `PATH`, `HOME`, `TMPDIR` and locale variables. It does not pass
`OSA_GITHUB_TOKEN`, `GITHUB_TOKEN`, `S2_API_KEY`, `OPENALEX_API_KEY` or the semantic index key
to an agent.

Residual risk: a malicious or compromised agent binary can act with the permissions of its
process. ACP does not sandbox. v1 relies on the vendor's sandbox and post-hoc detection. A
container or VM isolation mode is a later hardening step, not a v1 claim.

### 4.7 MCP

The harness already has an MCP server (`osa mcp`). Every agent session gets it:

- Memory search and save.
- Code index search.
- Evidence lookup.
- Run status and artifact lookup.

This is how the harness gives every agent the same context without writing a custom prompt for
each vendor. It is also the recommended way to give an ACP v2 agent client-side tools.

The MCP server is scoped per run. It is read-only except for memory writes. It never exposes
the user's secrets.

### 4.8 Provider matrix and terms

Status on 2 December 2026. This is a product decision aid, not legal advice.

| Agent | Vendor position | Transport | Auth | Ship in v1 |
|---|---|---|---|---|
| Claude Code | Agent SDK official. ACP adapter is not from Anthropic. | Claude SDK | Unmodified binary login or API key. No token handling. | Yes |
| OpenAI Codex | App-server and SDK official for embedding. ACP adapter is not from OpenAI. | Codex SDK / app-server | `codex login` or API key. | Yes |
| Gemini CLI | ACP native in the open-source CLI. | ACP | Agent login or API key. | Yes, beta |
| Google Antigravity | `agy acp` native. Terms explicitly allow wrapping through ACP. | ACP | Agent login. Never reuse tokens. | Yes |
| GitHub Copilot CLI | ACP official, public preview. | ACP | `copilot` login outside ACP, or BYOK. | Yes, beta |
| OpenCode | ACP native, MIT. | ACP | `opencode auth login`. | Yes |
| Kiro CLI | ACP native and documented. Pricing FAQ has a harness clause. | ACP | Terminal login. | One-time consent |
| Cursor CLI | ACP docs unverified. | Hold | Hold | No |
| Amp | Community ACP wrapper only. | None | n/a | No |
| Cline | ACP registry entry, vendor docs missing. | Hold | n/a | No |
| Goose | ACP native, open source. | ACP | BYO model. | Later |
| Qwen Code | ACP native, open source. | ACP | Qwen login. | Later |

Three legal facts shape the design:

1. **Anthropic** permits hosting the unmodified Claude Code binary and letting each end user
   authenticate with their own credential. It forbids offering claude.ai login in the app,
   collecting or storing tokens, and routing plan credentials on the user's behalf.
2. **Google Antigravity** permits "wrapping it with a third-party UI (e.g., via agent client
   protocol)" but forbids using its OAuth tokens directly in third-party software outside the
   official runtime.
3. **GitHub Copilot** documents ACP for custom frontends, but `/login` is not handled over ACP,
   so the user must sign in once in the Copilot CLI.

The same pattern holds for the rest: run the vendor's binary, trigger the vendor's auth, keep
the credential in the vendor's store, and never proxy the model.

### 4.9 Kiro: the exact warning

Kiro CLI is technically a first-class ACP agent. `kiro-cli acp` is documented, the agent
advertises terminal auth, and the app can drive it like Gemini or OpenCode. The only reason it
is treated differently is the subscription terms.

The Kiro pricing FAQ says, checked on 3 December 2026:

> "Kiro subscriptions can be used with Kiro IDE, Kiro CLI, Kiro Web, Kiro for iOS and Android
> apps, Kiro Crew, ACP compatible IDEs, and automation in software development (ex: reviews
> during CI/CD). Use through third-party automation harnesses (such as OpenClaw) that route
> requests outside of Kiro's native interfaces is not permitted."

Two readings are possible:

1. ACP is a native interface, so a client that spawns `kiro-cli acp` is allowed.
2. Harnessify is a third-party automation harness, so the category is banned even when it uses
   ACP.

Kiro does not define "harness" or "native interfaces". The app cannot resolve that ambiguity.
The design does not hide it and does not pretend it is settled.

The UI:

- Providers detects Kiro like any other agent. It is not hidden.
- The first time the user selects Kiro, a consent sheet shows the exact quote, the FAQ link, the
  check date, and two statements: "Harnessify spawns the unmodified `kiro-cli acp`. It never
  reads or reuses Kiro tokens." and "Harnessify is a harness, not an IDE."
- The user must tick "I have confirmed my Kiro plan permits this" before Kiro becomes
  selectable.
- The consent is recorded with the time and the manifest version. If the terms text changes, the
  app asks again.
- At the gate, if Kiro is a seat, the same quote is one click away. The run header shows a small
  "Kiro consent" badge.
- If the user does not consent, Kiro is not in the seat list. Nothing is silently enabled.

This is a one-time acknowledgement, not a hidden block. It is the minimum honest friction. If
Kiro or AWS confirms that ACP clients are permitted, the consent can become a normal provider
notice. If Kiro confirms the opposite, the signed provider manifest disables Kiro without an
app release.

## 5. Engine contract

### 5.1 New and changed commands

The app needs these engine interfaces. They are small, testable, and useful to terminal users
too.

| ID | Interface | Why |
|---|---|---|
| E1 | `--run-id <uuid>` on start | Deterministic run folder, no discovery race. |
| E2 | `run_finished` event and `report.json` on every path | One durable result. |
| E3 | `status <id> --repo-dir D --json` | Snapshot for the app and terminal. |
| E4 | `cancel <id> --repo-dir D` | Cross-process cancel. |
| E5 | `resume <id> --repo-dir D` | Resume any failed or cancelled run. |
| E6 | `gate <id> --repo-dir D --json` and `approve ...` | The gate without a TTY. |
| E7 | `version --json` with schema versions | Compatibility check. |
| E8 | `doctor --agents --json` | Install, version, auth and capability report. |
| E9 | `config schema --json` and `config validate --json` | Safe config editing. |
| E10 | `--prompt-file <path>` and `--` | Safe prompts that start with `-` or a reserved word. |
| E11 | `runs --repo-dir D --json` | List runs without folder scanning. Optional; the app can scan. |
| E12 | `heartbeat` event every 60 s | Liveness and stall detection. |
| E13 | `agent_*` events and per-turn transcripts | Live agent view. |
| E14 | `build_turn_*`, `review_verdict`, `continuity_checked` | Structured progress without polling. |
| E15 | `gate.json` written at the gate | Stable gate payload. |
| E16 | `report.json` schema in `version --json` | Contract tests. |

### 5.2 Event names

Add these to `OSA_EVENT_NAMES` and publish a JSON Schema for each:

```
run_started, run_finished, heartbeat
stage_started, stage_done
agent_session_started, agent_session_ended
agent_message, agent_thought, agent_tool, agent_plan, agent_permission,
agent_usage, agent_notice, agent_error
gate_ready, gate_decided
assumption_accepted, assumption_corrected
build_turn_started, build_turn_ended
test_suite_run, review_verdict, continuity_checked
warning, artifact_written
```

The app must render unknown events generically. The schema is for validation and for the app's
typed views, not for dropping data.

### 5.3 Compatibility

`version --json` returns:

```json
{
  "engine": "0.6.0",
  "node": "22.18.0",
  "schemas": { "events": 1, "report": 1, "config": 1, "ledger": 1, "gate": 1 },
  "features": ["acp-v1", "acp-v2", "claude-sdk", "codex-sdk", "gate-json", "cancel"]
}
```

The app supports a range of schema versions. On a mismatch it shows a warning and keeps the
read-only views working. It never runs a newer engine with an older app without telling the
user.

## 6. App architecture

### 6.1 Crates

```
crates/
  app/            Rune AppSpec, windows, menus, routes, theme
  ui/             design system and screens; no process or file IO
  domain/         RunSummary, RunDetail, Gate, AgentView, HarnessView; serde only
  engine/         discovery, supervisor, command runner, version check
  observe/        event tailer, run store, state derivation, artifact reader
  control/        start, approve, cancel, resume, config, auth
  platform/       notifications, tray, deep links, updates, keychain, paths
  fixtures/       fake engine and fake ACP agent for tests and demos
apps/
  desktop/        thin main that wires the crates into a Rune app
```

The app is one process. Background work runs on worker threads and sends messages to the UI
loop. Rune has no separate render thread today, so no file read, child wait, or JSON parse may
block a frame.

### 6.2 State

Use Rune's `Tracked` cells for fine-grained updates.

```rust
struct AppState {
    projects: Vec<Project>,
    runs: Vec<RunSummary>,
    selected: Option<RunId>,
    detail: Option<RunDetail>,
    gate: Option<GateView>,
    providers: Vec<ProviderView>,
    filter: RunFilter,
    settings: Settings,
    engine: EngineStatus,
    toasts: Vec<Toast>,
}
```

Rules:

- The UI never reads a file or spawns a process.
- A service sends a typed message. A reducer applies it to state.
- Long lists use `virtual_rows`.
- A run summary is cheap. A run detail loads on selection.
- The timeline keeps at most 2,000 blocks in memory, with the full log on disk. Older blocks
  load on scroll.
- Metrics and timers are not live regions.

### 6.3 Watcher

`observe::Tailer`:

- Opens the log read-only.
- Tracks a byte offset and a partial-line buffer.
- Uses `notify` with a 250 ms poll fallback.
- Detects truncation and re-reads from zero with a warning.
- Parses into `EngineEvent` and batches at most every 100 ms.
- Emits parse warnings as rows, never panics.
- Stops on drop.

`observe::RunStore`:

- Reads the small state files on change.
- Derives status from `report.json`, then `gate.json`, `progress.json`, then the last event.
- Marks every derived value with `statusSource: "derived by the app"`.
- Shows `stale` when there is no final state and the newest heartbeat is older than 90 s.
- Resolves artifact paths with `realpath` and a `path.relative` check inside the run folder.- Caps artifact reads at 5 MB.

### 6.4 Engine supervisor

`engine::Supervisor`:

- Finds the engine: bundled runtime first, then the configured path, then `harnessify` on PATH,
  then `osa`.
- Resolves to `{ node, entry }`. Never a `.cmd` shim.
- Runs `version --json` and `node --version` at startup.
- Spawns with `Command::new(node).args([entry, ...])`, `current_dir(repo)`, `env_clear()` then a
  minimal environment.
- Pipes stdout and stderr and drains both.
- Caps concurrent engine commands at 4.
- Uses a 120 s timeout for short commands. A run is long-lived and has its own cancel.
- On Unix, starts the child in its own process group. On Windows, uses
  `CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP`.
- On app quit, leaves runs alive and records that they continue. It does not kill them.

### 6.5 Persistence

App data lives in the platform data folder:

```
settings.json
window.json
runs-started.json
provider-cache.json
logs/app.log
```

No prompt text, model output, or environment variables go in the app log. The run folders hold
the real record.

The app does not need a database in v1. A folder with 200 runs is a few hundred small files.
Search over run titles uses an in-memory index built at startup. If that changes, add SQLite
behind the `observe` crate, not in the UI.

### 6.6 Security

- Untrusted text is rendered as text nodes. Markdown is sanitized. Raw HTML is never inserted.
- Links show the full address. Only `https` opens, after confirmation.
- ANSI is stripped except SGR colors. OSC 8 and OSC 52 are removed.
- Bidi and zero-width characters are shown as tokens.
- Artifact paths are confined to the run folder.
- Git refs from `build-turns.json` must match `^[0-9a-f]{7,64}$` and go after
  `--end-of-options`.
- The app never executes an artifact.
- The app never reads a provider credential.
- The app's only network calls are the update manifest, a user-confirmed download, and links the
  user opens in the system browser.
- Telemetry is off. There is no analytics library and no crash upload.

## 7. Experience

### 7.1 Information architecture

```
Left rail
  Runs
  Needs you        (count)
  Projects
  Harness
  Memory
  Settings

Runs
  [ search ] [ filter: all / running / needs you / failed / done ]
  Needs you
    run row
  Running
    run row
  Recent
    run row

Run detail
  Header: title, repo, branch, status, elapsed, cost, seats, Cancel
  Stage rail: Intake | Plan | Research | Spec | Gate | Build | Verify | Done
  Center: Timeline | Plan | Research | Spec | Build | Evidence | Diff | Summary
  Right: Evidence rail (Changes, Tests, Review, Cost, Raw)
  Bottom: Console (collapsed)

Gate (full page)
  Decision sentence
  Spec hash and TL;DR
  Risky assumptions (accept / correct)
  Spec delta and non-goals
  Seats, independence, budget, policy
  Evidence and open questions
  Reject | Approve with changes | Approve
```

### 7.2 Run detail

The run detail is the heart of the app.

**Header.** One line: what the run is doing, and whether it needs the user. `BUILDING 2 OF 3`,
a thin progress bar, elapsed time, cost, and the seats. A `NEEDS YOU` chip is the only thing
that uses the alarm color.

**Stage rail.** Seven fixed stages, not a spinner. Each stage has a state (done, active,
blocked, skipped), a duration, and an artifact count. Clicking a stage filters the center pane.
The rail is the spine of the run.

**Timeline.** A virtualized list of blocks, grouped by stage. Blocks:

- `Stage` header with outcome and artifact links.
- `Agent message` in document typography, not a chat bubble. Streaming text has a caret.
- `Tool call` as a compact row: icon, title, status, duration, file or command, diff badge.
- `Plan` as a checklist that updates in place.
- `Test run` as a card with pass, fail, skip and duration.
- `Review` as a verdict card with open questions.
- `Warning` as an inline amber row with the source.
- `Gate` as a pinned card with a "Review" action.

The timeline auto-follows only when the user is at the live edge. Scrolling up shows a
`Jump to live` pill with a count of new events. The app never steals scroll position.

**Evidence rail.** A stable place for proof:

- `Changes`: diff stat, files, per-turn diff selector.
- `Tests`: the latest suite run, failures first, link to the log.
- `Review`: reviewer verdict, independence note, open questions.
- `Cost`: tokens, credits where reported, budget bar.
- `Raw`: the selected event JSON, for debugging.

**Console.** The engine's stderr and raw events, collapsed. ANSI is stripped to text. This is
not a terminal. It is a diagnostic log.

### 7.3 The gate

The gate is the product's trust moment. It gets its own page.

1. **One sentence:** "Approve this spec and authorize a build on 2 seats, budget 12 USD, branch
   `run/142`."
2. **The spec:** hash, TL;DR, scope, non-goals, and a diff against the original request.
3. **Risky assumptions:** every risky plan and spec assumption, ordered by risk. Each row has
   the text, the reason it is risky, and two actions: Accept, Correct. A correction is a short
   text field. Approve stays disabled until every risky assumption is accepted or corrected.
4. **Not covered:** tests that will not run, platforms not tested, and known gaps. This section
   starts collapsed and must be opened. That is deliberate friction.
5. **Seats:** builder and reviewer, model, independence level, and the cost estimate. The user
   can change a seat here. The engine re-resolves seats at the gate and emits `seats_resolved`.
6. **Policy:** read, workspace or trusted. The default is `workspace`. The user can lower it,
   not silently raise it.
7. **Decision:** Reject (with a reason), Approve with changes, Approve. The decision is recorded
   with the actor, time, spec hash, and the exact authority granted.

No modal. No timer. No default focus on Approve.

### 7.4 Providers

A table, not a grid of logos.

| Agent | Version | Transport | Auth | Terms | Capabilities | Last check |
|---|---|---|---|---|---|---|

Each row has a detail panel:

- What it is and which transport it uses.
- "Why this transport" in one sentence.
- Auth status. `Signed in`, `Not signed in`, `Could not confirm`. Never guess.
- A `Sign in` action that opens the vendor's flow.
- The terms status and a link to the vendor page, with the check date.
- Capabilities: web search, images, MCP, resume, plan, subagents.
- A `Test` action that opens a session, sends a harmless prompt, and reports latency and model.

If an agent is not installed, the row shows the vendor's install command and a link to the
vendor page. The app does not download or install an agent silently. The app never bundles a
provider CLI. If an agent is installed but signed out, the row shows `Sign in` and the vendor's
own flow. If the app cannot confirm the auth state, it says `Could not confirm`, never
`Not signed in`.

Kiro is the one exception to the normal flow. It is detected and listed like every other agent,
but the first selection opens the exact terms consent described in 4.9. After that consent, it
behaves like the others. The consent is per user, per machine, and per manifest version.

Unverified agents are not hidden. They are shown in a separate `Not enabled` section with the
reason. That is more honest than a missing feature.

If an agent is not installed, the row shows the vendor's install command and a link to the
vendor page. The app does not download or install an agent silently. If an agent is installed
but signed out, the row shows `Sign in` and the vendor's own flow. If the app cannot confirm
the auth state, it says `Could not confirm`, never `Not signed in`.

### 7.5 New run

A composer, but not a chat box.

- Prompt, with attachments.
- Repository and branch.
- Level: Light or Full.
- Seats: builder and reviewer. Defaults come from config.
- Budget: a hard cap in USD or tokens.
- Policy: read, workspace or trusted.
- "What will happen": the stages, the providers, the estimated calls, the files the harness will
  write, and the one gate.
- A single `Start run` action. No `--yes` by default. Unattended mode is a separate, explicit
  switch and is labeled everywhere.

### 7.6 Visual direction

The app should feel like an instrument, not a chatbot.

- **Palette:** paper and ink. Light: `#F4F2EC` paper, `#FBFAF6` surface, `#151515` ink,
  `#C6F24E` signal. Dark: `#0E0F0C` paper, `#161814` surface, `#F2F0E8` ink, same signal.
  Signal is used only for live state and the primary action. Status is always icon, text and
  shape, never color alone.
- **Type:** a grotesk for UI (Inter or Geist), a mono for labels and numbers (Berkeley Mono or
  JetBrains Mono). Tabular numerals for time and cost. Large stage numbers in the rail.
- **Layout:** 12-column grid, 8 pt spacing, 1 px rules, 4 to 12 pt radii. No drop shadows except
  overlays. The timeline is a spine with blocks, not bubbles.
- **Motion:** 120 to 220 ms springs. A single pulse on the live edge when an event arrives. No
  constant spinners. Reduce Motion replaces travel with a fade.
- **Density:** comfortable by default, compact on wide screens. A `Detailed` toggle shows tool
  input and output. A `Debug` toggle shows raw events.

Inspiration: the Databricks-style devtools page in the design library for its wireframe cards
and acid accent on paper, and the cloud observability page for its mixed-weight mono headline
and calm dark data surfaces. Do not copy the marketing layouts. Take the type discipline, the
rules, and the single accent.

### 7.7 Keyboard and accessibility

- `Cmd/Ctrl+K`: command palette.
- `J` / `K`: next and previous run.
- `Enter`: open run.
- `G` then `G`: go to gate when ready.
- `[` / `]`: previous and next stage.
- `Space`: expand the selected block.
- `Cmd/Ctrl+F`: search the timeline.
- `Esc`: close overlay, then clear selection.

Every action is reachable by keyboard. Focus is visible and never covered. Targets are at least
24 by 24 px. Contrast is 4.5:1 for text and 3:1 for controls. The app honors `forced-colors` and
`prefers-reduced-motion`.

One persistent `role=status` region announces stage changes, verdicts and the DONE summary.
`role=alert` is reserved for FAILED, gate ready, and blocking warnings. The timeline is a
`role=log` with Pause, Resume and Jump to live. Counters and timers are not live.

Test with NVDA and Narrator first, then VoiceOver and Orca. Rune has AccessKit, but real screen
reader passes are still required.

## 8. Packaging and release

### 8.1 Targets

| OS | Architectures | Installers |
|---|---|---|
| macOS | arm64, x64 | DMG, ZIP |
| Windows | x64, arm64 | per-user setup EXE, ZIP |
| Linux | x64, arm64 | AppImage, DEB, RPM |

Rune supports all six. Node ships all six.

### 8.2 Signing

- macOS: Developer ID plus notarization. Required for a clean first launch and updates. About
  $99 per year.
- Windows: Azure Trusted Signing or an OV certificate. Sign every executable and DLL, including
  the bundled Node runtime. Expect SmartScreen reputation to build over time.
- Linux: no certificate. Publish SHA-256 checksums and build attestations.

The release pipeline follows the OpenCode Rune `docs/releasing.md` model, which is MIT and
battle-tested. Copy the shape, not the OpenCode-specific parts. Keep the Rune MIT notice and
the OpenCode Rune notice in `THIRD_PARTY_NOTICES.md` and in the About screen.

### 8.3 Updates

Rune has no updater. The app must provide one. Two tiers:

- **v1:** check a signed manifest on launch (opt-in at first run), show the version and notes,
  and open the release page. No silent install. This is enough for early users and avoids a
  half-built updater.
- **v1.1:** in-app update on macOS and Windows. Download the signed archive, verify the
  publisher or notarization, stage it, and swap on quit. Linux stays manual (AppImage) or uses
  the package manager (DEB/RPM).

Do not ship an unsigned auto-updater. An updater is remote code execution by design.

### 8.4 CI

One workflow per OS. Release builds run on CI, not on the 7 GB dev machine. Rune release builds
need about 10 GB of RAM and 25 to 60 minutes. Use a `release-thin` profile for nightly builds
and the full profile for releases.

The matrix:

- `macos-14` arm64 and `macos-13` x64.
- `windows-2025` x64 and arm64.
- `ubuntu-24.04` x64 and arm64.

Each job builds, signs, packages, and runs the headless UI checks. Publish checksums and
attestations.

## 9. Testing

### 9.1 Headless Rune

Rune can render a scene to PNG, dump the element tree, and replay scripted input. Use this as
the primary UI test:

- A scene per screen: run list, run detail, gate, providers, harness, settings.
- A fixture per state: empty, running, needs you, failed, done, error.
- Golden PNGs at 1x and 2x, light and dark.
- Element tree assertions for roles, labels, focus order and live regions.
- Scripted input for keyboard flows: open run, filter, open gate, accept an assumption, approve.

This is faster and more stable than a browser-based end-to-end suite, and it works on all three
OSes.

### 9.2 Engine contract tests

- Build the engine at a pinned commit with Node 22.
- Run `version --json`, `doctor --agents --json`, `status --json`, `gate --json`.
- Replay real event logs from past runs.
- Assert that every emitted event name is in the schema.
- Assert that `report.json` is written on success, failure and cancel.

No real provider and no network in CI.

### 9.3 Fake ACP agent

Build a small ACP agent for tests:

- Initializes with a known capability set.
- Sends a message, a thought, a tool call, a plan, a permission request, a usage update, and a
  stop reason.
- Can fail, cancel, or stall on command.
- Can request auth and expose both `agent` and `terminal` methods.

This tests the ACP transport, the permission policy, the event mapping, the app timeline, and
cancel without a provider account. It is also the demo fixture.

### 9.4 Cross-platform checks

- Launch the app on macOS, Windows 11 and Ubuntu 24.04 (X11 and Wayland).
- Check font fallback for CJK and RTL.
- Check IME composition in the prompt and config fields.
- Check file dialogs, drag and drop, notifications, tray, deep links, and single instance.
- Check sleep and resume with a live run.
- Check a 200-run folder and a 100,000-event log.
- Check a hostile run folder: script tag, remote image, `javascript:` link, OSC 8 and OSC 52,
  bidi override, path escape, symlink.

### 9.5 Accessibility

- AccessKit tree goldens for each screen.
- `axe` is not available for a native app, so use AccessKit plus manual screen reader passes.
- NVDA and Narrator each release. VoiceOver and Orca before 1.0.
- A written a11y log per release.

## 10. Roadmap

### Phase 0: engine groundwork (2 to 3 weeks)

- `AgentTransport` port and normalized updates.
- ACP v1 transport and fake agent.
- Claude SDK and Codex SDK transports behind flags.
- Provider registry manifest.
- `--run-id`, `run_finished`, `report.json`, `version --json`.
- `doctor --agents --json`.

Exit: a headless run using the fake agent, then Gemini CLI and Claude, writes a complete event
log and report.

### Phase 1: flight recorder (3 to 4 weeks)

- Rune app shell, design system, routing, settings.
- Bundled runtime and engine discovery.
- Run list, run detail, timeline, artifacts, DONE/FAILED.
- Fixture runs and golden screenshots.
- No control yet.

Exit: a judge can open fixture runs with no engine and see every stage, artifact and result.

### Phase 2: control (2 to 3 weeks)

- Start, gate, approve, cancel, resume.
- Notifications.
- Config editor with schema validation.
- Provider auth detection and terminal login.

Exit: a full run from the app, including the gate, on macOS and Windows.

### Phase 3: agents (2 to 3 weeks)

- Live agent transcript with tool calls, plans and diffs.
- Permission policy and audit trail.
- Provider detail and test action.
- Antigravity, Copilot, OpenCode and Kiro.

Exit: a run with two different agents on two seats, both visible live, both within policy.

### Phase 4: harness (3 to 4 weeks)

- Adapt layer: Profile, Scout, Match, Assemble, Port, Prove.
- Token budget visualization.
- Memory view and edit.
- Build swarm lanes and combine view.

Exit: a user can see why a piece was chosen, what it costs, and whether it helped.

### Phase 5: release (2 weeks)

- Signing, notarization, installers, update check.
- Cross-platform QA.
- Accessibility passes.
- Docs and demo.

## 11. Risks

### 11.1 Rune is pre-release

Rune has no releases, no semver, no security policy and no PRs. Consumers pin a `dev` rev. The
`dev` branch is never rewritten, so a pin is stable, but upgrades are manual and can break.

Mitigation: isolate Rune behind the `ui` and `app` crates. Keep the domain, engine, observe and
control crates free of Rune types. Budget one engineer-week per quarter for a Rune bump. Keep a
patch queue for vendored crates. If Rune blocks a release, port the shell to Tauri 2 without
changing the engine or the protocol.

This is the main bet in the proposal. It is acceptable only with a Rust engineer who can patch
vendored `winit`, `wgpu-hal` and the AccessKit crates.

### 11.2 No terminal

Rune has no terminal widget. The OpenCode app has a Ghostty-VT crate, but it is bound to its own
PTY protocol. The app does not need a terminal for the main UI because the engine emits
structured events. It needs one for vendor login and for emergency debugging.

Mitigation: use ACP terminal auth and open the system terminal for v1. Add a small embedded PTY
for the login sheet in v1.1. Do not build a general terminal.

### 11.3 Provider terms change

A vendor can change its terms or break its ACP server. The app must not depend on a single
provider.

Mitigation: ship at least four transports. Keep the provider registry in a signed manifest.
Show the terms status and check date. Disable an agent remotely if needed. Keep the one-shot
CLI path as a fallback for compatibility, never for auth.

### 11.4 Auth misuse

The fastest way to get users banned is to read or proxy tokens. The design forbids it. The risk
is a future feature that "just" reads `~/.claude` to show the account email.

Mitigation: no credential code in the app. The only credential-adjacent action is launching a
vendor login command. Add a CI check that fails if the app reads a known credential path.
Document the rule in `AGENTS.md`.

### 11.5 Bundling the engine

Bundling Node and the CLI increases the installer size and creates an update coupling. It also
means the app must ship a new build to fix an engine bug.

Mitigation: keep the system-engine override. Add an engine-only update channel later. Make the
runtime version visible. Keep the engine and app schemas in lockstep.

### 11.6 Performance

A 100,000-event log and a 200-run folder must stay responsive. Rune is fast, but the UI thread
is single-threaded.

Mitigation: tail by byte offset, batch updates, virtualize, cap in-memory blocks, parse off the
UI thread, and load run detail lazily. Test with the large fixture on the oldest supported
machine.

### 11.7 Windows first, but not Windows only

The existing spec is Windows-first. The new app must work on macOS and Linux from day one. Rune
covers all three, but Linux has gaps: no native menu bar, tray needs a desktop extension, and
Wayland has more edge cases.

Mitigation: a custom in-window menu on Linux. Do not depend on the tray for critical actions.
Test on GNOME Wayland, KDE Wayland and X11. Ship AppImage, DEB and RPM.

## 12. Open questions

1. **Name.** Is the app "Harnessify" or something else? The CLI is `harnessify`. The repo is
   Harness Anything. Pick one name before the first public build.
2. **Bundled engine.** Do we ship a pinned engine by default, or require a system install for
   v1? The proposal recommends bundling. It is more work but a much better first run.
3. **Claude subscription.** Do we support an existing Claude Code login in v1, or API key only?
   The terms allow the unmodified binary login, but the support burden is higher. Recommendation:
   support both, default to API key for new users.
4. **Kiro.** Do we ship Kiro with a one-time consent, or hold it until Kiro confirms?
   Recommendation: one-time consent, with the exact clause shown. Not a hidden opt-in.
5. **Cursor.** Do we wait for a vendor answer, or ship it dark? Recommendation: dark until
   verified.
6. **Auto-update.** Is a manual update check enough for v1? Recommendation: yes. Add in-app
   updates in v1.1.
7. **Terminal.** Is the system terminal acceptable for login? Recommendation: yes for v1. Add an
   embedded PTY only if user testing shows it is a real friction point.

## Appendix A: event sketch

```json
{"schema_version":1,"at":"2026-12-02T15:00:00.000Z","run_id":"01J...","event":"agent_tool","data":{"turn":3,"provider":"gemini","model":"gemini-3-pro","toolCallId":"call_1","name":"run_shell_command","toolKind":"execute","title":"Run the test suite","status":"running","input":{"command":"pnpm test"},"locations":[]}}
```

```json
{"schema_version":1,"at":"2026-12-02T15:00:02.000Z","run_id":"01J...","event":"run_finished","data":{"status":"completed","exitCode":0,"exitName":"OK","stage":"done","verification":{"tests":"passed","typecheck":"passed","reviewVerdict":"approved"},"usage":{"inputTokens":120000,"outputTokens":18000,"costUsd":1.42},"reportPath":"report.json"}}
```

## Appendix B: sources

- ACP introduction: https://agentclientprotocol.com/get-started/introduction
- ACP v1 overview: https://agentclientprotocol.com/protocol/v1/overview
- ACP v2 overview and migration: https://agentclientprotocol.com/protocol/v2/overview
- ACP security: https://agentclientprotocol.com/protocol/v2/security
- ACP registry: https://github.com/agentclientprotocol/registry
- ACP protocol matrix, 1 December 2026: https://github.com/agentclientprotocol/registry/blob/main/.protocol-matrix/latest.md
- Claude Agent SDK overview: https://code.claude.com/docs/en/agent-sdk/overview
- Claude Code legal and compliance: https://code.claude.com/docs/en/legal-and-compliance
- Claude Agent SDK permissions: https://code.claude.com/docs/en/agent-sdk/permissions
- Anthropic commercial terms: https://www.anthropic.com/legal/commercial-terms
- Codex SDK: https://learn.chatgpt.com/docs/codex-sdk
- Codex app-server: https://learn.chatgpt.com/docs/app-server
- Codex auth: https://learn.chatgpt.com/docs/auth
- Gemini CLI ACP mode: https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/acp-mode.md
- Antigravity terms: https://antigravity.google/terms
- Antigravity ACP: https://antigravity.google/docs/ide/extensions
- Copilot ACP announcement: https://github.blog/changelog/2026-01-28-acp-support-in-copilot-cli-is-now-in-public-preview/
- Copilot ACP reference: https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server
- Kiro ACP: https://kiro.dev/docs/cli/acp/
- Kiro pricing FAQ: https://kiro.dev/pricing/
- OpenCode ACP: https://opencode.ai/docs/acp
- Rune: https://github.com/anomalyco/rune
- Rune CLI: https://github.com/anomalyco/rune/blob/dev/crates/rune-cli/README.md
- Rune components: https://github.com/anomalyco/rune/blob/dev/crates/rune-kit/README.md
- OpenCode Rune architecture: https://github.com/anomalyco/opencode-rune/blob/dev/ARCHITECTURE.md
- OpenCode Rune release process: https://github.com/anomalyco/opencode-rune/blob/dev/docs/releasing.md

## Appendix C: prior desktop design documents

The desktop design has one lineage. There is no second, independent design in the repository or
in the upstream engine repository.

| Document | What it is |
|---|---|
| `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/baby-prd.md` | The locked OSA plan for the desktop spec. It asks for a Tauri or Electron decision, the engine path, security, packaging and the roadmap. |
| `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/spec/PHASE_1_SPEC.md` | The original design decisions and 12 implication criteria. This is the source that the Kiro spec converts. |
| `.kiro/specs/harnessify-desktop/design.md` | The Electron 45 design, with requirements, gaps, packaging, security, accessibility and the Kiroween plan. |
| `.kiro/specs/harnessify-desktop/requirements.md` | 21 user stories and 142 acceptance criteria. These still apply. |
| `.kiro/steering/desktop-app.md` | Short rules for agents working on the app. It still describes the Electron path. |
| `docs/desktop-app/README.md` | The handover note. It lists the Electron decision and the unverified items. |
| `docs/desktop-app/inputs/` | The seven inputs: Harnessify v1, the CLI spec and baby PRD, the OSA backlog, the build-swarm plan and the Kiroween rules. |
| `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/research/results/` | The Electron, Tauri, app-to-CLI, packaging, Kiro terms and prior-art research. |

The OSA repository `Kaide-LABS/osa` has a `spec/desktop-app` branch. It mirrors the same
`docs/desktop-app/` files and adds no separate design. `origin/main` of this repository adds
Kiro hooks and steering, but no new desktop design. The current branch,
`cross-platform-cli-desktop-design`, has no hidden design file either.

This proposal is the second design. It revises two decisions in the first: Electron becomes
Rune, and bespoke provider adapters become ACP or official SDK transports.
