import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const repoFile = (name: string): Promise<string> => readFile(new URL(`../${name}`, import.meta.url), "utf8");

test("closed source: npm refuses to publish the package", async () => {
  const pkg = JSON.parse(await repoFile("package.json")) as Record<string, unknown>;
  assert.equal(pkg["private"], true);
  assert.equal(pkg["license"], "UNLICENSED");
  assert.equal(pkg["publishConfig"], undefined);
});

test("closed source: LICENSE is proprietary and keeps the OSA MIT notice", async () => {
  const license = await repoFile("LICENSE");
  assert.match(license, /^Copyright \(c\) 2026 Abasiono Joseph Mbat\. All rights reserved\./);
  assert.match(license, /Copyright \(c\) 2026 the OSA contributors/);
  assert.match(license, /The above copyright notice and this permission notice shall be included/);
});
