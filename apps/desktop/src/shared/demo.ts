import type { EngineEvent, GateView, ProviderView, RunDetail, RunSummary } from "./types";

const now = "2026-12-03T20:00:00.000Z";

function event(runId: string, at: string, name: string, data: Record<string, unknown> = {}): EngineEvent {
  return { schema_version: 1, at, run_id: runId, event: name, data };
}

const gateRun: RunSummary = {
  id: "run-gate-142",
  repoDir: "/demo/acme-dashboard",
  title: "Add CSV export to the reports page",
  status: "awaiting_approval",
  stage: "gate",
  startedAt: "2026-12-03T19:41:00.000Z",
  lastEventAt: "2026-12-03T19:59:12.000Z",
  eventCount: 38,
  seats: [
    { role: "builder", provider: "claude-code", model: "claude-opus-5.5", independence: "different class" },
    { role: "reviewer", provider: "gemini-cli", model: "gemini-3-pro", independence: "different class" },
  ],
  verification: { tests: "not recorded", typecheck: "not recorded", reviewVerdict: "not recorded" },
  needsAttention: true,
  statusSource: "engine",
  branch: "run/142",
  costUsd: 1.42,
  tokens: 82400,
};

const buildRun: RunSummary = {
  id: "run-build-143",
  repoDir: "/demo/acme-dashboard",
  title: "Fix webhook retry backoff",
  status: "running",
  stage: "build",
  startedAt: "2026-12-03T19:52:00.000Z",
  lastEventAt: "2026-12-03T19:59:48.000Z",
  eventCount: 64,
  seats: [
    { role: "builder", provider: "codex-cli", model: "gpt-6.2-sol", independence: "same model" },
    { role: "reviewer", provider: "claude-code", model: "claude-opus-5.5", independence: "different class" },
  ],
  verification: { tests: "not recorded", typecheck: "passed", reviewVerdict: "pending" },
  needsAttention: false,
  statusSource: "engine",
  branch: "run/143",
  costUsd: 3.2,
  tokens: 141000,
};

const doneRun: RunSummary = {
  id: "run-done-141",
  repoDir: "/demo/acme-dashboard",
  title: "Add audit log search",
  status: "completed",
  stage: "done",
  startedAt: "2026-12-03T18:30:00.000Z",
  lastEventAt: "2026-12-03T19:12:04.000Z",
  eventCount: 112,
  seats: [
    { role: "builder", provider: "claude-code", model: "claude-opus-5.5" },
    { role: "reviewer", provider: "opencode-cli", model: "glm-5.3", independence: "different class" },
  ],
  verification: { tests: "passed", typecheck: "passed", reviewVerdict: "approved" },
  needsAttention: false,
  statusSource: "engine",
  branch: "run/141",
  costUsd: 4.18,
  tokens: 192000,
};

const failedRun: RunSummary = {
  id: "run-failed-140",
  repoDir: "/demo/acme-api",
  title: "Migrate billing to the new ledger",
  status: "failed",
  stage: "verify",
  startedAt: "2026-12-03T17:05:00.000Z",
  lastEventAt: "2026-12-03T17:48:31.000Z",
  eventCount: 87,
  seats: [
    { role: "builder", provider: "codex-cli", model: "gpt-6.2-sol" },
    { role: "reviewer", provider: "claude-code", model: "claude-opus-5.5" },
  ],
  verification: { tests: "failed", typecheck: "passed", reviewVerdict: "changes requested" },
  needsAttention: true,
  statusSource: "engine",
  branch: "run/140",
  costUsd: 2.91,
  tokens: 133000,
};

export const demoRuns: RunSummary[] = [gateRun, buildRun, doneRun, failedRun];

