import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();

const read = (path: string): Promise<string> => readFile(join(root, path), "utf8");

test("power docs teach the real osa_plan -> osa_spec -> osa_build flow", async () => {
  const files = ["POWER.md", "skills/harness-anything/SKILL.md", "dev.kiro/INSTRUCTIONS.md", "dev.kiro/steering/harness-anything.md"];
  for (const file of files) {
    const text = await read(file);
    for (const token of ["osa_plan", "osa_spec", "osa_build", "plan_sha256", "spec_sha256"]) {
      assert.ok(text.includes(token), `${file} must mention ${token}`);
    }
    assert.ok(!/fingerprint/i.test(text), `${file} must not describe a plan fingerprint`);
  }
});

test("power docs show the spec's own risky assumptions at the approval gate (osa_status spec_risky_assumptions)", async () => {
  for (const file of ["POWER.md", "skills/harness-anything/SKILL.md", "dev.kiro/INSTRUCTIONS.md", "dev.kiro/steering/harness-anything.md"]) {
    assert.ok((await read(file)).includes("spec_risky_assumptions"), `${file} must tell the agent to show the spec's risky assumptions`);
  }
  assert.ok((await read("src/mcp/tools/osa.ts")).includes("spec_risky_assumptions"), "the MCP status output carries the field the docs name");
});

test("mcp.json starts the dependency-bootstrapping launcher", async () => {
  const config = JSON.parse(await read("mcp.json")) as { mcpServers: Record<string, { type: string; command: string; args: string[] }> };
  const server = config.mcpServers["harness-anything"];
  assert.ok(server);
  assert.equal(server.type, "stdio");
  assert.equal(server.command, "node");
  assert.deepEqual(server.args, ["${PLUGIN_ROOT}/scripts/mcp-launcher.mjs"]);
  await stat(join(root, "scripts/mcp-launcher.mjs"));
});

test("plugin.json matches package.json and the power files exist", async () => {
  const plugin = JSON.parse(await read("plugin.json")) as { name: string; version: string };
  const pkg = JSON.parse(await read("package.json")) as { version: string };
  assert.equal(plugin.name, "harness-anything");
  assert.equal(plugin.version, pkg.version);
  for (const path of ["POWER.md", "dev.kiro/INSTRUCTIONS.md", "dev.kiro/steering/harness-anything.md", "skills/harness-anything/SKILL.md"]) {
    await stat(join(root, path));
  }
});

test("the declared Node minimum matches the type-stripping requirement", async () => {
  const pkg = JSON.parse(await read("package.json")) as { engines: { node: string } };
  assert.equal(pkg.engines.node, ">=22.18.0");
  assert.match(await read("src/verify/preflight.ts"), /node: \{ min: "22\.18\.0"/);
});
