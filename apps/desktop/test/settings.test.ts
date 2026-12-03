import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SettingsStore } from "../src/main/settings";
import { KIRO_TERMS_VERSION } from "../src/shared/types";

describe("SettingsStore", () => {
  let dir: string;
  let store: SettingsStore;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "settings-"));
    store = new SettingsStore(dir);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns safe defaults and ignores telemetry", async () => {
    const settings = await store.load();
    expect(settings.theme).toBe("dark");
    expect(settings.telemetry).toBe(false);
    expect(settings.notifications).toBe(false);
  });

  it("writes atomically and reloads the saved values", async () => {
    await store.save({
      enginePath: "/opt/harnessify",
      lastFolder: "/repo",
      theme: "light",
      notifications: true,
      updateCheck: true,
      telemetry: false,
    });
    const raw = await readFile(join(dir, "settings.json"), "utf8");
    expect(raw).toContain("/opt/harnessify");
    const reloaded = await new SettingsStore(dir).load();
    expect(reloaded.theme).toBe("light");
    expect(reloaded.notifications).toBe(true);
  });

  it("records Kiro consent with the terms version", async () => {
    await store.grantKiroConsent();
    const consent = await new SettingsStore(dir).getConsent();
    expect(consent.kiroConsentAt).toBeTruthy();
    expect(consent.kiroTermsVersion).toBe(KIRO_TERMS_VERSION);
  });

  it("does not invent consent when no file exists", async () => {
    expect(await store.getConsent()).toEqual({});
  });
});