const gate: GateView = {
  runId: gateRun.id,
  specSha256: "4f8c2a6b1d9e7f305a4c8b2d6e1f9a7c3b5d8e0f2a4c6b8d1e3f5a7c9b0d2e4f",
  tldr: "Add a server-side CSV export for the audit reports page. Reuse the existing auth middleware, stream rows with a keyset cursor, and keep the current JSON endpoint unchanged.",
  riskyPlan: [
    { index: 1, text: "The export stays synchronous and streams from the existing database connection.", tag: "risky", reason: "A slow client could hold a connection for the whole download." },
    { index: 2, text: "The audit table has no index on created_at for large tenants.", tag: "risky", reason: "The query may scan millions of rows." },
    { index: 3, text: "CSV formula injection is handled by prefixing dangerous cells with a quote.", tag: "risky", reason: "This changes the exported bytes." },
  ],
  riskySpec: [
    { index: 4, text: "The export uses the same permission check as the JSON endpoint.", tag: "risky", reason: "The JSON endpoint returns redacted fields; CSV must not widen scope." },
  ],
  nonGoals: ["Excel formatting", "Scheduled exports", "S3 delivery", "A new permission model"],
  notCovered: ["Load test above 50 concurrent exports", "Windows Excel import", "Tenants above 10 million audit rows"],
  seats: gateRun.seats,
  policy: "workspace",
  budgetUsd: 12,
};

const gateEvents: EngineEvent[] = [
  event(gateRun.id, "2026-12-03T19:41:00.000Z", "run_started", { prompt: "Add CSV export to the reports page" }),
  event(gateRun.id, "2026-12-03T19:41:04.000Z", "stage_started", { stage: "intake" }),
  event(gateRun.id, "2026-12-03T19:42:10.000Z", "prd_locked", { sha256: "a11c..." }),
  event(gateRun.id, "2026-12-03T19:43:00.000Z", "stage_started", { stage: "research" }),
  event(gateRun.id, "2026-12-03T19:46:22.000Z", "research_crosscheck", { verdict: "issues", claimsChecked: 24, contradicted: 2, unverified: 3 }),
  event(gateRun.id, "2026-12-03T19:47:00.000Z", "stage_started", { stage: "spec" }),
  event(gateRun.id, "2026-12-03T19:58:40.000Z", "spec_written", { phases: 2, assumptions: 4 }),
  event(gateRun.id, "2026-12-03T19:59:12.000Z", "gate_ready", { specSha256: gate.specSha256, risky: 4 }),
];

const buildEvents: EngineEvent[] = [
  event(buildRun.id, "2026-12-03T19:52:00.000Z", "run_started", { prompt: "Fix webhook retry backoff" }),
  event(buildRun.id, "2026-12-03T19:52:04.000Z", "stage_started", { stage: "intake" }),
  event(buildRun.id, "2026-12-03T19:53:10.000Z", "prd_locked", { sha256: "b22d..." }),
  event(buildRun.id, "2026-12-03T19:54:00.000Z", "stage_started", { stage: "build" }),
  event(buildRun.id, "2026-12-03T19:54:10.000Z", "agent_session_started", { provider: "codex-cli", model: "gpt-6.2-sol", transport: "codex-sdk" }),
  event(buildRun.id, "2026-12-03T19:55:20.000Z", "agent_message", { provider: "codex-cli", text: "The retry delay is capped at one second. I will add exponential backoff with jitter and a hard cap of thirty seconds." }),
  event(buildRun.id, "2026-12-03T19:56:02.000Z", "agent_tool", { provider: "codex-cli", tool: "run_command", title: "Run the webhook test suite", status: "running", command: "pnpm test webhooks" }),
  event(buildRun.id, "2026-12-03T19:57:31.000Z", "test_suite_run", { kind: "unit", phase: 1, result: "passed", duration_ms: 38000 }),
  event(buildRun.id, "2026-12-03T19:58:20.000Z", "agent_tool", { provider: "codex-cli", tool: "edit", title: "Update src/webhooks/retry.ts", status: "done", files: 1, additions: 44, deletions: 12 }),
  event(buildRun.id, "2026-12-03T19:59:48.000Z", "agent_message", { provider: "codex-cli", text: "The retry loop now uses full jitter and a thirty second cap. I am running the integration suite next." }),
];

