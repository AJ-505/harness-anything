export function shouldClearGate(previousRunId: string | null, nextRunId: string | null): boolean {
  return previousRunId !== nextRunId;
}
