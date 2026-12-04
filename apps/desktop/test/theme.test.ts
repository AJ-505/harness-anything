import { describe, expect, it } from "vitest";
import { isThemePreference, resolvesToDark } from "../src/renderer/lib/theme";

describe("theme preference", () => {
  it("accepts only the three stored preferences", () => {
    expect(["dark", "light", "system"].every(isThemePreference)).toBe(true);
    expect(isThemePreference("auto")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it("follows the system only when the preference is system", () => {
    expect(resolvesToDark("dark", false)).toBe(true);
    expect(resolvesToDark("light", true)).toBe(false);
    expect(resolvesToDark("system", true)).toBe(true);
    expect(resolvesToDark("system", false)).toBe(false);
  });
});
