#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DESKTOP = resolve(HERE, "..");
const VITEST = join(DESKTOP, "node_modules", "vitest", "vitest.mjs");
const REPORT = join(DESKTOP, "docs", "MUTATION-REPORT.md");

let SOURCE = DESKTOP;
let SNAPSHOT = null;
let SOURCE_LABEL = "working tree";

const CONFIG = `import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    restoreMocks: true,
    testTimeout: 20_000,
  },
});
`;

const MUTATIONS = [
  {
    module: "src/main/runs/tailer.ts",
    name: "remove the carry assignment",
    find: "    this.carry = data.subarray(start);\n    return lines;",
    replace: "    this.carry = Buffer.alloc(0);\n    return lines;",
    test: "test/tailer.test.ts",
    missingTest: "Push two chunks that split one JSONL line and assert only the second push returns the complete line. `JsonlCarry.push` must keep the partial bytes.",
  },
  {
    module: "src/main/runs/tailer.ts",
    name: "change newline detection to CR",
    find: "      if (data[i] === 0x0a) {",
    replace: "      if (data[i] === 0x0d) {",
    test: "test/tailer.test.ts",
    missingTest: "Feed `alpha\\nbeta\\n` and assert `[\"alpha\", \"beta\"]`. LF, not CR, must be the line separator.",
  },
  {
    module: "src/main/runs/tailer.ts",
    name: "advance offset before decoding",
    find: "    return { events, warnings, offset: size, truncated: false, carry };",
    replace: "    return { events, warnings, offset, truncated: false, carry };",
    test: "test/tailer.test.ts",
    missingTest: "Tail from a non-zero offset and assert `batch.offset` equals the file size, not the pre-read offset.",
  },
  {
    module: "src/main/runs/tailer.ts",
    name: "drop the shrink check",
    find: '  if (size < offset) {\n    return { events: [], warnings: ["Event log shrank; re-reading from the start"], offset: 0, truncated: true, carry: new JsonlCarry() };\n  }',
    replace: "",
    test: "test/tailer.test.ts",
    missingTest: "Tail past EOF after truncating the file and assert a resolved batch with `offset: 0`, `truncated: true`, and a warning matching /shrank/.",
  },
  {
    module: "src/main/runs/path-guard.ts",
    name: "remove the parent-directory check",
    find: '  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Path escapes the run folder");',
    replace: '  if (isAbsolute(rel)) throw new Error("Path escapes the run folder");',
    replaceAll: true,
    test: "test/path-guard.test.ts",
    missingTest: "Resolve `../secret.txt` and an absolute path outside the root, then assert both reject with `Path escapes the run folder`.",
  },
  {
    module: "src/main/runs/path-guard.ts",
    name: "remove the absolute-path check",
    find: '  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Path escapes the run folder");',
    replace: '  if (rel.startsWith("..")) throw new Error("Path escapes the run folder");',
    replaceAll: true,
    test: "test/path-guard.test.ts",
    equivalent: true,
    missingTest: "The POSIX `relative()` result cannot be absolute, so a Linux test cannot reach this branch. Add a win32 test or inject a path module that returns an absolute relative path and assert `resolveInside` rejects it.",
  },
  {
    module: "src/main/runs/path-guard.ts",
    name: "skip realpath on the target",
    find: "  const realTarget = await realpath(target);",
    replace: "  const realTarget = target;",
    test: "test/path-guard.test.ts",
    missingTest: "Create a symlink inside the root that points to a file outside it, then assert `resolveInside` rejects it.",
  },
  {
    module: "src/shared/validation.ts",
    name: "accept a prompt of 40,001 characters",
    find: '  if (v.prompt.length > 40_000) throw new Error("prompt is too long");',
    replace: '  if (v.prompt.length > 40_001) throw new Error("prompt is too long");',
    test: "test/property.test.ts",
    missingTest: "Assert a 40,001 character prompt throws `prompt is too long`, while 40,000 is accepted.",
  },
  {
    module: "src/shared/validation.ts",
    name: "accept 21 files",
    find: '  if (!Array.isArray(v.files) || v.files.length > 20 || !v.files.every((f) => typeof f === "string" && !f.startsWith("-"))) {',
    replace: '  if (!Array.isArray(v.files) || v.files.length > 21 || !v.files.every((f) => typeof f === "string" && !f.startsWith("-"))) {',
    test: "test/property.test.ts",
    missingTest: "Assert a 21-entry file list throws `files must be a list`, while exactly 20 entries are accepted.",
  },
  {
    module: "src/shared/validation.ts",
    name: "allow a leading dash in file paths",
    find: 'typeof f === "string" && !f.startsWith("-")',
    replace: 'typeof f === "string"',
    test: "test/property.test.ts test/ipc-security.test.ts",
    missingTest: "Call `validateStartRequest({ ...validRequest, files: [\"-x.ts\"] })` and assert it throws `files must be a list`, so a path cannot be mistaken for a command flag.",
  },
  {
    module: "src/shared/validation.ts",
    name: "skip the run id regex when parsing events",
    find: '    if (typeof record.run_id !== "string" || !isRunId(record.run_id)) return null;',
    replace: '    if (typeof record.run_id !== "string") return null;',
    test: "test/property.test.ts",
    missingTest: "Parse `{\"event\":\"x\",\"at\":\"t\",\"run_id\":\"bad id!\"}` and assert it returns null because the run id is not a plain run name.",
  },
  {
    module: "src/main/runs/run-store.ts",
    name: "report every terminal status as running",
    find: '  if (status === "completed" || status === "failed" || status === "cancelled") return status;\n  return null;',
    replace: '  return "running";',
    test: "test/status.test.ts",
    missingTest: "Assert reports with `completed`, `failed`, and `cancelled` statuses map to the same status, with `source: engine`.",
  },
  {
    module: "src/main/runs/run-store.ts",
    name: "remove the gate branch",
    find: '  if (input.gate) return { status: "awaiting_approval", stage: "gate", source: "derived by the app" };\n',
    replace: "",
    test: "test/status.test.ts",
    missingTest: "Derive status from a gate plus progress and assert `awaiting_approval` at stage `gate`.",
  },
  {
    module: "src/main/runs/run-store.ts",
    name: "remove the stale check",
    find: '      if (Number.isFinite(age) && age > staleMs) return { status: "stale", stage, source: "derived by the app" };\n',
    replace: "",
    test: "test/status.test.ts",
    missingTest: "Use a last event 600,001 ms old and assert status `stale`; assert 600,000 ms stays `running`.",
  },
  {
    module: "src/main/runs/run-store.ts",
    name: "drop the run id guard in loadRun",
    find: '  if (!isRunId(id)) throw new Error("Invalid run id");\n  const stateDir = join(repoDir, ".osa", "runs", id);',
    replace: '  const stateDir = join(repoDir, ".osa", "runs", id);',
    test: "test/status.test.ts",
    missingTest: "Call `loadRun(repoDir, \"../escape\")` and assert it rejects with `Invalid run id`.",
  },
  {
    module: "src/shared/text.ts",
    name: "skip OSC stripping",
    find: '  return input.replace(OSC, "").replace(DCS, "").replace(CSI, "").replace(SINGLE_ESC, "");',
    replace: '  return input.replace(DCS, "").replace(CSI, "").replace(SINGLE_ESC, "");',
    test: "test/text.test.ts",
    missingTest: "Strip an OSC 8 hyperlink and an OSC 52 clipboard write, then assert the escape sequences are gone.",
  },
  {
    module: "src/shared/text.ts",
    name: "skip bidi and zero-width reveal",
    find: '  return input.replace(SUSPICIOUS, (char) => `⟦U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0") ?? "????"}⟧`);',
    replace: "  return input;",
    test: "test/text.test.ts",
    missingTest: "Sanitize `safe\\u202eexe.txt` and assert the bidi override becomes the visible `⟦U+202E⟧` marker.",
  },
  {
    module: "src/main/engine/command.ts",
    name: "enable the shell",
    find: "        shell: false,",
    replace: "        shell: true,",
    test: "test/command.test.ts",
    missingTest: "Pass shell metacharacters in an argv element and assert they stay literal and no side-effect file appears.",
  },
  {
    module: "src/main/engine/command.ts",
    name: "remove the maxBytes cap",
    find: "  const room = maxBytes - used;",
    replace: "  const room = Number.POSITIVE_INFINITY;",
    test: "test/command.test.ts",
    missingTest: "Run a command whose output exceeds `maxBytes` and assert stdout contains `[output truncated]` and stays within the cap.",
  },
  {
    module: "src/main/engine/command.ts",
    name: "skip the timeout SIGTERM kill",
    find: '        ? setTimeout(() => {\n            timedOut = true;\n            killTree(child, "SIGTERM");\n            killTimer = setTimeout(() => {',
    replace: "        ? setTimeout(() => {\n            timedOut = true;\n            killTimer = setTimeout(() => {",
    test: "test/command.test.ts",
    missingTest: "Start a child that ignores SIGTERM and assert the timeout path still delivers SIGTERM (stderr contains `SIGTERM received, ignoring`) before the SIGKILL escalation.",
  },
];

