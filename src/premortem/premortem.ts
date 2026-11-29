import { NO_QUESTIONS } from "../osa/prompt-rules.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall } from "../ports/text-provider.ts";
import type { EventSink } from "../osa/events.ts";
import { extractJsonObject } from "../osa/intake.ts";
import { createSandbox } from "../agents/application.ts";
import type { Sandbox } from "../agents/application.ts";
import { repoRelToAbs } from "../util/paths.ts";

const EvidenceSchema = z.strictObject({
  command: z.string().max(2000),
  output: z.string().max(4000),
});

const HypothesisSchema = z.strictObject({
  claim: z.string().min(1).max(600),
  severity: z.enum(["critical", "high", "medium", "low"]),
  status: z.enum(["confirmed", "refuted", "unverified"]),
  location: z.string().max(300).nullable().default(null),
  evidence: EvidenceSchema.nullable().default(null),
  regression_test: z.string().max(4000).nullable().default(null),
});

const RecheckSchema = z.strictObject({
  id: z.string().min(1).max(40),
  status: z.enum(["fixed", "still-failing", "unverified"]),
  evidence: EvidenceSchema.nullable().default(null),
});

export const PremortemReportSchema = z.strictObject({
  hypotheses: z.array(HypothesisSchema).max(30),
  rechecks: z.array(RecheckSchema).max(30).default([]),
});
export type PremortemReport = z.infer<typeof PremortemReportSchema>;

export type Severity = z.infer<typeof HypothesisSchema>["severity"];

export interface Finding {
  readonly id: string;
  readonly phase: number;
  readonly claim: string;
  readonly severity: Severity;
  readonly location: string | null;
  readonly command: string;
  readonly output: string;
  readonly regressionTest: string | null;
}

export interface PremortemVerdict {
  readonly phase: number;
  readonly open: readonly Finding[];
  readonly newlyConfirmed: readonly Finding[];
  readonly closed: readonly Finding[];
  readonly refuted: readonly string[];
  readonly unverified: readonly string[];
  readonly downgraded: readonly string[];
  readonly couldNotRun: string | null;
}

function hasEvidence(e: z.infer<typeof EvidenceSchema> | null): e is z.infer<typeof EvidenceSchema> {
  return e !== null && e.command.trim() !== "" && e.output.trim() !== "";
}

export function evaluatePremortem(phase: number, earlier: readonly Finding[], report: PremortemReport): PremortemVerdict {
  const rechecks = new Map(report.rechecks.map((r) => [r.id, r] as const));
  const closed: Finding[] = [];
  const carried: Finding[] = [];
  for (const f of earlier) {
    const r = rechecks.get(f.id);
    if (r !== undefined && r.status === "fixed" && hasEvidence(r.evidence)) closed.push(f);
    else carried.push(r !== undefined && r.status === "still-failing" && hasEvidence(r.evidence) ? { ...f, output: r.evidence.output } : f);
  }
  const newlyConfirmed: Finding[] = [];
  const refuted: string[] = [];
  const unverified: string[] = [];
  const downgraded: string[] = [];
  report.hypotheses.forEach((h, i) => {
    if (h.status === "refuted") return void refuted.push(h.claim);
    if (h.status === "unverified") return void unverified.push(h.claim);
    if (!hasEvidence(h.evidence)) {
      downgraded.push(h.claim);
      return void unverified.push(h.claim);
    }
    newlyConfirmed.push({
      id: `PM${String(phase)}-${String(i + 1)}`,
      phase,
      claim: h.claim,
      severity: h.severity,
      location: h.location,
      command: h.evidence.command,
      output: h.evidence.output,
      regressionTest: h.regression_test,
    });
  });
  return { phase, open: [...carried, ...newlyConfirmed], newlyConfirmed, closed, refuted, unverified, downgraded, couldNotRun: null };
}

function renderEarlier(earlier: readonly Finding[]): string {
  if (earlier.length === 0) return "There are no earlier findings to check again. Leave \"rechecks\" as [].";
  return [
    "Earlier confirmed findings. The coding agents were told to fix them. Run each repro command again and report each one in \"rechecks\":",
    ...earlier.map((f) => `- id ${f.id}: ${f.claim}\n  repro command: ${f.command}`),
    '"fixed" needs the command and its passing output as evidence. Without evidence a finding stays open.',
  ].join("\n");
}

