import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { resolveInside, resolveInsideSync } from "../src/main/runs/path-guard";
import { safeArtifactPath } from "../src/main/runs/run-store";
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

describe("safeArtifactPath", () => {
  const repo = resolve("/tmp/example-repo");

  it("resolves a valid artifact inside the run folder", () => {
    const result = safeArtifactPath(repo, "run-1", "spec/PHASE_1_SPEC.md");
    expect(result).toBe(join(repo, ".osa", "runs", "run-1", "spec", "PHASE_1_SPEC.md"));
  });

  it("rejects a parent-directory escape", () => {
    expect(() => safeArtifactPath(repo, "run-1", "../other-run/report.md")).toThrow("Path escapes the run folder");
    expect(() => safeArtifactPath(repo, "run-1", "spec/../../../../etc/passwd")).toThrow("Path escapes the run folder");
  });

  it("rejects an absolute path", () => {
    expect(() => safeArtifactPath(repo, "run-1", "/etc/passwd")).toThrow("Path escapes the run folder");
  });

  it("rejects empty and NUL paths", () => {
    expect(() => safeArtifactPath(repo, "run-1", "")).toThrow("Invalid path");
    expect(() => safeArtifactPath(repo, "run-1", "a\0b")).toThrow("Invalid path");
  });

  it("rejects a run id that is not a plain run name", () => {
    expect(() => safeArtifactPath(repo, "..", "report.md")).toThrow("Invalid run id");
    expect(() => safeArtifactPath(repo, "../run-1", "report.md")).toThrow("Invalid run id");
    expect(() => safeArtifactPath(repo, "a/b", "report.md")).toThrow("Invalid run id");
  });
});
