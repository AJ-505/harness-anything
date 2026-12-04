import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPOSER_PLACEHOLDER,
  canSubmit,
  chooseProvider,
  composerBlocker,
  composerPlaceholder,
  folderLabel,
  isSubmitKey,
  providerInitials,
  providerStatus,
  requiresModifier,
  type SendShortcut,
  type SubmitKeyInput,
} from "../src/renderer/lib/composerLogic";
import type { ProviderView } from "../src/shared/types";

const SHORTCUTS: SendShortcut[] = ["enter", "mod-enter-multiline", "mod-enter"];

const plainEnter: SubmitKeyInput = {
  key: "Enter",
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
  repeat: false,
  isComposing: false,
  keyCode: 13,
};

const withKey = (overrides: Partial<SubmitKeyInput>): SubmitKeyInput => ({ ...plainEnter, ...overrides });

const provider = (overrides: Partial<ProviderView> = {}): ProviderView => ({
  id: "claude-code",
  label: "Claude Code",
  transport: "claude-sdk",
  blessing: "vendor-sdk",
  installed: true,
  version: "1.0.0",
  auth: "signed-in",
  terms: { status: "allowed", url: "https://example.test", checkedAt: "2026-12-03", note: "" },
  capabilities: {
    streaming: true,
    resume: true,
    plan: true,
    permissions: true,
    mcp: false,
    images: false,
    webSearch: false,
  },
  consentRequired: false,
  consentGranted: false,
  installHint: "",
  ...overrides,
});

describe("isSubmitKey", () => {
  it("sends on a plain Enter under the default shortcut", () => {
    expect(isSubmitKey(plainEnter, "enter", "")).toBe(true);
  });

  it("keeps Shift+Enter for a newline", () => {
    expect(isSubmitKey(withKey({ shiftKey: true }), "enter", "")).toBe(false);
  });

  it("ignores Alt+Enter", () => {
    expect(isSubmitKey(withKey({ altKey: true }), "enter", "")).toBe(false);
  });

  it("sends on Cmd or Ctrl+Enter under the default shortcut", () => {
    expect(isSubmitKey(withKey({ metaKey: true }), "enter", "")).toBe(true);
    expect(isSubmitKey(withKey({ ctrlKey: true }), "enter", "")).toBe(true);
  });

  it("does not send while an IME is composing", () => {
    expect(isSubmitKey(withKey({ isComposing: true }), "enter", "")).toBe(false);
    expect(isSubmitKey(withKey({ keyCode: 229 }), "enter", "")).toBe(false);
  });

  it("does not send on an auto-repeated Enter", () => {
    expect(isSubmitKey(withKey({ repeat: true }), "enter", "")).toBe(false);
  });

  it("requires the modifier for every Enter under mod-enter", () => {
    expect(isSubmitKey(plainEnter, "mod-enter", "one line")).toBe(false);
    expect(isSubmitKey(withKey({ ctrlKey: true }), "mod-enter", "one line")).toBe(true);
  });

  it("requires the modifier only for multiline prompts under mod-enter-multiline", () => {
    expect(isSubmitKey(plainEnter, "mod-enter-multiline", "one line")).toBe(true);
    expect(isSubmitKey(plainEnter, "mod-enter-multiline", "one\ntwo")).toBe(false);
    expect(isSubmitKey(withKey({ metaKey: true }), "mod-enter-multiline", "one\ntwo")).toBe(true);
  });

  it("ignores every key except Enter", () => {
    expect(isSubmitKey(withKey({ key: "a" }), "enter", "")).toBe(false);
  });
});

describe("requiresModifier", () => {
  it("never requires the modifier under enter", () => {
    fc.assert(
      fc.property(fc.string(), (prompt) => !requiresModifier("enter", prompt)),
    );
  });

  it("always requires the modifier under mod-enter", () => {
    fc.assert(fc.property(fc.string(), (prompt) => requiresModifier("mod-enter", prompt)));
  });

  it("requires the modifier under mod-enter-multiline exactly when the prompt has a line break", () => {
    fc.assert(
      fc.property(fc.string(), (prompt) => requiresModifier("mod-enter-multiline", prompt) === /[\r\n]/.test(prompt)),
    );
  });
});

describe("isSubmitKey properties", () => {
  it("never submits with Shift or Alt held", () => {
    fc.assert(
      fc.property(fc.constantFrom(...SHORTCUTS), fc.string(), fc.boolean(), fc.boolean(), (shortcut, prompt, meta, ctrl) => {
        const shifted = withKey({ shiftKey: true, metaKey: meta, ctrlKey: ctrl });
        const alted = withKey({ altKey: true, metaKey: meta, ctrlKey: ctrl });
        return !isSubmitKey(shifted, shortcut, prompt) && !isSubmitKey(alted, shortcut, prompt);
      }),
    );
  });

  it("submits under mod-enter only with a modifier", () => {
    fc.assert(
      fc.property(fc.string(), fc.boolean(), fc.boolean(), (prompt, meta, ctrl) => {
        const modified = meta || ctrl;
        return isSubmitKey(withKey({ metaKey: meta, ctrlKey: ctrl }), "mod-enter", prompt) === modified;
      }),
    );
  });
});

