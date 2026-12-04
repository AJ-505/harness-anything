export function reportRecoverableError(message: string, cause: unknown): void {
  window.reportError(new Error(message, { cause }));
}
