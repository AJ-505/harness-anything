import { describe, expect, it } from "vitest";
import { isSafeExternalHref, sanitizeText, stripTerminalSequences } from "../src/shared/text";

describe("text safety", () => {
  it("strips OSC 8 hyperlinks", () => {
    expect(stripTerminalSequences("a\u001b]8;;https://evil.test\u0007click\u001b]8;;\u0007b")).toBe("aclickb");
  });

  it("strips OSC 52 clipboard writes", () => {
    expect(stripTerminalSequences("x\u001b]52;c;cGF3bmVk\u0007y")).toBe("xy");
  });

  it("strips CSI colour and cursor sequences", () => {
    expect(stripTerminalSequences("\u001b[31mred\u001b[0m\u001b[2Jdone")).toBe("reddone");
  });

  it("reveals bidi overrides and zero width characters", () => {
    expect(sanitizeText("safe\u202eexe.txt")).toBe("safe⟦U+202E⟧exe.txt");
    expect(sanitizeText("a\u200bb")).toBe("a⟦U+200B⟧b");
  });

  it("keeps ordinary text unchanged", () => {
    expect(sanitizeText("plain text")).toBe("plain text");
  });

  it("allows only https links", () => {
    expect(isSafeExternalHref("https://example.com")).toBe(true);
    expect(isSafeExternalHref("http://example.com")).toBe(false);
    expect(isSafeExternalHref("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalHref("file:///etc/passwd")).toBe(false);
  });
});