export function buildPremortemPrompt(input: { readonly phase: number; readonly isFinalPhase: boolean; readonly specPath: string; readonly contextPath: string; readonly prdPath: string; readonly maxHypotheses: number; readonly earlier: readonly Finding[] }, retryNote: string | null = null): string {
  return [
    `You are the pre-mortem agent for phase ${String(input.phase)}${input.isFinalPhase ? " (the final phase)" : ""} of a build. ${NO_QUESTIONS}`,
    "Imagine the finished system has failed in production. Work out why. Then prove or disprove each reason against the CURRENT code.",
    `You are in a disposable copy of the repository. You can read files and run commands. Nothing you change here is kept. Read ${input.prdPath}, ${input.contextPath} and ${input.specPath} first, then the code.`,
    `1. Write at most ${String(input.maxHypotheses)} concrete hypotheses about what can go wrong: wrong results on edge inputs, unhandled errors, crashes, data loss, races, security holes, behaviour that breaks an acceptance criterion. Prefer the ones with the worst consequence.`,
    "2. For each one, try to PROVE it: write a small script or test in this copy and run it. Show the command and its real output.",
    '3. Mark each "confirmed" only when the command output shows the failure. Mark it "refuted" when you ran a check and the code behaves correctly. Mark it "unverified" when you could not check it. A "confirmed" without a command and its output does not count.',
    '4. For each confirmed one, give a regression test (full file content or a test case) that fails now and passes when the defect is fixed, in "regression_test".',
    "Do not fix the code. Your job is to find and prove failures; the coding agents fix them.",
    renderEarlier(input.earlier),
    "Reply with ONLY one JSON object, no prose before or after:",
    '{"hypotheses":[{"claim":"...","severity":"critical|high|medium|low","status":"confirmed|refuted|unverified","location":"file:line or null","evidence":{"command":"...","output":"..."} or null,"regression_test":"... or null"}],"rechecks":[{"id":"...","status":"fixed|still-failing|unverified","evidence":{"command":"...","output":"..."} or null}]}',
    ...(retryNote !== null ? [`Your previous reply could not be used: ${retryNote}. Reply again with the JSON object only.`] : []),
  ].join("\n\n");
}

export interface PremortemInput {
  readonly repoDir: string;
  readonly phase: number;
  readonly isFinalPhase: boolean;
  readonly specPath: string;
  readonly contextPath: string;
  readonly prdPath: string;
  readonly earlier: readonly Finding[];
  readonly maxHypotheses: number;
  readonly provider: ProviderId;
  readonly modelOverride: string | null;
  readonly textCall: TextCall;
  readonly events: EventSink;
  readonly timeoutMs: number;
  readonly sandboxFactory?: (repoDir: string) => Promise<Sandbox>;
}

export async function runPremortem(i: PremortemInput): Promise<PremortemVerdict> {
  const sandbox = await (i.sandboxFactory ?? ((d: string) => createSandbox(d)))(i.repoDir);
  try {
    const verdict = await askUntilReadable(i, sandbox.dir);
    await i.events.emit("premortem_check", {
      phase: i.phase,
      provider: i.provider,
      confirmed: verdict.newlyConfirmed.length,
      closed: verdict.closed.length,
      open: verdict.open.length,
      refuted: verdict.refuted.length,
      unverified: verdict.unverified.length,
      downgraded: verdict.downgraded.length,
      couldNotRun: verdict.couldNotRun,
    });
    return verdict;
  } finally {
    try {
      await sandbox.cleanup();
    } catch (err) {
      await i.events.emit("premortem_sandbox_leftover", { dir: sandbox.dir, reason: err instanceof Error ? err.message : String(err) });
    }
  }
}

async function askUntilReadable(i: PremortemInput, cwd: string): Promise<PremortemVerdict> {
  let note: string | null = null;
  let last = "no attempt was made";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const call = await i.textCall(
      i.provider,
      { prompt: buildPremortemPrompt(i, note), cwd, timeoutMs: i.timeoutMs, tier: "verification-grade", webSearch: false, execute: true, modelOverride: i.modelOverride },
      "premortem",
    );
    if (!call.outcome.ok || call.outcome.text === null) {
      last = call.outcome.failure?.message ?? "the provider returned no text";
      note = null;
      continue;
    }
    try {
      return evaluatePremortem(i.phase, i.earlier, PremortemReportSchema.parse(extractJsonObject(call.outcome.text)));
    } catch (err) {
      last = err instanceof z.ZodError ? z.prettifyError(err) : err instanceof Error ? err.message : String(err);
      note = last;
    }
  }
  return { phase: i.phase, open: [...i.earlier], newlyConfirmed: [], closed: [], refuted: [], unverified: [], downgraded: [], couldNotRun: last };
}

