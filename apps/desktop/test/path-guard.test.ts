import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { resolveInside, resolveInsideSync } from "../src/main/runs/path-guard";
import { resolveArtifactPath } from "../src/main/runs/run-store";
import { isSafeRelativePath } from "../src/shared/validation";

describe("resolveInside", () => {
  let base: string;
  let root: string;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "path-guard-"));
    root = join(base, "run");
    await mkdir(join(root, "spec"), { recursive: true });
    await writeFile(join(root, "spec", "PLAN.md"), "# plan\n");
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("resolves a valid nested path inside the root", async () => {
    const result = await resolveInside(root, "spec/PLAN.md");
    expect(result).toBe(join(root, "spec", "PLAN.md"));
  });

  it("rejects a parent-directory escape", async () => {
    await writeFile(join(base, "secret.txt"), "secret");
    await expect(resolveInside(root, "../secret.txt")).rejects.toThrow("Path escapes the run folder");
  });

  it("rejects an absolute path", async () => {
    await writeFile(join(base, "secret.txt"), "secret");
    await expect(resolveInside(root, join(base, "secret.txt"))).rejects.toThrow("Path escapes the run folder");
  });

  it("rejects a symlink that points outside the root", async () => {
    await writeFile(join(base, "outside.txt"), "outside");
    await symlink(join(base, "outside.txt"), join(root, "link.txt"));
    await expect(resolveInside(root, "link.txt")).rejects.toThrow("Path escapes the run folder");
  });

  it("allows a symlink that points inside the root", async () => {
    await symlink(join(root, "spec", "PLAN.md"), join(root, "inside-link.md"));
    await expect(resolveInside(root, "inside-link.md")).resolves.toBe(join(root, "spec", "PLAN.md"));
  });

  it("rejects empty and NUL paths", async () => {
    await expect(resolveInside(root, "")).rejects.toThrow("Invalid path");
    await expect(resolveInside(root, "a\0b")).rejects.toThrow("Invalid path");
  });
});

describe("resolveInsideSync", () => {
  let base: string;
  let root: string;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "path-guard-sync-"));
    root = join(base, "run");
    await mkdir(join(root, "spec"), { recursive: true });
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it("resolves a valid nested path", () => {
    expect(resolveInsideSync(root, "spec/PLAN.md")).toBe(join(root, "spec", "PLAN.md"));
  });

  it("rejects traversal, absolute and NUL paths", () => {
    expect(() => resolveInsideSync(root, "../escape.md")).toThrow("Path escapes the run folder");
    expect(() => resolveInsideSync(root, resolve(base, "escape.md"))).toThrow("Path escapes the run folder");
    expect(() => resolveInsideSync(root, "")).toThrow("Invalid path");
    expect(() => resolveInsideSync(root, "a\0b")).toThrow("Invalid path");
  });

  it("never escapes the root for a Windows drive-style path", () => {
    const windowsPath = "C:\\Windows\\win.ini";
    let target: string | null = null;
    try {
      target = resolveInsideSync(root, windowsPath);
    } catch (error) {
      expect(String(error)).toMatch(/escapes|Invalid/);
    }
    if (target) {
      expect(target === root || target.startsWith(root + sep)).toBe(true);
    }
    expect(isSafeRelativePath(windowsPath)).toBe(false);
    expect(isSafeRelativePath("C:/Windows/win.ini")).toBe(false);
  });
});

describe("resolveArtifactPath", () => {
  let repo: string;

  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "artifact-"));
    await mkdir(join(repo, "runs", "run-1", "spec"), { recursive: true });
    await writeFile(join(repo, "runs", "run-1", "spec", "PHASE_1_SPEC.md"), "spec");
  });

  afterEach(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  it("resolves an artifact in the human runs folder", async () => {
    const result = await resolveArtifactPath(repo, "run-1", "spec/PHASE_1_SPEC.md");
    expect(result).toBe(join(repo, "runs", "run-1", "spec", "PHASE_1_SPEC.md"));
  });

  it("resolves an artifact in the engine state folder", async () => {
    await mkdir(join(repo, ".osa", "runs", "run-1", "handoff"), { recursive: true });
    await writeFile(join(repo, ".osa", "runs", "run-1", "handoff", "turn.json"), "{}");
    const result = await resolveArtifactPath(repo, "run-1", "handoff/turn.json");
    expect(result).toBe(join(repo, ".osa", "runs", "run-1", "handoff", "turn.json"));
  });

  it("rejects a parent-directory escape", async () => {
    await expect(resolveArtifactPath(repo, "run-1", "../other-run/report.md")).rejects.toThrow("Path escapes the run folder");
    await expect(resolveArtifactPath(repo, "run-1", "spec/../../../../etc/passwd")).rejects.toThrow("Path escapes the run folder");
  });

  it("rejects an absolute path", async () => {
    await expect(resolveArtifactPath(repo, "run-1", "/etc/passwd")).rejects.toThrow("Path escapes the run folder");
  });

  it("rejects empty and NUL paths", async () => {
    await expect(resolveArtifactPath(repo, "run-1", "")).rejects.toThrow("Invalid path");
    await expect(resolveArtifactPath(repo, "run-1", "a\0b")).rejects.toThrow("Invalid path");
  });

  it("rejects a symlinked artifact that points outside the run", async () => {
    await symlink("/etc/hostname", join(repo, "runs", "run-1", "spec", "escape.txt"));
    await expect(resolveArtifactPath(repo, "run-1", "spec/escape.txt")).rejects.toThrow("Path escapes the run folder");
  });

  it("rejects a run id that is not a plain run name", async () => {
    await expect(resolveArtifactPath(repo, "..", "report.md")).rejects.toThrow("Invalid run id");
    await expect(resolveArtifactPath(repo, "../run-1", "report.md")).rejects.toThrow("Invalid run id");
    await expect(resolveArtifactPath(repo, "a/b", "report.md")).rejects.toThrow("Invalid run id");
  });
});
