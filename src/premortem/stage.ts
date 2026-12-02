import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { OsaConfig } from "../domain/osa-config.ts";
import type { ProviderId } from "../domain/run.ts";
import { StageError } from "../domain/errors.ts";
import type { TextCall } from "../ports/text-provider.ts";
import type { EventSink } from "../osa/events.ts";
import type { Sandbox } from "../agents/application.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import type { PhaseHookContext, PhaseHookOutcome } from "../dispatch/driver-loop.ts";
import { nextPhaseSpecPath } from "../dispatch/artifacts.ts";
import { commitPaths } from "../verify/git.ts";
import { repoRelToAbs } from "../util/paths.ts";
import type { Finding, PremortemVerdict } from "./premortem.ts";
import { buildFixPhaseSpec, premortemContextBlock, premortemNotes, runPremortem, writePremortemReport } from "./premortem.ts";

export function choosePremortemProvider(premortem: OsaConfig["premortem"], pair: readonly [ProviderId, ProviderId], canExecute: (p: ProviderId) => boolean): ProviderId {
  if (premortem.provider !== undefined) {
    if (!canExecute(premortem.provider)) throw new StageError(`premortem.provider is ${premortem.provider}, which cannot run commands in print mode; choose a provider that can.`);
    return premortem.provider;
  }
  const pick = [pair[0], pair[1]].find((p) => canExecute(p));
  if (pick === undefined) throw new StageError(`Neither ${pair[0]} nor ${pair[1]} can run commands in print mode, so the pre-mortem cannot prove anything. Pick a pair that includes Claude Code or Codex CLI, or set premortem.mode to "off".`);
  return pick;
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
}

export interface PremortemPhaseResult {
  readonly contextBlock: string;
  readonly outcome: PhaseHookOutcome | undefined;
  readonly verdict: PremortemVerdict | null;
}

export interface PremortemStage {
  afterPhase(ctx: PhaseHookContext, result: RunResult): Promise<PremortemPhaseResult>;
  open(): readonly Finding[];
  notes(): readonly string[];
  warnings(): readonly string[];
}

export function createPremortemStage(i: PremortemStageInput): PremortemStage {
  let open: readonly Finding[] = i.earlier ?? [];
  let fixPhasesUsed = i.fixPhasesUsed ?? 0;
  const notes: string[] = [];
  const warnings: string[] = [];

  const scheduleFixPhase = async (ctx: PhaseHookContext): Promise<PhaseHookOutcome> => {
    const fixPhase = ctx.phase + 1;
    const specPath = nextPhaseSpecPath(ctx.specPath, ctx.phase, false);
    const specAbs = repoRelToAbs(i.repoDir, specPath);
    await mkdir(dirname(specAbs), { recursive: true });
    await writeFile(specAbs, buildFixPhaseSpec(fixPhase, open), "utf8");
    const markerAbs = repoRelToAbs(i.repoDir, i.buildCompletePath);
    const markerPresent = await stat(markerAbs).then(() => true, () => false);
    await rm(markerAbs, { force: true });
    await commitPaths(i.repoDir, `chore: pre-mortem fix phase ${String(fixPhase)} for OSA run ${i.runId}`, markerPresent ? [specPath, i.buildCompletePath] : [specPath]);
    fixPhasesUsed++;
    warnings.push(`The pre-mortem found ${String(open.length)} proven problem(s) after the last stage, so OSA added fix stage ${String(fixPhase)}.`);
    await i.events.emit("premortem_fix_phase", { phase: fixPhase, findings: open.map((f) => f.id) });
    return { extraPhases: 1 };
  };

  return {
    open: () => open,
    notes: () => notes,
    warnings: () => [...warnings, ...open.map((f) => `Pre-mortem finding still open: ${f.claim}`)],
    async afterPhase(ctx, result) {
      if (!result.ok) return { contextBlock: premortemContextBlock(open), outcome: undefined, verdict: null };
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
      notes.push(...premortemNotes(verdict));
      if (verdict.couldNotRun !== null) warnings.push(`The pre-mortem of stage ${String(ctx.phase)} could not be carried out (${verdict.couldNotRun}).`);
      const dir = await writePremortemReport(i.repoDir, i.runId, verdict);
      await commitPaths(i.repoDir, `chore: pre-mortem for phase ${String(ctx.phase)} of OSA run ${i.runId}`, [dir]);
      if (!ctx.isFinalPhase || open.length === 0) return { contextBlock: premortemContextBlock(open), outcome: undefined, verdict };
      if (fixPhasesUsed >= i.premortem.fixPhases) {
        warnings.push(`${String(open.length)} proven problem(s) are still open after ${String(fixPhasesUsed)} fix stage(s), the limit set by premortem.fixPhases.`);
        return { contextBlock: premortemContextBlock(open), outcome: undefined, verdict };
      }
      const outcome = await scheduleFixPhase(ctx);
      return { contextBlock: premortemContextBlock(open), outcome, verdict };
    },
  };
}
