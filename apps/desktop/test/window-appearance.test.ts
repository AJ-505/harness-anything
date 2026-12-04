import { describe, expect, it } from "vitest";
import {
  MAIN_WINDOW_SIZE,
  MIN_MAIN_WINDOW_SIZE,
  titleBarOptions,
  windowBackgroundColor,
} from "../src/main/window-appearance";

describe("main window size", () => {
  it("matches the T3 Code default and minimum size", () => {
    expect(MAIN_WINDOW_SIZE).toEqual({ width: 1100, height: 780 });
    expect(MIN_MAIN_WINDOW_SIZE).toEqual({ width: 400, height: 360 });
  });
});

describe("window background", () => {
  it("follows the active color scheme", () => {
    expect(windowBackgroundColor(true)).toBe("#000000");
    expect(windowBackgroundColor(false)).toBe("#ffffff");
  });
});

describe("title bar options", () => {
  it("hides the native title bar and draws overlay controls off macOS", () => {
    expect(titleBarOptions("linux", true)).toEqual({
      titleBarStyle: "hidden",
      titleBarOverlay: { color: "#01000000", height: 40, symbolColor: "#f8fafc" },
    });
    expect(titleBarOptions("win32", false)).toEqual({
      titleBarStyle: "hidden",
      titleBarOverlay: { color: "#01000000", height: 40, symbolColor: "#1f2937" },
    });
  });

  it("keeps hidden-inset traffic lights on macOS", () => {
    expect(titleBarOptions("darwin", true)).toEqual({
      titleBarStyle: "hiddenInset",
      trafficLightPosition: { x: 16, y: 19 },
    });
  });
});
