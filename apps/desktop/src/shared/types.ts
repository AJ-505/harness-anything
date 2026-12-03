export type RunStatus =
  | "running"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled"
  | "stale"
  | "unknown";

export type Stage =
  | "intake"
  | "lock"
  | "research"
  | "spec"
  | "gate"
  | "build"
  | "verify"
  | "done";

export type StageState = "pending" | "active" | "done" | "blocked" | "skipped" | "failed";

export interface EngineEvent {
  schema_version: number;
  at: string;
  run_id: string;
  event: string;
  data: Record<string, unknown>;
}

export interface Verification {
  tests: "passed" | "failed" | "not recorded";
  typecheck: "passed" | "failed" | "not recorded";
  reviewVerdict: string;
}

export interface SeatView {
  role: string;
  provider: ProviderId;
  model: string | null;
  independence?: string;
}

export type ProviderId =
  | "claude-code"
  | "codex-cli"
  | "gemini-cli"
  | "antigravity-cli"
  | "copilot-cli"
  | "opencode-cli"
  | "kiro-cli"
  | "cursor-cli";

export type TransportKind = "acp" | "claude-sdk" | "codex-sdk" | "cli" | "none";

export type TermsStatus = "allowed" | "conditional" | "unverified" | "prohibited";

export interface ProviderTerms {
  status: TermsStatus;
  url: string;
  checkedAt: string;
  note: string;
}

export interface ProviderCapabilities {
  streaming: boolean;
  resume: boolean;
  plan: boolean;
  permissions: boolean;
  mcp: boolean;
  images: boolean;
  webSearch: boolean;
}

export type AuthState = "signed-in" | "signed-out" | "could-not-confirm" | "not-installed";

export interface ProviderView {
  id: ProviderId;
  label: string;
  transport: TransportKind;
  blessing: "vendor-acp" | "vendor-sdk" | "community-adapter" | "unsupported";
  installed: boolean;
  version: string | null;
  auth: AuthState;
  terms: ProviderTerms;
  capabilities: ProviderCapabilities;
  consentRequired: boolean;
  consentGranted: boolean;
  installHint: string;
}

export interface RunSummary {
  id: string;
  repoDir: string;
  title: string;
  status: RunStatus;
  stage: Stage;
  startedAt: string | null;
  lastEventAt: string | null;
  eventCount: number;
  seats: SeatView[];
  verification: Verification;
  needsAttention: boolean;
  statusSource: "engine" | "derived by the app";
  branch?: string;
  costUsd?: number;
  tokens?: number;
}

export interface Assumption {
  index: number;
  text: string;
  tag: "risky" | "safe" | "defaulted";
  reason?: string;
}

export interface GateView {
  runId: string;
  specSha256: string;
  tldr: string;
  riskyPlan: Assumption[];
  riskySpec: Assumption[];
  nonGoals: string[];
  notCovered: string[];
  seats: SeatView[];
  policy: "read" | "workspace" | "trusted";
  budgetUsd: number;
  decided?: {
    at: string;
    decision: "approve" | "reject" | "changes";
    specSha256: string;
    accepted: number[];
    corrected: Array<{ index: number; text: string }>;
  };
}

export interface ArtifactRef {
  path: string;
  title: string;
  kind: "markdown" | "json" | "log" | "diff";
  bytes: number;
}

export interface RunDetail extends RunSummary {
  events: EngineEvent[];
  gate: GateView | null;
  artifacts: ArtifactRef[];
  warnings: string[];
}

export interface Settings {
  enginePath: string | null;
  lastFolder: string | null;
  theme: "dark" | "light" | "system";
  notifications: boolean;
  updateCheck: boolean;
  telemetry: false;
}

export const KIRO_TERMS_VERSION = "2026-12-03";

export interface StartRunRequest {
  repoDir: string;
  prompt: string;
  files: string[];
  level: "light" | "full";
  policy: GateView["policy"];
  budgetUsd: number;
  unattended: boolean;
}

export interface ApproveRequest {
  runId: string;
  specSha256: string;
  decision: "approve" | "reject" | "changes";
  accepted: number[];
  corrected: Array<{ index: number; text: string }>;
  note?: string;
}

export interface DesktopApi {
  listRuns(folder: string): Promise<RunSummary[]>;
  openRun(runId: string, repoDir: string): Promise<RunDetail>;
  startRun(request: StartRunRequest): Promise<{ runId: string }>;
  cancelRun(runId: string, repoDir: string): Promise<void>;
  resumeRun(runId: string, repoDir: string): Promise<void>;
  getGate(runId: string, repoDir: string): Promise<GateView | null>;
  approve(request: ApproveRequest): Promise<void>;
  doctor(): Promise<ProviderView[]>;
  grantConsent(providerId: ProviderId): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  readArtifact(runId: string, repoDir: string, relPath: string): Promise<{ text: string; truncated: boolean }>;
  onEvents(runId: string, handler: (batch: { events: EngineEvent[]; warnings: string[] }) => void): () => void;
}
