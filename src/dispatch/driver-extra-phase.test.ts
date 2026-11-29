import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { DriveConfig } from "../domain/driver.ts";
import type { RunConfig } from "../domain/run.ts";
import type { RunResult } from "./run-loop.ts";
import { runDrive } from "./driver-loop.ts";
import type { PhaseHookContext, PhaseHookOutcome } from "./driver-loop.ts";
import { nextPhaseSpecPath } from "./artifacts.ts";

function config(dir: string): DriveConfig {
  return {
    repo_dir: dir,
    driver_run_id: randomUUID(),
    starting_phase: 1,
    starting_spec_path: "specs/PHASE_1_SPEC.md",
    baby_prd_path: "baby_prd.md",
    context_path: "context.md",
    target_total_phases: 1,
    max_phases: 25,
    executor_providers: ["claude-code", "codex-cli"],
    reviewer_provider: null,
    turn_timeout_ms: 1_800_000,
    build_complete_path: "BUILD_COMPLETE.md",
    chat_log_gitignored: true,
  };
}

const ok: RunResult = { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };

function fakeDispatch(dir: string, runs: RunConfig[], result: RunResult = ok) {
  return async (rc: RunConfig): Promise<RunResult> => {
    runs.push(rc);
    await writeFile(`${dir}/BUILD_COMPLETE.md`, "done\n", "utf8");
    return result;
  };
}

function addFixPhaseHook(dir: string, specPath: string) {
  return async (c: PhaseHookContext): Promise<PhaseHookOutcome | undefined> => {
    if (c.phase !== 1) return undefined;
    await rm(`${dir}/BUILD_COMPLETE.md`);
    await mkdir(`${dir}/specs`, { recursive: true });
    await writeFile(`${dir}/${nextPhaseSpecPath(specPath, 1, false)}`, "fix\n", "utf8");
    return { extraPhases: 1 };
  };
}

test("an afterPhase extraPhases outcome adds phase 2, and both phases are dispatched as final phases", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const cfg = config(dir);
  const result = await runDrive(cfg, {
    runDispatchFn: fakeDispatch(dir, runs) as never,
    hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(runs.map((rc) => rc.phase), [1, 2], "phase 2 was dispatched");
  assert.equal(runs[0]?.is_final_phase, true, "phase 1 was the final phase when it ran");
  assert.equal(runs[1]?.is_final_phase, true, "phase 2 is the final phase after the extra phase");
});

test("an extraPhases outcome is ignored when the phase RunResult is not ok: the drive halts and no extra phase is dispatched", async () => {
  const dir = await mkdtemp(`${tmpdir()}/driver-extra-phase-`);
  const runs: RunConfig[] = [];
  const failed: RunResult = { ok: false, exitCode: 6, turns: [], halt: null, problems: ["continuity failed"], warnings: [] };
  const cfg = config(dir);
  const result = await runDrive(cfg, {
    runDispatchFn: fakeDispatch(dir, runs, failed) as never,
    hooks: { afterPhase: addFixPhaseHook(dir, cfg.starting_spec_path) },
  });
  assert.equal(result.ok, false);
  assert.equal(result.finalStateId, "D1_RUN_ERRORED");
  assert.deepEqual(runs.map((rc) => rc.phase), [1], "phase 2 was never dispatched");
});