const doneEvents: EngineEvent[] = [
  event(doneRun.id, "2026-12-03T18:30:00.000Z", "run_started", { prompt: "Add audit log search" }),
  event(doneRun.id, "2026-12-03T18:31:00.000Z", "stage_started", { stage: "plan" }),
  event(doneRun.id, "2026-12-03T18:35:00.000Z", "stage_started", { stage: "research" }),
  event(doneRun.id, "2026-12-03T18:40:00.000Z", "stage_started", { stage: "spec" }),
  event(doneRun.id, "2026-12-03T18:46:00.000Z", "gate_decided", { decision: "approve", accepted: [1, 2], corrected: [] }),
  event(doneRun.id, "2026-12-03T18:47:00.000Z", "stage_started", { stage: "build" }),
  event(doneRun.id, "2026-12-03T19:02:00.000Z", "build_turn_started", { phase: 1, slot: 0, provider: "claude-code", role: "executor" }),
  event(doneRun.id, "2026-12-03T19:08:00.000Z", "test_suite_run", { kind: "full", phase: 1, result: "passed", duration_ms: 92000 }),
  event(doneRun.id, "2026-12-03T19:10:00.000Z", "review_verdict", { phase: 1, status: "approved", summary: "No blocking findings." }),
  event(doneRun.id, "2026-12-03T19:12:04.000Z", "run_finished", { status: "completed", exitCode: 0, exitName: "OK", verification: { tests: "passed", typecheck: "passed", reviewVerdict: "approved" } }),
];

const failedEvents: EngineEvent[] = [
  event(failedRun.id, "2026-12-03T17:05:00.000Z", "run_started", { prompt: "Migrate billing to the new ledger" }),
  event(failedRun.id, "2026-12-03T17:06:00.000Z", "stage_started", { stage: "plan" }),
  event(failedRun.id, "2026-12-03T17:12:00.000Z", "stage_started", { stage: "build" }),
  event(failedRun.id, "2026-12-03T17:30:00.000Z", "test_suite_run", { kind: "full", phase: 1, result: "failed", duration_ms: 74000 }),
  event(failedRun.id, "2026-12-03T17:44:00.000Z", "warning", { text: "Ledger balance mismatch in 3 fixtures" }),
  event(failedRun.id, "2026-12-03T17:48:31.000Z", "run_finished", { status: "failed", exitCode: 12, exitName: "TESTS_FAILED", verification: { tests: "failed", typecheck: "passed", reviewVerdict: "changes requested" } }),
];

export const demoDetails: Record<string, RunDetail> = {
  [gateRun.id]: {
    ...gateRun,
    events: gateEvents,
    gate,
    artifacts: [
      { path: "runs/run-gate-142/baby-prd.md", title: "Plan", kind: "markdown", bytes: 18220 },
      { path: "runs/run-gate-142/research/report.md", title: "Research", kind: "markdown", bytes: 41200 },
      { path: "runs/run-gate-142/spec/PHASE_1_SPEC.md", title: "Spec", kind: "markdown", bytes: 52100 },
    ],
    warnings: [],
  },
  [buildRun.id]: {
    ...buildRun,
    events: buildEvents,
    gate: null,
    artifacts: [
      { path: "runs/run-build-143/baby-prd.md", title: "Plan", kind: "markdown", bytes: 9100 },
      { path: "runs/run-build-143/spec/PHASE_1_SPEC.md", title: "Spec", kind: "markdown", bytes: 33800 },
    ],
    warnings: ["The reviewer has not run yet."],
  },
  [doneRun.id]: {
    ...doneRun,
    events: doneEvents,
    gate: null,
    artifacts: [
      { path: "runs/run-done-141/baby-prd.md", title: "Plan", kind: "markdown", bytes: 12000 },
      { path: "runs/run-done-141/summary.md", title: "Summary", kind: "markdown", bytes: 6800 },
    ],
    warnings: [],
  },
  [failedRun.id]: {
    ...failedRun,
    events: failedEvents,
    gate: null,
    artifacts: [
      { path: "runs/run-failed-140/baby-prd.md", title: "Plan", kind: "markdown", bytes: 11000 },
      { path: "runs/run-failed-140/application/report.md", title: "Evidence", kind: "markdown", bytes: 22400 },
    ],
    warnings: ["3 fixture balances do not match the new ledger."],
  },
};

const capabilities = { streaming: true, resume: true, plan: true, permissions: true, mcp: true, images: true, webSearch: true };

