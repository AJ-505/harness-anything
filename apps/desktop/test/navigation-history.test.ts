import { describe, expect, it } from "vitest";
import {
  MAX_NAVIGATION_ENTRIES,
  canStepBack,
  canStepForward,
  createNavigationHistory,
  replaceCurrent,
  stepBack,
  stepForward,
  visitEntry,
} from "../src/renderer/lib/navigationHistory";

describe("navigation history", () => {
  it("starts with no back or forward entries", () => {
    const history = createNavigationHistory("run-a");
    expect(history.current).toBe("run-a");
    expect(canStepBack(history)).toBe(false);
    expect(canStepForward(history)).toBe(false);
    expect(stepBack(history)).toBe(history);
    expect(stepForward(history)).toBe(history);
  });

  it("walks back and forward through visited entries, including the draft view", () => {
    let history = createNavigationHistory("run-a");
    history = visitEntry(history, "run-b");
    history = visitEntry(history, null);
    expect(history.current).toBeNull();

    history = stepBack(history);
    expect(history.current).toBe("run-b");
    history = stepBack(history);
    expect(history.current).toBe("run-a");
    expect(canStepBack(history)).toBe(false);

    history = stepForward(history);
    expect(history.current).toBe("run-b");
    history = stepForward(history);
    expect(history.current).toBeNull();
    expect(canStepForward(history)).toBe(false);
  });

  it("drops the forward stack when a new entry is visited", () => {
    let history = createNavigationHistory("run-a");
    history = visitEntry(history, "run-b");
    history = stepBack(history);
    history = visitEntry(history, "run-c");
    expect(canStepForward(history)).toBe(false);
    expect(stepBack(history).current).toBe("run-a");
  });

  it("does not record a repeated visit to the current entry", () => {
    const history = createNavigationHistory("run-a");
    expect(visitEntry(history, "run-a")).toBe(history);
  });

  it("replaces the current entry without changing the stacks", () => {
    let history = createNavigationHistory("demo-a");
    history = visitEntry(history, "demo-b");
    const replaced = replaceCurrent(history, "engine-b");
    expect(replaced.current).toBe("engine-b");
    expect(stepBack(replaced).current).toBe("demo-a");
  });

  it("keeps at most MAX_NAVIGATION_ENTRIES entries behind the current one", () => {
    let history = createNavigationHistory("run-0");
    for (let index = 1; index <= MAX_NAVIGATION_ENTRIES + 25; index += 1) {
      history = visitEntry(history, `run-${index}`);
    }
    expect(history.back).toHaveLength(MAX_NAVIGATION_ENTRIES);
    expect(history.back[0]).toBe("run-25");
    expect(history.current).toBe(`run-${MAX_NAVIGATION_ENTRIES + 25}`);
  });
});
