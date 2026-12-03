export function isTrustedSenderUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol === "app:") return url.host === "bundle";
    return url.protocol === "http:" && url.hostname === "localhost" && url.port === "5173";
  } catch {
    return false;
  }
}
