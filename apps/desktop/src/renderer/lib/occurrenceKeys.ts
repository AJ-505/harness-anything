export function withOccurrenceKeys<T>(
  items: readonly T[],
  identify: (item: T) => string,
): { key: string; item: T }[] {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const identity = identify(item);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { key: `${identity}#${occurrence}`, item };
  });
}
