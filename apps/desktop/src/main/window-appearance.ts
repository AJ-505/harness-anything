import type { BrowserWindowConstructorOptions, TitleBarOverlay } from "electron";

export const MAIN_WINDOW_SIZE = { width: 1100, height: 780 } as const;
export const MIN_MAIN_WINDOW_SIZE = { width: 400, height: 360 } as const;

const TITLEBAR_HEIGHT = 40;
const TITLEBAR_COLOR = "#01000000";
const TITLEBAR_LIGHT_SYMBOL_COLOR = "#1f2937";
const TITLEBAR_DARK_SYMBOL_COLOR = "#f8fafc";
const MACOS_TRAFFIC_LIGHT_POSITION = { x: 16, y: 19 } as const;

export type TitleBarOptions = Pick<
  BrowserWindowConstructorOptions,
  "titleBarStyle" | "titleBarOverlay" | "trafficLightPosition"
>;

export function windowBackgroundColor(shouldUseDarkColors: boolean): string {
  return shouldUseDarkColors ? "#000000" : "#ffffff";
}

export function titleBarOverlay(shouldUseDarkColors: boolean): TitleBarOverlay {
  return {
    color: TITLEBAR_COLOR,
    height: TITLEBAR_HEIGHT,
    symbolColor: shouldUseDarkColors ? TITLEBAR_DARK_SYMBOL_COLOR : TITLEBAR_LIGHT_SYMBOL_COLOR,
  };
}

export function titleBarOptions(platform: NodeJS.Platform, shouldUseDarkColors: boolean): TitleBarOptions {
  if (platform === "darwin") {
    return { titleBarStyle: "hiddenInset", trafficLightPosition: { ...MACOS_TRAFFIC_LIGHT_POSITION } };
  }
  return { titleBarStyle: "hidden", titleBarOverlay: titleBarOverlay(shouldUseDarkColors) };
}