function timestamp() {
  return new Date().toISOString();
}

async function snapshotFromRef(ref) {
  const dir = await mkdtemp(join(tmpdir(), "harness-mutation-source-"));
  const archive = spawnSync("git", ["-C", DESKTOP, "archive", ref, "src", "test"], { maxBuffer: 128 * 1024 * 1024 });
  if (archive.status !== 0) throw new Error(`git archive ${ref} failed: ${archive.stderr?.toString() ?? ""}`);
  const untar = spawnSync("tar", ["-x", "-C", dir], { input: archive.stdout });
  if (untar.status !== 0) throw new Error(`tar failed: ${untar.stderr?.toString() ?? ""}`);
  await cp(join(DESKTOP, "test", "fixtures"), join(dir, "test", "fixtures"), { recursive: true, force: true });
  const sha = spawnSync("git", ["-C", DESKTOP, "rev-parse", "--short", ref], { encoding: "utf8" }).stdout?.trim();
  SOURCE_LABEL = `git ${ref}${sha ? ` (${sha})` : ""} plus on-disk fixtures`;
  return dir;
}

async function prepare(labelled) {
  const dir = await mkdtemp(join(tmpdir(), `harness-mutation-${labelled}-`));
  await cp(join(SOURCE, "src"), join(dir, "src"), { recursive: true });
  await cp(join(SOURCE, "test"), join(dir, "test"), { recursive: true });
  await symlink(join(DESKTOP, "node_modules"), join(dir, "node_modules"), "dir");
  await writeFile(join(dir, "package.json"), '{ "name": "harness-mutation-run", "private": true }\n');
  await writeFile(join(dir, "vitest.config.ts"), CONFIG);
  return dir;
}

