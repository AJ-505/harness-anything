import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sdk = join(root, "node_modules", "@modelcontextprotocol", "sdk", "package.json");

if (!existsSync(sdk)) {
  const install = spawnSync("npm", ["ci", "--omit=dev", "--no-audit", "--no-fund", "--prefer-offline"], {
    cwd: root,
    stdio: ["ignore", "ignore", "pipe"],
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (install.status !== 0) {
    const detail = install.stderr || install.error?.message || "unknown error";
    process.stderr.write(
      `harness-anything: dependency install failed in ${root}. Run "npm ci" there, then restart Kiro or re-activate the power.\n${detail}\n`,
    );
    process.exit(install.status ?? 1);
  }
}

const child = spawn(process.execPath, [join(root, "src", "cli", "main.ts"), "mcp"], {
  cwd: root,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.on("error", (error) => {
  process.stderr.write(`harness-anything: failed to start the MCP server: ${error.message}\n`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
