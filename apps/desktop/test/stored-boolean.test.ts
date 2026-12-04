import { describe, expect, it } from "vitest";
import { parseStoredBoolean } from "../src/renderer/hooks/useLocalStorage";

describe("parseStoredBoolean", () => {
  it("returns the fallback when nothing is stored", () => {
    expect(parseStoredBoolean(null, true)).toBe(true);
    expect(parseStoredBoolean(null, false)).toBe(false);
  });

  it("reads a stored boolean over the fallback", () => {
    expect(parseStoredBoolean("false", true)).toBe(false);
    expect(parseStoredBoolean("true", false)).toBe(true);
  });

  it.each(["", "1", "null", '"yes"', "{", "[true]"])(
    "falls back when the stored value %j is not a boolean",
    (raw) => {
      expect(parseStoredBoolean(raw, true)).toBe(true);
      expect(parseStoredBoolean(raw, false)).toBe(false);
    },
  );
});
