import { test } from "node:test";
import assert from "node:assert/strict";
import { InternalError } from "../domain/errors.ts";
import { MemoryEventSink } from "../osa/events.ts";
import { scriptedTextCall } from "../osa/fixtures.test.ts";
import type { Finding, PremortemReport, PremortemInput } from "./premortem.ts";
import { buildFixPhaseSpec, buildPremortemPrompt, evaluatePremortem, premortemContextBlock, readOpenFindings, runPremortem, writePremortemReport } from "./premortem.ts";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { Sandbox } from "../agents/application.ts";

const finding = (over: Partial<Finding> = {}): Finding => ({
  id: "PM1-1",
  phase: 1,
  claim: "Empty input crashes the parser",
  severity: "high",
  location: "src/parse.ts:12",
  command: "node scripts/empty.ts",
  output: "TypeError: cannot read properties of undefined",
  regressionTest: "test('empty input', () => {})",
  ...over,
});

const hypothesis = (over: Partial<PremortemReport["hypotheses"][number]> = {}): PremortemReport["hypotheses"][number] => ({
  claim: "A claim",
  severity: "medium",
  status: "confirmed",
  location: null,
  evidence: { command: "node check.ts", output: "fails" },
  regression_test: null,
  ...over,
});

const report = (over: Partial<PremortemReport> = {}): PremortemReport => ({ hypotheses: [], rechecks: [], ...over });

test("evaluatePremortem: a confirmed hypothesis without usable evidence is downgraded to unverified and never opened", () => {
  const v = evaluatePremortem(
    1,
    [],
    report({
      hypotheses: [
        hypothesis({ claim: "no evidence", evidence: null }),
        hypothesis({ claim: "empty command", evidence: { command: "  ", output: "out" } }),
        hypothesis({ claim: "empty output", evidence: { command: "node x.ts", output: "" } }),
      ],
    }),
  );
  assert.deepEqual(v.downgraded, ["no evidence", "empty command", "empty output"]);
  assert.deepEqual(v.unverified, ["no evidence", "empty command", "empty output"]);
  assert.deepEqual(v.open, []);
  assert.deepEqual(v.newlyConfirmed, []);
});

test("evaluatePremortem: a confirmed hypothesis with evidence becomes a finding with id PM<phase>-<n> and is open and newly confirmed", () => {
  const v = evaluatePremortem(
    2,
    [],
    report({
      hypotheses: [
        hypothesis({ claim: "unproven", evidence: null }),
        hypothesis({ claim: "proven", severity: "critical", location: "src/a.ts:3", evidence: { command: "node a.ts", output: "boom" }, regression_test: "test a" }),
      ],
    }),
  );
  const expected: Finding = { id: "PM2-2", phase: 2, claim: "proven", severity: "critical", location: "src/a.ts:3", command: "node a.ts", output: "boom", regressionTest: "test a" };
  assert.deepEqual(v.newlyConfirmed, [expected]);
  assert.deepEqual(v.open, [expected]);
  assert.equal(v.phase, 2);
  assert.equal(v.couldNotRun, null);
});

test("evaluatePremortem: refuted and unverified hypotheses are listed by claim and neither opened", () => {
  const v = evaluatePremortem(
    1,
    [],
    report({
      hypotheses: [hypothesis({ claim: "disproven", status: "refuted", evidence: { command: "node ok.ts", output: "ok" } }), hypothesis({ claim: "unchecked", status: "unverified", evidence: null })],
    }),
  );
  assert.deepEqual(v.refuted, ["disproven"]);
  assert.deepEqual(v.unverified, ["unchecked"]);
  assert.deepEqual(v.downgraded, []);
  assert.deepEqual(v.open, []);
});

test("evaluatePremortem: an earlier finding rechecked fixed with evidence is closed and leaves open", () => {
  const earlier = [finding({ id: "PM1-1" })];
  const v = evaluatePremortem(2, earlier, report({ rechecks: [{ id: "PM1-1", status: "fixed", evidence: { command: "node scripts/empty.ts", output: "ok" } }] }));
  assert.deepEqual(v.closed, earlier);
  assert.deepEqual(v.open, []);
});

test("evaluatePremortem: an earlier finding rechecked fixed without evidence, or not rechecked at all, stays open", () => {
  const earlier = [finding({ id: "PM1-1" }), finding({ id: "PM1-2", claim: "second" })];
  const v = evaluatePremortem(2, earlier, report({ rechecks: [{ id: "PM1-1", status: "fixed", evidence: null }] }));
  assert.deepEqual(v.closed, []);
  assert.deepEqual(v.open.map((f) => f.id), ["PM1-1", "PM1-2"]);
});

test("evaluatePremortem: an earlier finding rechecked still-failing with evidence stays open with its output updated", () => {
  const earlier = [finding({ id: "PM1-1", output: "old output" })];
  const v = evaluatePremortem(2, earlier, report({ rechecks: [{ id: "PM1-1", status: "still-failing", evidence: { command: "node scripts/empty.ts", output: "new output" } }] }));
  assert.deepEqual(v.closed, []);
  assert.equal(v.open.length, 1);
  assert.equal(v.open[0]?.id, "PM1-1");
  assert.equal(v.open[0]?.output, "new output");
  assert.equal(v.open[0]?.command, "node scripts/empty.ts");
});