export const demoProviders: ProviderView[] = [
  {
    id: "claude-code",
    label: "Claude Agent",
    transport: "claude-sdk",
    blessing: "vendor-sdk",
    installed: true,
    version: "2.1.211",
    auth: "signed-in",
    terms: { status: "conditional", url: "https://code.claude.com/docs/en/legal-and-compliance", checkedAt: "2026-12-03", note: "Unmodified binary. Sign-in in Anthropic's own flow. No token handling." },
    capabilities,
    consentRequired: false,
    consentGranted: true,
    installHint: "Install Claude Code, then run `claude` once.",
  },
  {
    id: "codex-cli",
    label: "OpenAI Codex",
    transport: "codex-sdk",
    blessing: "vendor-sdk",
    installed: true,
    version: "0.166.0",
    auth: "signed-in",
    terms: { status: "allowed", url: "https://learn.chatgpt.com/docs/auth", checkedAt: "2026-12-03", note: "Official app-server and SDK. ChatGPT login or API key." },
    capabilities,
    consentRequired: false,
    consentGranted: true,
    installHint: "Install Codex CLI, then run `codex login`.",
  },
  {
    id: "gemini-cli",
    label: "Gemini CLI",
    transport: "acp",
    blessing: "vendor-acp",
    installed: true,
    version: "0.72.0",
    auth: "signed-in",
    terms: { status: "allowed", url: "https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/acp-mode.md", checkedAt: "2026-12-03", note: "Native ACP mode. Open source." },
    capabilities,
    consentRequired: false,
    consentGranted: true,
    installHint: "Install Gemini CLI, then run `gemini` once.",
  },
  {
    id: "antigravity-cli",
    label: "Google Antigravity",
    transport: "acp",
    blessing: "vendor-acp",
    installed: true,
    version: "1.5.2",
    auth: "signed-in",
    terms: { status: "allowed", url: "https://antigravity.google/terms", checkedAt: "2026-12-03", note: "Terms explicitly allow wrapping through ACP. Never reuse tokens." },
    capabilities,
    consentRequired: false,
    consentGranted: true,
    installHint: "Install Antigravity, then run `agy` once.",
  },
  {
    id: "copilot-cli",
    label: "GitHub Copilot",
    transport: "acp",
    blessing: "vendor-acp",
    installed: true,
    version: "1.0.118",
    auth: "signed-in",
    terms: { status: "allowed", url: "https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server", checkedAt: "2026-12-03", note: "ACP public preview. Sign in once in the Copilot CLI." },
    capabilities: { ...capabilities, plan: false },
    consentRequired: false,
    consentGranted: true,
    installHint: "Install Copilot CLI, then run `copilot` once.",
  },
  {
    id: "opencode-cli",
    label: "OpenCode",
    transport: "acp",
    blessing: "vendor-acp",
    installed: true,
    version: "2.4.3",
    auth: "signed-in",
    terms: { status: "allowed", url: "https://opencode.ai/docs/acp", checkedAt: "2026-12-03", note: "Native ACP. MIT." },
    capabilities,
    consentRequired: false,
    consentGranted: true,
    installHint: "Install OpenCode, then run `opencode auth login`.",
  },
  {
    id: "kiro-cli",
    label: "Kiro CLI",
    transport: "acp",
    blessing: "vendor-acp",
    installed: true,
    version: "3.8.1",
    auth: "signed-in",
    terms: { status: "conditional", url: "https://kiro.dev/pricing/", checkedAt: "2026-12-03", note: "Pricing FAQ permits ACP-compatible IDEs but bans third-party harnesses that route outside native interfaces." },
    capabilities: { ...capabilities, webSearch: false },
    consentRequired: true,
    consentGranted: false,
    installHint: "Install Kiro CLI, then run `kiro-cli login`.",
  },
  {
    id: "cursor-cli",
    label: "Cursor CLI",
    transport: "none",
    blessing: "unsupported",
    installed: false,
    version: null,
    auth: "not-installed",
    terms: { status: "unverified", url: "https://cursor.com/docs/cli/acp", checkedAt: "2026-12-03", note: "ACP docs unverified. Not enabled." },
    capabilities: { ...capabilities, streaming: false, resume: false, plan: false, permissions: false, mcp: false, images: false, webSearch: false },
    consentRequired: true,
    consentGranted: false,
    installHint: "Not enabled until the vendor position is verified.",
  },
];

export const demoEvents = { gateEvents, buildEvents, doneEvents, failedEvents };
export const demoNow = now;