function renderFinding(f: Finding): string {
  return [
    `### ${f.id} (${f.severity}): ${f.claim}`,
    ...(f.location !== null ? [`Where: ${f.location}`] : []),
    "Repro command:",
    "```",
    f.command,
    "```",
    "Output that shows the failure:",
    "```",
    f.output,
    "```",
    ...(f.regressionTest !== null ? ["Regression test to add (it must fail before the fix and pass after it):", "```", f.regressionTest, "```"] : []),
  ].join("\n");
}

export function premortemContextBlock(open: readonly Finding[]): string {
  if (open.length === 0) return "";
  return [
    "",
    "## Confirmed pre-mortem findings: fix these first",
    "An independent pre-mortem agent proved these defects against the committed code. Before your own Part, the first agent fixes each one and the second agent adds its regression test. Each finding stays open until its repro command passes.",
    "",
    ...open.map(renderFinding),
    "",
  ].join("\n");
}

export function buildFixPhaseSpec(phase: number, open: readonly Finding[]): string {
  return [
    `# PHASE_${String(phase)}_SPEC.md: pre-mortem fix phase`,
    "",
    "## Goal",
    "The pre-mortem agent proved the defects below against the built code. Fix every one of them. Do not add new features.",
    "",
    "## Scope",
    "Only the defects listed here, and the tests that prove each one is fixed.",
    "",
    "## Part A (first agent)",
    "Fix the cause of every finding below in the code. Run each repro command and make sure it no longer shows the failure. Commit the fixes.",
    "",
    "## Part B (second agent)",
    "Add each finding's regression test (or an equivalent test) to the project's test suite, run the whole suite, and fix anything Part A missed. Commit the tests.",
    "",
    "## Findings",
    "",
    ...open.map(renderFinding),
    "",
    "## Acceptance-criteria mapping",
    "Every acceptance criterion of the locked PRD must still pass. Each finding above is closed only when its repro command passes and its regression test is in the suite.",
    "",
    "## Out of scope for this phase",
    "New features, refactors that the fixes do not need, and changes to the locked PRD.",
    "",
  ].join("\n");
}

export function premortemNotes(v: PremortemVerdict): string[] {
  if (v.couldNotRun !== null) return [`The pre-mortem check of stage ${String(v.phase)} could NOT be carried out (${v.couldNotRun}).`];
  const lines = [
    `Pre-mortem of stage ${String(v.phase)}: ${String(v.newlyConfirmed.length)} new problem(s) proven, ${String(v.refuted.length)} suspected problem(s) disproven, ${String(v.closed.length)} earlier problem(s) shown fixed, ${String(v.open.length)} still open.`,
  ];
  for (const f of v.open) lines.push(`Still open: ${f.claim}`);
  return lines;
}

export function premortemDirRel(runId: string): string {
  return `runs/${runId}/premortem`;
}

export async function writePremortemReport(repoDir: string, runId: string, v: PremortemVerdict): Promise<string> {
  const dir = premortemDirRel(runId);
  await mkdir(repoRelToAbs(repoDir, dir), { recursive: true });
  const base = `${dir}/phase-${String(v.phase)}`;
  await writeFile(repoRelToAbs(repoDir, `${base}.json`), `${JSON.stringify(v, null, 2)}\n`, "utf8");
  const md = [
    `# Pre-mortem, phase ${String(v.phase)}`,
    "",
    ...premortemNotes(v).map((l) => `- ${l}`),
    ...(v.refuted.length > 0 ? ["", "## Disproven", ...v.refuted.map((c) => `- ${c}`)] : []),
    ...(v.unverified.length > 0 ? ["", "## Could not be checked", ...v.unverified.map((c) => `- ${c}`)] : []),
    ...(v.open.length > 0 ? ["", "## Open findings", "", ...v.open.map(renderFinding)] : []),
    "",
  ].join("\n");
  await writeFile(repoRelToAbs(repoDir, `${base}.md`), md, "utf8");
  return dir;
}

const FindingSchema = z.strictObject({
  id: z.string().min(1),
  phase: z.number().int().min(1),
  claim: z.string().min(1),
  severity: z.enum(["critical", "high", "medium", "low"]),
  location: z.string().nullable(),
  command: z.string(),
  output: z.string(),
  regressionTest: z.string().nullable(),
});

export async function readOpenFindings(repoDir: string, runId: string, phase: number): Promise<readonly Finding[]> {
  const text = await readFile(repoRelToAbs(repoDir, `${premortemDirRel(runId)}/phase-${String(phase)}.json`), "utf8").catch(() => null);
  if (text === null) return [];
  const parsed = z.looseObject({ open: z.array(FindingSchema) }).safeParse(JSON.parse(text));
  return parsed.success ? parsed.data.open : [];
}
