import type { Assumption, GateView } from "./types";

export function riskyAssumptions(gate: Pick<GateView, "riskyPlan" | "riskySpec">): Assumption[] {
  return [...gate.riskyPlan, ...gate.riskySpec].filter((assumption) => assumption.tag === "risky");
}

export function canApprove(
  gate: Pick<GateView, "riskyPlan" | "riskySpec" | "decided">,
  accepted: readonly number[],
  corrected: readonly number[],
): boolean {
  if (gate.decided) return false;
  const resolved = new Set<number>([...accepted, ...corrected]);
  return riskyAssumptions(gate).every((assumption) => resolved.has(assumption.index));
}

export function decisionsComplete(
  gate: Pick<GateView, "riskyPlan" | "riskySpec">,
  decisions: Readonly<Record<number, { kind: "accepted" } | { kind: "corrected"; text: string }>>,
): boolean {
  return riskyAssumptions(gate).every((assumption) => {
    const decision = decisions[assumption.index];
    return decision !== undefined && (decision.kind === "accepted" || decision.text.trim().length > 0);
  });
}
