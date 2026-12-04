import { useState } from "react";

export function setLocalStorageItem(key: string, value: number): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function parseStoredBoolean(raw: string | null, fallback: boolean): boolean {
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "boolean" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function useStoredBoolean(key: string, fallback: boolean) {
  const [value, setValue] = useState(() =>
    parseStoredBoolean(window.localStorage.getItem(key), fallback),
  );
  const store = (next: boolean) => {
    window.localStorage.setItem(key, JSON.stringify(next));
    setValue(next);
  };
  return [value, store] as const;
}
