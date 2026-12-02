import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { OsaConfig } from "../domain/osa-config.ts";
import type { ProviderId } from "../domain/run.ts";
import type { TextCall } from "../ports/text-provider.ts";
import type { EventSink } from "../osa/events.ts";
import type { Sandbox } from "../agents/application.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import type { PhaseHookContext, PhaseHookOutcome } from "../dispatch/driver-loop.ts";
import { nextPhaseSpecPath } from "../dispatch/artifacts.ts";
import { commitPaths, unstagePaths } from "../verify/git.ts";
import { repoRelToAbs } from "../util/paths.ts";
import type { Finding, PremortemVerdict, PriorFindings } from "./premortem.ts";
import { buildFixPhaseSpec, premortemContextBlock, runPremortem, withholdIfSecret, writePremortemReport } from "./premortem.ts";

export type PremortemProviderChoice = { readonly ok: true; readonly provider: ProviderId } | { readonly ok: false; readonly warning: string };

/** Who runs the pre-mortem: `premortem.provider` if set, else seat 1, else seat 0. A choice that cannot be made is a warning, never a throw. */
export function choosePremortemProvider(premortem: OsaConfig["premortem"], pair: readonly [ProviderId, ProviderId], canExecute: (p: ProviderId) => boolean): PremortemProviderChoice {
  if (premortem.provider !== undefined) {
    if (!canExecute(premortem.provider)) return { ok: false, warning: `premortem.provider is ${premortem.provider}, which cannot run commands in print mode, so the pre-mortem is skipped; choose a provider that can.` };
    return { ok: true, provider: premortem.provider };
  }
  const pick = [pair[1], pair[0]].find((p) => canExecute(p));
  if (pick === undefined) return { ok: false, warning: `Neither ${pair[0]} nor ${pair[1]} can run commands in print mode, so the pre-mortem is skipped and cannot prove anything. Pick a pair that includes Claude Code or Codex CLI, or set premortem.mode to "off".` };
  return { ok: true, provider: pick };
}

/** The pre-mortem state a resumed build starts from: the open findings of its last finished phase, or a refusal when they cannot be read. */
export function resumedPremortemState(prior: PriorFindings, fixPhasesUsed: number): Pick<PremortemStageInput, "earlier" | "fixPhasesUsed" | "refusal"> {
  return prior.ok ? { earlier: prior.open, fixPhasesUsed } : { refusal: prior.reason };
}

export interface PremortemStageInput {
  readonly repoDir: string;
  readonly runId: string;
  readonly prdPath: string;
  readonly contextPath: string;
  readonly buildCompletePath: string;
  readonly premortem: OsaConfig["premortem"];
  readonly provider: ProviderId;
  readonly modelOverride: string | null;
  readonly textCall: TextCall;
  readonly events: EventSink;
  readonly sandboxFactory?: (repoDir: string) => Promise<Sandbox>;
  readonly earlier?: readonly Finding[];
  readonly fixPhasesUsed?: number;
  /** Set when a resumed build's findings cannot be read: the pre-mortem then runs nothing for the build. */
  readonly refusal?: string;
}

export interface PremortemPhaseResult {
  readonly contextBlock: string;
  readonly outcome: PhaseHookOutcome | undefined;
  readonly verdict: PremortemVerdict | null;
}

export interface PremortemStage {
  afterPhase(ctx: PhaseHookContext, result: RunResult): Promise<PremortemPhaseResult>;
  open(): readonly Finding[];
  warnings(): readonly string[];
}

