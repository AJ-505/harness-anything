import { describe, expect, it } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const ROOT = process.cwd();
const RENDERER = join(ROOT, "src", "renderer");
const INLINE_SCRIPT = /<script\b(?![^>]*\bsrc\s*=)[^>]*>/gi;

async function rendererFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return rendererFiles(path);
      return [".ts", ".tsx", ".js", ".jsx", ".html", ".mjs"].includes(extname(path)) ? [path] : [];
    }),
  );
  return files.flat();
}

describe("CSP guardrails", () => {
  it("fails on an inline script tag, so the detector itself is trusted", () => {
    expect("<script>boot()</script>".match(INLINE_SCRIPT)).toEqual(["<script>"]);
    expect('<script type="module" src="./main.tsx"></script>'.match(INLINE_SCRIPT)).toBeNull();
  });

  it("keeps every script in index.html external", async () => {
    const html = await readFile(join(RENDERER, "index.html"), "utf8");
    expect(html.match(INLINE_SCRIPT) ?? []).toEqual([]);
  });

  it("loads the theme boot script as a classic external file before the module", async () => {
    const html = await readFile(join(RENDERER, "index.html"), "utf8");
    const boot = html.indexOf('<script src="/theme-boot.js"></script>');
    const module = html.indexOf('<script type="module" src="./main.tsx">');
    expect(boot).toBeGreaterThan(-1);
    expect(boot).toBeLessThan(module);
    await expect(readFile(join(RENDERER, "public", "theme-boot.js"), "utf8")).resolves.toContain(
      "harnessify:theme",
    );
  });

  it("never allows inline or eval scripts in the app protocol CSP", async () => {
    const protocol = await readFile(join(ROOT, "src", "main", "protocol.ts"), "utf8");
    expect(protocol).toContain("\"script-src 'self'\"");
    expect(protocol).not.toMatch(/script-src[^"]*unsafe-(inline|eval|hashes)/);
  });
});

describe("cookie guardrail", () => {
  it("never reads or writes cookies under src/renderer", async () => {
    const offenders: string[] = [];
    for (const file of await rendererFiles(RENDERER)) {
      const text = await readFile(file, "utf8");
      if (/cookieStore|document\.cookie/.test(text)) offenders.push(relative(ROOT, file));
    }
    expect(offenders).toEqual([]);
  });
});