function runVitest(dir, testFile) {
  const result = spawnSync(
    process.execPath,
    [VITEST, "run", "--root", dir, "--config", join(dir, "vitest.config.ts"), "--reporter", "dot", ...testFile.split(/\s+/)],
    {
      cwd: dir,
      encoding: "utf8",
      timeout: 120_000,
      env: { ...process.env, CI: "1", NO_COLOR: "1" },
    },
  );
  return {
    status: result.status,
    signal: result.signal,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

function applyMutation(dir, mutation) {
  const path = join(dir, mutation.module);
  return readFile(path, "utf8").then((original) => {
    const occurrences = original.split(mutation.find).length - 1;
    if (occurrences < 1 || (!mutation.replaceAll && occurrences !== 1)) {
      throw new Error(`Mutation target is not unique in ${mutation.module}: ${mutation.name} (${occurrences} matches)`);
    }
    const next = mutation.replaceAll
      ? original.split(mutation.find).join(mutation.replace)
      : original.replace(mutation.find, mutation.replace);
    return writeFile(path, next).then(() => ({ original, next }));
  });
}

function tableRow(module, name, test, result) {
  return `| ${module} | ${name} | \`npx vitest run ${test}\` | ${result} |`;
}

async function main() {
  const started = Date.now();
  if (!existsSync(VITEST)) throw new Error(`vitest not found at ${VITEST}`);

  if (process.env.MUTATION_REF) {
    SNAPSHOT = await snapshotFromRef(process.env.MUTATION_REF);
  } else {
    SNAPSHOT = await mkdtemp(join(tmpdir(), "harness-mutation-source-"));
    await cp(join(DESKTOP, "src"), join(SNAPSHOT, "src"), { recursive: true });
    await cp(join(DESKTOP, "test"), join(SNAPSHOT, "test"), { recursive: true });
    SOURCE_LABEL = "working tree";
  }
  SOURCE = SNAPSHOT;

  const testFiles = [...new Set(MUTATIONS.map((m) => m.test))];
  const baseline = [];
  for (const testFile of testFiles) {
    const dir = await prepare("baseline");
    try {
      const result = runVitest(dir, testFile);
      baseline.push({ testFile, ok: result.status === 0, output: result.output });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  const failingBaseline = baseline.filter((entry) => !entry.ok);
  if (failingBaseline.length > 0) {
    for (const entry of failingBaseline) {
      console.error(`BASELINE FAILED: ${entry.testFile}`);
      console.error(entry.output.slice(-4000));
    }
    await rm(SNAPSHOT, { recursive: true, force: true });
    SNAPSHOT = null;
    process.exitCode = 2;
    return;
  }

  const results = [];
  for (const mutation of MUTATIONS) {
    const labelled = mutation.module.split("/").pop()?.replace(".ts", "") ?? "module";
    const dir = await prepare(labelled);
    let outcome;
    try {
      await applyMutation(dir, mutation);
      const run = runVitest(dir, mutation.test);
      const killed = run.status !== 0;
      outcome = { killed, status: run.status, signal: run.signal, output: run.output };
    } catch (error) {
      outcome = { killed: false, error: String(error), output: "" };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    results.push({ mutation, ...outcome });
    const equivalent = !outcome.killed && mutation.equivalent === true;
    const label = outcome.killed ? "KILLED" : equivalent ? "EQUIVALENT" : "SURVIVED";
    console.log(`${label}  ${mutation.module}  ${mutation.name}`);
  }

  const killed = results.filter((r) => r.killed);
  const equivalent = results.filter((r) => !r.killed && r.mutation.equivalent === true);
  const survived = results.filter((r) => !r.killed && r.mutation.equivalent !== true);
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);

  const lines = [];
  lines.push("# Mutation report");
  lines.push("");
  lines.push(`Generated: ${timestamp()}`);
  lines.push("");
  lines.push(`Source: ${SOURCE_LABEL}`);
  lines.push("");
  lines.push("Dev-only artifact. `scripts/mutation-test.mjs` copies `src` and `test` to a temporary directory, applies one semantic mutation at a time, and runs the targeted test file with Vitest. The repository and its dependencies are not modified. Set `MUTATION_REF=<git ref>` to pin the source snapshot.");
  lines.push("");
  lines.push(`- Mutations: ${results.length}`);
  lines.push(`- Killed: ${killed.length}`);
  lines.push(`- Survived: ${survived.length}`);
  lines.push(`- Equivalent on POSIX: ${equivalent.length}`);
  lines.push(`- Baseline: ${testFiles.length}/${testFiles.length} targeted test files pass unmutated`);
  lines.push(`- Runtime: ${elapsed}s`);
  lines.push("");
  lines.push("| Module | Mutation | Test command | Result |");
  lines.push("| --- | --- | --- | --- |");
  for (const result of results) {
    const label = result.killed ? "KILLED" : result.mutation.equivalent === true ? "EQUIVALENT" : "SURVIVED";
    lines.push(tableRow(result.mutation.module, result.mutation.name, result.mutation.test, label));
  }
  lines.push("");

  if (survived.length > 0) {
    lines.push("## Survived mutations");
    lines.push("");
    lines.push("Each survivor is a real gap. The assertion below kills it.");
    lines.push("");
    for (const result of survived) {
      lines.push(`### ${result.mutation.module}: ${result.mutation.name}`);
      lines.push("");
      lines.push(`Missing test: ${result.mutation.missingTest}`);
      lines.push("");
      if (result.mutation.module === "src/main/runs/path-guard.ts" && result.mutation.name.includes("absolute")) {
        lines.push("Note: this guard is unreachable on POSIX because `path.relative()` never returns an absolute path. The missing test must run on Windows or inject the path module.");
        lines.push("");
      }
    }
  } else {
    lines.push("Every mutation was killed by the targeted suite.");
    lines.push("");
  }

  await writeFile(REPORT, `${lines.join("\n")}\n`);
  await rm(SNAPSHOT, { recursive: true, force: true });
  SNAPSHOT = null;
  console.log(`\nReport written to ${REPORT}`);
  console.log(`Killed ${killed.length}/${results.length} in ${elapsed}s`);

  if (survived.length > 0) {
    process.exitCode = 1;
  }
}

main().catch(async (error) => {
  console.error(error);
  if (SNAPSHOT) await rm(SNAPSHOT, { recursive: true, force: true }).catch(() => undefined);
  process.exitCode = 2;
});
