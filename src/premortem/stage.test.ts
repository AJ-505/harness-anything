import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { StageError } from "../domain/errors.ts";
import type { ProviderId, RunConfig } from "../domain/run.ts";
import { defaultOsaConfig } from "../domain/osa-config.ts";
import type { OsaConfig } from "../domain/osa-config.ts";
import type { TextCall } from "../ports/text-provider.ts";
import type { Sandbox } from "../agents/application.ts";
import type { RunResult } from "../dispatch/run-loop.ts";
import type { PhaseHookContext } from "../dispatch/driver-loop.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { choosePremortemProvider, createPremortemStage } from "./stage.ts";

type PremortemConfig = OsaConfig["premortem"];

const RUN_ID = "22222222-2222-4222-8222-222222222222";
const CLAIM = "the parser crashes on an empty input";
const SPEC = "specs/PHASE_1_SPEC.md";
const PAIR = ["claude-code", "codex-cli"] as const;

const ok: RunResult = { ok: true, exitCode: 0, turns: [], halt: null, problems: [], warnings: [] };

const REPORT = JSON.stringify({
  hypotheses: [
    {
      claim: CLAIM,
      severity: "high",
      status: "confirmed",
      location: "src/parse.ts:12",
      evidence: { command: "node check.mjs", output: "TypeError: cannot read properties of undefined" },
      regression_test: null,
    },
  ],
  rechecks: [],
});

function premortem(over: Partial<PremortemConfig> = {}): PremortemConfig {
  return { ...defaultOsaConfig().premortem, mode: "on", ...over };
}

const git = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd }).toString().trim();

async function tempGitRepo(): Promise<string> {
  const dir = await mkdtemp(`${tmpdir()}/premortem-stage-`);
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "osa-test@example.com");
  git(dir, "config", "user.name", "osa-test");
  git(dir, "config", "commit.gpgsign", "false");
  await writeFile(`${dir}/README.md`, "# fixture\n", "utf8");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "initial");
  return dir;
}

async function repoWithBuildComplete(): Promise<string> {
  const dir = await tempGitRepo();
  await writeFile(`${dir}/BUILD_COMPLETE.md`, "done\n", "utf8");
  git(dir, "add", "--", "BUILD_COMPLETE.md");
  git(dir, "commit", "-q", "-m", "build complete");
  return dir;
}

function fakeTextCall(text: string): { call: TextCall; calls: ProviderId[] } {
  const calls: ProviderId[] = [];
  const call: TextCall = (provider) => {
    calls.push(provider);
    return Promise.resolve({ provider, outcome: { ok: true, text, failure: null }, durationMs: 1 });
  };
  return { call, calls };
}

function fakeSandboxFactory(): (repoDir: string) => Promise<Sandbox> {
  return async () => ({ dir: await mkdtemp(`${tmpdir()}/premortem-sandbox-`), cleanup: () => Promise.resolve() });
}

function stageFor(repoDir: string, pm: PremortemConfig, text: string = REPORT) {
  const { call, calls } = fakeTextCall(text);
  const stage = createPremortemStage({
    repoDir,
    runId: RUN_ID,
    prdPath: "baby_prd.md",
    contextPath: "context.md",
    buildCompletePath: "BUILD_COMPLETE.md",
    premortem: pm,
    provider: "claude-code",
    modelOverride: null,
    textCall: call,
    events: new MemoryEventSink(RUN_ID),
    sandboxFactory: fakeSandboxFactory(),
  });
  return { stage, calls };
}

function phaseCtx(phase: number, isFinalPhase: boolean): PhaseHookContext {
  return { phase, specPath: SPEC, isFinalPhase, runConfig: {} as RunConfig };
}

test("choosePremortemProvider: an explicit provider that cannot execute throws", () => {
  assert.throws(
    () => choosePremortemProvider(premortem({ provider: "codex-cli" }), PAIR, (p) => p !== "codex-cli"),
    StageError,
  );
});

test("choosePremortemProvider: an explicit provider that can execute is used, whatever the pair holds", () => {
  assert.equal(choosePremortemProvider(premortem({ provider: "opencode-cli" }), PAIR, () => true), "opencode-cli");
});

test("choosePremortemProvider: with no explicit provider, pair[0] is picked when it can execute", () => {
  assert.equal(choosePremortemProvider(premortem(), PAIR, () => true), "claude-code");
});

test("choosePremortemProvider: with no explicit provider, pair[1] is picked when pair[0] cannot execute", () => {
  assert.equal(choosePremortemProvider(premortem(), PAIR, (p) => p === "codex-cli"), "codex-cli");
});

test("choosePremortemProvider: when neither seat can execute it throws", () => {
  assert.throws(() => choosePremortemProvider(premortem(), PAIR, () => false), StageError);
});

test("a non-final phase: no outcome, the finding claim is in the context block, and the report is written and committed under runs/<runId>/premortem", async () => {
  const repoDir = await tempGitRepo();
  const { stage, calls } = stageFor(repoDir, premortem());
  const result = await stage.afterPhase(phaseCtx(1, false), ok);
  assert.equal(result.outcome, undefined);
  assert.ok(result.contextBlock.includes(CLAIM));
  assert.deepEqual(stage.open().map((f) => f.claim), [CLAIM]);
  assert.equal(calls.length, 1);
  const report = JSON.parse(await readFile(`${repoDir}/runs/${RUN_ID}/premortem/phase-1.json`, "utf8")) as { open: unknown[] };
  assert.equal(report.open.length, 1);
  assert.equal(git(repoDir, "ls-files", `runs/${RUN_ID}/premortem/phase-1.json`), `runs/${RUN_ID}/premortem/phase-1.json`);
});

test("the final phase with an open finding: returns extraPhases 1, removes BUILD_COMPLETE.md and writes the next phase spec", async () => {
  const repoDir = await repoWithBuildComplete();
  const { stage } = stageFor(repoDir, premortem());
  const result = await stage.afterPhase(phaseCtx(1, true), ok);
  assert.deepEqual(result.outcome, { extraPhases: 1 });
  await assert.rejects(stat(`${repoDir}/BUILD_COMPLETE.md`), { code: "ENOENT" });
  assert.equal(git(repoDir, "ls-files", "BUILD_COMPLETE.md"), "", "the removal is committed");
  const spec = await readFile(`${repoDir}/specs/PHASE_2_SPEC.md`, "utf8");
  assert.ok(spec.includes(CLAIM));
});

test("the final phase with premortem.fixPhases 0: no outcome, BUILD_COMPLETE.md is kept, and warnings() names the open finding", async () => {
  const repoDir = await repoWithBuildComplete();
  const { stage } = stageFor(repoDir, premortem({ fixPhases: 0 }));
  const result = await stage.afterPhase(phaseCtx(1, true), ok);
  assert.equal(result.outcome, undefined);
  await stat(`${repoDir}/BUILD_COMPLETE.md`);
  assert.ok(stage.warnings().length > 0);
  assert.ok(stage.warnings().some((w) => w.includes(CLAIM)));
});

test("when RunResult.ok is false the textCall is never called and no outcome is returned", async () => {
  const repoDir = await tempGitRepo();
  const { stage, calls } = stageFor(repoDir, premortem());
  const failed: RunResult = { ok: false, exitCode: 6, turns: [], halt: null, problems: ["continuity failed"], warnings: [] };
  const result = await stage.afterPhase(phaseCtx(1, false), failed);
  assert.equal(calls.length, 0);
  assert.equal(result.outcome, undefined);
  assert.equal(result.verdict, null);
});