test("buildPremortemPrompt: lists each earlier finding's id and repro command, the hypothesis maximum, and the retry note when given", () => {
  const input = { phase: 2, isFinalPhase: false, specPath: "spec.md", contextPath: "ctx.md", prdPath: "prd.md", maxHypotheses: 7, earlier: [finding({ id: "PM1-1", command: "node scripts/empty.ts" }), finding({ id: "PM1-4", command: "npm run repro-race" })] };
  const prompt = buildPremortemPrompt(input);
  assert.match(prompt, /PM1-1/);
  assert.match(prompt, /repro command: node scripts\/empty\.ts/);
  assert.match(prompt, /PM1-4/);
  assert.match(prompt, /repro command: npm run repro-race/);
  assert.match(prompt, /at most 7 concrete hypotheses/);
  assert.match(prompt, /Do not fix the code/);
  assert.doesNotMatch(prompt, /could not be used/);
  const retried = buildPremortemPrompt(input, "the reply was not valid JSON");
  assert.match(retried, /Your previous reply could not be used: the reply was not valid JSON\. Reply again with the JSON object only\./);
});

test("premortemContextBlock: empty for no findings; otherwise tells the builder to fix these first, with id, command and regression test", () => {
  assert.equal(premortemContextBlock([]), "");
  const block = premortemContextBlock([finding({ id: "PM1-3", command: "node scripts/race.ts", regressionTest: "test('race', () => {})" })]);
  assert.match(block, /fix these first/);
  assert.match(block, /PM1-3/);
  assert.match(block, /node scripts\/race\.ts/);
  assert.match(block, /test\('race', \(\) => \{\}\)/);
});

test("buildFixPhaseSpec: has the two agent parts and names each finding", () => {
  const spec = buildFixPhaseSpec(3, [finding({ id: "PM3-1" }), finding({ id: "PM3-2", claim: "second defect" })]);
  assert.match(spec, /# PHASE_3_SPEC\.md/);
  assert.ok(spec.includes("## Part A (first agent)"));
  assert.ok(spec.includes("## Part B (second agent)"));
  assert.match(spec, /PM3-1/);
  assert.match(spec, /PM3-2/);
  assert.match(spec, /second defect/);
});

function fakeSandbox(dir: string): { sandbox: Sandbox; cleanups: () => number } {
  let cleanups = 0;
  return {
    sandbox: {
      dir,
      cleanup: () => {
        cleanups += 1;
        return Promise.resolve();
      },
    },
    cleanups: () => cleanups,
  };
}

function premortemInput(over: Partial<PremortemInput>): PremortemInput {
  return {
    repoDir: "/fake/repo",
    phase: 2,
    isFinalPhase: false,
    specPath: "spec.md",
    contextPath: "ctx.md",
    prdPath: "prd.md",
    earlier: [finding({ id: "PM1-1" })],
    maxHypotheses: 5,
    provider: "codex-cli",
    modelOverride: null,
    textCall: scriptedTextCall([]).call,
    events: new MemoryEventSink(),
    timeoutMs: 1000,
    ...over,
  };
}

const validReply = JSON.stringify({ hypotheses: [{ claim: "Disproven claim", severity: "low", status: "refuted", evidence: { command: "node ok.ts", output: "ok" } }], rechecks: [] });

test("runPremortem: an unreadable first reply is retried with a note; the verdict comes from the second reply; the call runs executable in the sandbox; the sandbox is cleaned up", async () => {
  const sandbox = fakeSandbox("/fake/sandbox/repo");
  const script = scriptedTextCall(["this is not json", validReply]);
  const events = new MemoryEventSink();
  const v = await runPremortem(premortemInput({ textCall: script.call, events, sandboxFactory: () => Promise.resolve(sandbox.sandbox) }));
  assert.deepEqual(v.refuted, ["Disproven claim"]);
  assert.equal(v.couldNotRun, null);
  assert.equal(script.requests.length, 2);
  assert.match(script.requests[1]?.req.prompt ?? "", /could not be used/);
  for (const r of script.requests) {
    assert.equal(r.req.execute, true);
    assert.equal(r.req.cwd, "/fake/sandbox/repo");
    assert.equal(r.provider, "codex-cli");
  }
  assert.equal(sandbox.cleanups(), 1);
  assert.equal(events.events.find((e) => e.event === "premortem_check")?.data["refuted"], 1);
});

test("runPremortem: when both calls fail, couldNotRun is set and open is the earlier findings; the sandbox is still cleaned up", async () => {
  const sandbox = fakeSandbox("/fake/sandbox/repo");
  const earlier = [finding({ id: "PM1-1" }), finding({ id: "PM1-2", claim: "second" })];
  const script = scriptedTextCall([new InternalError("provider down"), new InternalError("provider down")]);
  const v = await runPremortem(premortemInput({ textCall: script.call, earlier, sandboxFactory: () => Promise.resolve(sandbox.sandbox) }));
  assert.equal(script.requests.length, 2);
  assert.equal(typeof v.couldNotRun, "string");
  assert.ok((v.couldNotRun ?? "").length > 0);
  assert.deepEqual(v.open, earlier);
  assert.equal(sandbox.cleanups(), 1);
});

test("readOpenFindings: a resumed build reads back the open findings of the last finished phase, and a missing report gives none", async () => {
  const repo = await mkdtemp(`${tmpdir()}/premortem-read-`);
  const runId = "33333333-3333-4333-8333-333333333333";
  const open = [finding()];
  await writePremortemReport(repo, runId, { phase: 2, open, newlyConfirmed: open, closed: [], refuted: [], unverified: [], downgraded: [], couldNotRun: null });
  assert.deepEqual(await readOpenFindings(repo, runId, 2), open);
  assert.deepEqual(await readOpenFindings(repo, runId, 3), []);
});
