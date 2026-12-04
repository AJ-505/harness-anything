import type { ProviderId, ProviderView, StartRunRequest } from "../../shared/types";

export type SendShortcut = "enter" | "mod-enter-multiline" | "mod-enter";
export type RunLevel = StartRunRequest["level"];
export type RunPolicy = StartRunRequest["policy"];

export const DEFAULT_SEND_SHORTCUT: SendShortcut = "enter";
export const DEFAULT_COMPOSER_PLACEHOLDER = "Ask anything...";

export interface SubmitKeyInput {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  repeat: boolean;
  isComposing: boolean;
  keyCode: number;
}

export interface ProviderStatus {
  selectable: boolean;
  needsConsent: boolean;
  reason: string | null;
}

export interface ComposerBlockerInput {
  busy: boolean;
  repoDir: string | null;
  disabledReason: string | null;
  provider: ProviderView | null;
}

export function requiresModifier(sendShortcut: SendShortcut, prompt: string): boolean {
  return (
    sendShortcut === "mod-enter" ||
    (sendShortcut === "mod-enter-multiline" && /[\r\n]/.test(prompt))
  );
}

export function isSubmitKey(
  input: SubmitKeyInput,
  sendShortcut: SendShortcut,
  prompt: string,
): boolean {
  if (input.isComposing || input.keyCode === 229 || input.repeat) return false;
  if (input.key !== "Enter" || input.shiftKey || input.altKey) return false;
  return !requiresModifier(sendShortcut, prompt) || input.metaKey || input.ctrlKey;
}

function blocked(reason: string): ProviderStatus {
  return { selectable: false, needsConsent: false, reason };
}

export function providerStatus(provider: ProviderView): ProviderStatus {
  if (provider.terms.status === "prohibited") {
    return blocked(`${provider.label}: its terms do not allow use here`);
  }
  if (!provider.installed) {
    return blocked(provider.installHint || `${provider.label} is not installed`);
  }
  if (provider.consentRequired && !provider.consentGranted) {
    return { selectable: false, needsConsent: true, reason: `${provider.label} needs your consent first` };
  }
  if (provider.auth === "signed-out") {
    return blocked(`Sign in to ${provider.label} to use it`);
  }
  return { selectable: true, needsConsent: false, reason: null };
}

export function chooseProvider(
  providers: ReadonlyArray<ProviderView>,
  requestedId: ProviderId | null,
): ProviderView | null {
  const requested = providers.find((provider) => provider.id === requestedId);
  if (requested) return requested;
  return providers.find((provider) => providerStatus(provider).selectable) ?? providers[0] ?? null;
}

export function composerBlocker(input: ComposerBlockerInput): string | null {
  if (input.busy) return "A run is already in progress";
  if (input.disabledReason) return input.disabledReason;
  if (input.repoDir === null) return "Choose a folder to start a run";
  if (input.provider === null) return "No provider available";
  return providerStatus(input.provider).reason;
}

export function composerPlaceholder(blocker: string | null, placeholder?: string): string {
  return blocker ?? placeholder ?? DEFAULT_COMPOSER_PLACEHOLDER;
}

export function canSubmit(prompt: string, blocker: string | null): boolean {
  return blocker === null && prompt.trim().length > 0;
}

export function folderLabel(repoDir: string | null): string {
  if (repoDir === null) return "No folder chosen";
  const name = repoDir.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
  return name ? name : repoDir;
}

export function providerInitials(label: string): string {
  const words = label.split(/[\s-]+/).filter((word) => word.length > 0);
  const initials =
    words.length > 1
      ? words
          .slice(0, 2)
          .map((word) => word.charAt(0))
          .join("")
      : label.trim().slice(0, 2);
  return initials.toUpperCase();
}
