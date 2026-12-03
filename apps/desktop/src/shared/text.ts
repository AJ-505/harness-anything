const CSI = /\u001b\[[0-?]*[ -/]*[@-~]/g;
const OSC = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
const DCS = /\u001b[P^_].*?\u001b\\/gs;
const SINGLE_ESC = /\u001b[@-_]/g;
const SUSPICIOUS = /[\u202a-\u202e\u2066-\u2069\u200b-\u200f\ufeff\u061c]/g;

export function stripTerminalSequences(input: string): string {
  return input.replace(OSC, "").replace(DCS, "").replace(CSI, "").replace(SINGLE_ESC, "");
}

export function revealUnsafeCharacters(input: string): string {
  return input.replace(SUSPICIOUS, (char) => `⟦U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0") ?? "????"}⟧`);
}

export function sanitizeText(input: string): string {
  return revealUnsafeCharacters(stripTerminalSequences(input));
}

export function isSafeExternalHref(value: string): boolean {
  return /^https:\/\//i.test(value.trim());
}