export function createPremortemStage(i: PremortemStageInput): PremortemStage {
  let open: readonly Finding[] = i.earlier ?? [];
  let fixPhasesUsed = i.fixPhasesUsed ?? 0;
  const warnings: string[] = [];
  if (i.refusal !== undefined) {
    warnings.push(`The pre-mortem refused to run on this resumed build: ${withholdIfSecret(i.refusal)}. It is skipped for the rest of the build, and no finding is assumed.`);
  }

  const scheduleFixPhase = async (ctx: PhaseHookContext, findings: readonly Finding[]): Promise<PhaseHookOutcome> => {
    const fixPhase = ctx.phase + 1;
    const specPath = nextPhaseSpecPath(ctx.specPath, ctx.phase, false);
    const specAbs = repoRelToAbs(i.repoDir, specPath);
    const specBefore = await readFile(specAbs, "utf8").catch(() => null);
    await mkdir(dirname(specAbs), { recursive: true });
    await writeFile(specAbs, buildFixPhaseSpec(fixPhase, findings), "utf8");
    const markerAbs = repoRelToAbs(i.repoDir, i.buildCompletePath);
    const marker = await readFile(markerAbs, "utf8").catch(() => null);
    await rm(markerAbs, { force: true });
    const paths = marker !== null ? [specPath, i.buildCompletePath] : [specPath];
    try {
      await commitPaths(i.repoDir, `chore: pre-mortem fix phase ${String(fixPhase)} for OSA run ${i.runId}`, paths);
    } catch (err) {
      // No fix stage was committed, so the build must not look finished: unstage what this call staged, then put back the marker and the spec as they were.
      await unstagePaths(i.repoDir, paths).catch(() => undefined);
      if (marker !== null) await writeFile(markerAbs, marker, "utf8");
      if (specBefore === null) await rm(specAbs, { force: true });
      else await writeFile(specAbs, specBefore, "utf8");
      throw err;
    }
    fixPhasesUsed++;
    warnings.push(`The pre-mortem found ${String(findings.length)} proven problem(s) after the last stage, so OSA added fix stage ${String(fixPhase)}.`);
    await i.events.emit("premortem_fix_phase", { phase: fixPhase, findings: findings.map((f) => f.id) });
    return { extraPhases: 1 };
  };

  const check = async (ctx: PhaseHookContext): Promise<PremortemPhaseResult> => {
    const verdict = await runPremortem({
      repoDir: i.repoDir,
      phase: ctx.phase,
      isFinalPhase: ctx.isFinalPhase,
      specPath: ctx.specPath,
      contextPath: i.contextPath,
      prdPath: i.prdPath,
      earlier: open,
      maxHypotheses: i.premortem.maxHypotheses,
      provider: i.provider,
      modelOverride: i.modelOverride,
      textCall: i.textCall,
      events: i.events,
      timeoutMs: i.premortem.timeoutMs,
      ...(i.sandboxFactory !== undefined ? { sandboxFactory: i.sandboxFactory } : {}),
    });
    open = verdict.open;
    if (verdict.couldNotRun !== null) warnings.push(`The pre-mortem of stage ${String(ctx.phase)} could not be carried out (${verdict.couldNotRun}).`);
    if (verdict.suite === "could_not_run" && verdict.unconfirmed.length > 0) {
      warnings.push(`The pre-mortem could not run this project's tests, so it cannot confirm ${String(verdict.unconfirmed.length)} finding(s) as fixed. They stay open and no extra fix stage is added for them.`);
    }
    const dir = await writePremortemReport(i.repoDir, i.runId, verdict);
    await commitPaths(i.repoDir, `chore: pre-mortem for phase ${String(ctx.phase)} of OSA run ${i.runId}`, [dir]);
    const needsFix = open.filter((f) => !verdict.unconfirmed.includes(f.id));
    if (!ctx.isFinalPhase || needsFix.length === 0) return { contextBlock: premortemContextBlock(open), outcome: undefined, verdict };
    if (fixPhasesUsed >= i.premortem.fixPhases) {
      warnings.push(`${String(open.length)} proven problem(s) are still open after ${String(fixPhasesUsed)} fix stage(s), the limit set by premortem.fixPhases.`);
      return { contextBlock: premortemContextBlock(open), outcome: undefined, verdict };
    }
    const outcome = await scheduleFixPhase(ctx, needsFix);
    return { contextBlock: premortemContextBlock(open), outcome, verdict };
  };

  return {
    open: () => open,
    warnings: () => [...warnings, ...open.map((f) => `Pre-mortem finding still open: ${f.claim}`)],
    async afterPhase(ctx, result) {
      const passThrough = (): PremortemPhaseResult => ({ contextBlock: premortemContextBlock(open), outcome: undefined, verdict: null });
      if (i.refusal !== undefined || !result.ok) return passThrough();
      try {
        return await check(ctx);
      } catch (err) {
        // Nothing the pre-mortem does may stop the build: a failure here is a warning and the build goes on.
        warnings.push(`The pre-mortem of stage ${String(ctx.phase)} could not finish (${withholdIfSecret(err instanceof Error ? err.message : String(err))}), so the build goes on without its result.`);
        return passThrough();
      }
    },
  };
}
