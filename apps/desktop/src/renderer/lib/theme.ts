import type { Settings } from "../../shared/types";
import { reportRecoverableError } from "./reportRecoverableError";

export type ThemePreference = Settings["theme"];

export const THEME_STORAGE_KEY = "harnessify:theme";
export const DEFAULT_THEME: ThemePreference = "dark";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

export function resolvesToDark(theme: ThemePreference, systemPrefersDark: boolean): boolean {
  return theme === "dark" || (theme === "system" && systemPrefersDark);
}

export function readStoredTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME;
  } catch (error) {
    reportRecoverableError("Could not read the stored theme.", error);
    return DEFAULT_THEME;
  }
}

function persistTheme(theme: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    reportRecoverableError("Could not save the theme preference.", error);
  }
}

export function applyTheme(theme: ThemePreference): () => void {
  persistTheme(theme);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const render = (): void => {
    document.documentElement.classList.toggle("dark", resolvesToDark(theme, media.matches));
  };
  render();
  if (theme !== "system") return () => undefined;
  media.addEventListener("change", render);
  return () => media.removeEventListener("change", render);
}
