import { describe, expect, it } from "vitest";
import { isTrustedSenderUrl } from "../src/shared/security";
import { validateSettings, validateStartRequest } from "../src/shared/validation";

describe("IPC sender allowlist", () => {
  it("accepts the app protocol host exactly", () => {
    expect(isTrustedSenderUrl("app://bundle/index.html")).toBe(true);
    expect(isTrustedSenderUrl("app://bundle.evil/index.html")).toBe(false);
    expect(isTrustedSenderUrl("app://evil/index.html")).toBe(false);
    expect(isTrustedSenderUrl("file:///tmp/index.html")).toBe(false);
  });

  it("accepts only the local Vite dev origin", () => {
    expect(isTrustedSenderUrl("http://localhost:5173/")).toBe(true);
    expect(isTrustedSenderUrl("http://localhost:5174/")).toBe(false);
    expect(isTrustedSenderUrl("https://localhost:5173/")).toBe(false);
    expect(isTrustedSenderUrl("http://127.0.0.1:5173/")).toBe(false);
  });

  it("rejects malformed urls", () => {
    expect(isTrustedSenderUrl("")).toBe(false);
    expect(isTrustedSenderUrl("not a url")).toBe(false);
  });
});

describe("start request guard", () => {
  const base = {
    repoDir: "/repo",
    prompt: "build it",
    files: [],
    level: "light" as const,
    policy: "workspace" as const,
    budgetUsd: 1,
  };

  it("rejects leading flags and reserved verbs", () => {
    expect(() => validateStartRequest({ ...base, prompt: "--yes" })).toThrow("cannot start with a flag");
    expect(() => validateStartRequest({ ...base, prompt: "cancel the run" })).toThrow("reserved command");
    expect(() => validateStartRequest({ ...base, prompt: "status" })).toThrow("reserved command");
  });

  it("rejects files that look like flags", () => {
    expect(() => validateStartRequest({ ...base, files: ["--repo-dir"] })).toThrow("without leading dashes");
  });

  it("rejects an invalid budget", () => {
    expect(() => validateStartRequest({ ...base, budgetUsd: 0 })).toThrow("budgetUsd");
    expect(() => validateStartRequest({ ...base, budgetUsd: 10_001 })).toThrow("budgetUsd");
  });
});

describe("settings guard", () => {
  it("accepts a valid settings record and forces telemetry off", () => {
    expect(
      validateSettings({
        enginePath: null,
        lastFolder: "/repo",
        theme: "dark",
        notifications: true,
        updateCheck: false,
        telemetry: true,
      }),
    ).toEqual({
      enginePath: null,
      lastFolder: "/repo",
      theme: "dark",
      notifications: true,
      updateCheck: false,
      telemetry: false,
    });
  });

  it("rejects invalid themes and non-string paths", () => {
    expect(() => validateSettings({ theme: "neon" })).toThrow("Invalid theme");
    expect(() => validateSettings({ theme: "dark", enginePath: 42 })).toThrow("enginePath");
  });
});
