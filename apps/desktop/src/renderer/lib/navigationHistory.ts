export const MAX_NAVIGATION_ENTRIES = 100;

export type NavigationEntry = string | null;

export interface NavigationHistory {
  readonly back: readonly NavigationEntry[];
  readonly current: NavigationEntry;
  readonly forward: readonly NavigationEntry[];
}

export function createNavigationHistory(initial: NavigationEntry): NavigationHistory {
  return { back: [], current: initial, forward: [] };
}

export function visitEntry(history: NavigationHistory, entry: NavigationEntry): NavigationHistory {
  if (entry === history.current) return history;
  const back = [...history.back, history.current].slice(-MAX_NAVIGATION_ENTRIES);
  return { back, current: entry, forward: [] };
}

export function replaceCurrent(history: NavigationHistory, entry: NavigationEntry): NavigationHistory {
  return { ...history, current: entry };
}

export function canStepBack(history: NavigationHistory): boolean {
  return history.back.length > 0;
}

export function canStepForward(history: NavigationHistory): boolean {
  return history.forward.length > 0;
}

export function stepBack(history: NavigationHistory): NavigationHistory {
  const previous = history.back.at(-1);
  if (previous === undefined) return history;
  return {
    back: history.back.slice(0, -1),
    current: previous,
    forward: [history.current, ...history.forward].slice(0, MAX_NAVIGATION_ENTRIES),
  };
}

export function stepForward(history: NavigationHistory): NavigationHistory {
  const [next, ...rest] = history.forward;
  if (next === undefined) return history;
  return {
    back: [...history.back, history.current].slice(-MAX_NAVIGATION_ENTRIES),
    current: next,
    forward: rest,
  };
}
