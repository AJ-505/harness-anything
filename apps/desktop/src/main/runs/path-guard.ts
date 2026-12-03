import { realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";

export async function resolveInside(root: string, relativePath: string): Promise<string> {
  if (!relativePath || relativePath.includes("\0")) throw new Error("Invalid path");
  const realRoot = await realpath(root);
  const target = resolve(realRoot, relativePath);
  const lexical = relative(realRoot, target);
  if (lexical.startsWith("..") || isAbsolute(lexical)) throw new Error("Path escapes the run folder");
  const realTarget = await realpath(target);
  const rel = relative(realRoot, realTarget);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Path escapes the run folder");
  return realTarget;
}

export function resolveInsideSync(root: string, relativePath: string): string {
  if (!relativePath || relativePath.includes("\0")) throw new Error("Invalid path");
  const target = resolve(root, relativePath);
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Path escapes the run folder");
  return target;
}

export function isCommitRef(value: string): boolean {
  return /^[0-9a-f]{7,64}$/.test(value);
}