describe("providerStatus", () => {
  it("accepts an installed, signed-in provider", () => {
    expect(providerStatus(provider())).toEqual({ selectable: true, needsConsent: false, reason: null });
  });

  it("blocks a prohibited provider with its label", () => {
    const status = providerStatus(provider({ terms: { status: "prohibited", url: "", checkedAt: "", note: "" } }));
    expect(status.selectable).toBe(false);
    expect(status.reason).toContain("Claude Code");
  });

  it("uses the install hint for a provider that is not installed", () => {
    expect(providerStatus(provider({ installed: false, installHint: "npm i -g tool" })).reason).toBe("npm i -g tool");
  });

  it("falls back to a plain reason when there is no install hint", () => {
    expect(providerStatus(provider({ installed: false })).reason).toBe("Claude Code is not installed");
  });

  it("asks for consent before a provider that needs it is selectable", () => {
    expect(providerStatus(provider({ consentRequired: true, consentGranted: false }))).toEqual({
      selectable: false,
      needsConsent: true,
      reason: "Claude Code needs your consent first",
    });
  });

  it("selects a provider once consent is granted", () => {
    expect(providerStatus(provider({ consentRequired: true, consentGranted: true })).selectable).toBe(true);
  });

  it("blocks a signed-out provider", () => {
    expect(providerStatus(provider({ auth: "signed-out" })).reason).toBe("Sign in to Claude Code to use it");
  });

  it("keeps a provider whose sign-in could not be confirmed selectable", () => {
    expect(providerStatus(provider({ auth: "could-not-confirm" })).selectable).toBe(true);
  });
});

describe("chooseProvider", () => {
  const blocked = provider({ id: "kiro-cli", label: "Kiro", installed: false });
  const ready = provider({ id: "codex-cli", label: "Codex CLI" });

  it("returns null with no providers", () => {
    expect(chooseProvider([], null)).toBeNull();
  });

  it("keeps the requested provider even when it is blocked", () => {
    expect(chooseProvider([blocked, ready], "kiro-cli")).toBe(blocked);
  });

  it("falls back to the first selectable provider", () => {
    expect(chooseProvider([blocked, ready], null)).toBe(ready);
  });

  it("falls back to the first provider when none is selectable", () => {
    expect(chooseProvider([blocked], null)).toBe(blocked);
  });
});

describe("composerBlocker", () => {
  const ready = provider();
  const base = { busy: false, repoDir: "/work/app", disabledReason: null, provider: ready };

  it("is null when a run can start", () => {
    expect(composerBlocker(base)).toBeNull();
  });

  it("blocks while a run is active", () => {
    expect(composerBlocker({ ...base, busy: true })).toBe("A run is already in progress");
  });

  it("shows the caller's disabled reason before anything else", () => {
    expect(composerBlocker({ ...base, repoDir: null, disabledReason: "Engine is offline" })).toBe("Engine is offline");
  });

  it("asks for a folder when none is chosen", () => {
    expect(composerBlocker({ ...base, repoDir: null })).toBe("Choose a folder to start a run");
  });

  it("reports a missing provider", () => {
    expect(composerBlocker({ ...base, provider: null })).toBe("No provider available");
  });

  it("reports why the chosen provider cannot run", () => {
    expect(composerBlocker({ ...base, provider: provider({ auth: "signed-out" }) })).toBe(
      "Sign in to Claude Code to use it",
    );
  });

  it("is never null while busy, whatever else is true", () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: null }), fc.option(fc.string(), { nil: null }), (repoDir, disabledReason) =>
        composerBlocker({ busy: true, repoDir, disabledReason, provider: ready }) !== null,
      ),
    );
  });
});

describe("composerPlaceholder", () => {
  it("shows the blocker over the caller placeholder", () => {
    expect(composerPlaceholder("Engine is offline", "Describe the change")).toBe("Engine is offline");
  });

  it("shows the caller placeholder when nothing blocks", () => {
    expect(composerPlaceholder(null, "Describe the change")).toBe("Describe the change");
  });

  it("falls back to the default placeholder", () => {
    expect(composerPlaceholder(null)).toBe(DEFAULT_COMPOSER_PLACEHOLDER);
  });
});

describe("canSubmit", () => {
  it("needs a prompt with visible text", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[ \t\n\r]*$/), (blank) => !canSubmit(blank, null)),
    );
  });

  it("is true for a prompt with text and no blocker", () => {
    expect(canSubmit("  build the export  ", null)).toBe(true);
  });

  it("is false while any blocker is set", () => {
    fc.assert(fc.property(fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), (prompt, blocker) => !canSubmit(prompt, blocker)));
  });
});

describe("folderLabel", () => {
  it("names the folder when none is chosen", () => {
    expect(folderLabel(null)).toBe("No folder chosen");
  });

  it("returns the last segment of a POSIX path", () => {
    expect(folderLabel("/home/abasiono/code/acme-dashboard")).toBe("acme-dashboard");
  });

  it("returns the last segment of a Windows path with a trailing separator", () => {
    expect(folderLabel("C:\\work\\app\\")).toBe("app");
  });

  it("keeps the root path when there is no segment", () => {
    expect(folderLabel("/")).toBe("/");
  });

  it("returns the final segment of any joined path", () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[A-Za-z0-9_.-]{1,12}$/), { minLength: 1, maxLength: 5 }),
        (segments) => folderLabel(`/${segments.join("/")}`) === segments[segments.length - 1],
      ),
    );
  });
});

describe("providerInitials", () => {
  it("uses the first letter of the first two words", () => {
    expect(providerInitials("Claude Code")).toBe("CC");
  });

  it("splits on hyphens", () => {
    expect(providerInitials("gemini-cli")).toBe("GC");
  });

  it("uses the first two letters of a single word", () => {
    expect(providerInitials("kiro")).toBe("KI");
  });

  it("returns an empty string for an empty label", () => {
    expect(providerInitials("")).toBe("");
  });
});
