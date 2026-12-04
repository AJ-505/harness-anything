import { app, BrowserWindow, nativeTheme, protocol } from "electron";
import { join } from "node:path";
import { SettingsStore } from "./settings";
import { registerIpc } from "./ipc";
import { registerAppProtocol } from "./protocol";
import {
  MAIN_WINDOW_SIZE,
  MIN_MAIN_WINDOW_SIZE,
  titleBarOptions,
  titleBarOverlay,
  windowBackgroundColor,
} from "./window-appearance";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

let mainWindow: BrowserWindow | null = null;

function syncWindowAppearance(window: BrowserWindow): void {
  if (window.isDestroyed()) return;
  window.setBackgroundColor(windowBackgroundColor(nativeTheme.shouldUseDarkColors));
  if (process.platform !== "darwin") {
    window.setTitleBarOverlay(titleBarOverlay(nativeTheme.shouldUseDarkColors));
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: MAIN_WINDOW_SIZE.width,
    height: MAIN_WINDOW_SIZE.height,
    minWidth: MIN_MAIN_WINDOW_SIZE.width,
    minHeight: MIN_MAIN_WINDOW_SIZE.height,
    backgroundColor: windowBackgroundColor(nativeTheme.shouldUseDarkColors),
    show: false,
    autoHideMenuBar: true,
    ...titleBarOptions(process.platform, nativeTheme.shouldUseDarkColors),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL("app://bundle/index.html");
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  app.setAppUserModelId("com.harnessify.desktop");
  const rendererRoot = join(__dirname, "../../dist-renderer");
  registerAppProtocol(rendererRoot);
  const settings = new SettingsStore(app.getPath("userData"));
  nativeTheme.themeSource = (await settings.load()).theme;
  nativeTheme.on("updated", () => {
    if (mainWindow) syncWindowAppearance(mainWindow);
  });
  registerIpc(settings);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  return undefined;
});

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event) => event.preventDefault());
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
