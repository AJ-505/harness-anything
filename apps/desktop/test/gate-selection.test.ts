import { describe, expect, it } from "vitest";
import { shouldClearGate } from "../src/renderer/lib/gateSelection";

describe("shouldClearGate", () => {
  it("clears the gate when the selected run changes", () => {
    expect(shouldClearGate("run-a", "run-b")).toBe(true);
    expect(shouldClearGate("run-a", null)).toBe(true);
    expect(shouldClearGate(null, "run-a")).toBe(true);
  });

  it("keeps the gate when the same run is selected again, for example after the run list reloads", () => {
    expect(shouldClearGate("run-a", "run-a")).toBe(false);
    expect(shouldClearGate(null, null)).toBe(false);
  });
});
