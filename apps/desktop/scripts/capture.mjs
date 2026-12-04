import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

const THEMES = ["light", "dark"];
const THEME_STORAGE_KEY = "harnessify:theme";
const SETTLE_MS = 300;
const RELOAD_SETTLE_MS = 2500;

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "9222" },
    theme: { type: "string" },
    eval: { type: "string" },
    out: { type: "string" },
    width: { type: "string", default: "1440" },
    height: { type: "string", default: "900" },
    scale: { type: "string", default: "1" },
    reload: { type: "boolean", default: false },
  },
});

if (values.out === undefined) throw new Error("Missing --out <file.png>");
if (values.theme !== undefined && !THEMES.includes(values.theme)) {
  throw new Error(`--theme must be one of ${THEMES.join(", ")}, got ${values.theme}`);
}

const viewport = {
  width: Number(values.width),
  height: Number(values.height),
  deviceScaleFactor: Number(values.scale),
  mobile: false,
};
if (![viewport.width, viewport.height, viewport.deviceScaleFactor].every((n) => Number.isFinite(n) && n > 0)) {
  throw new Error("--width, --height and --scale must be positive numbers");
}

const targets = await (await fetch(`http://127.0.0.1:${values.port}/json`)).json();
const page = targets.find((target) => target.type === "page");
if (!page) throw new Error(`No page target on port ${values.port}. Start Electron with --remote-debugging-port=${values.port}.`);

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolveOpen, rejectOpen) => {
  socket.addEventListener("open", resolveOpen, { once: true });
  socket.addEventListener("error", () => rejectOpen(new Error("CDP socket failed to open")), { once: true });
});

const pending = new Map();
const eventWaiters = new Map();
let nextId = 0;

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method) {
    const waiter = eventWaiters.get(message.method);
    if (waiter) {
      eventWaiters.delete(message.method);
      waiter();
    }
    return;
  }
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(`${request.method}: ${message.error.message}`));
  else request.resolve(message.result);
});

const send = (method, params = {}) =>
  new Promise((resolveSend, rejectSend) => {
    const id = ++nextId;
    pending.set(id, { method, resolve: resolveSend, reject: rejectSend });
    socket.send(JSON.stringify({ id, method, params }));
  });

const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    const reason = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text;
    throw new Error(`Evaluation failed: ${reason}`);
  }
  return result.result.value;
};

const themeExpression = (theme) => `(() => {
  localStorage.setItem(${JSON.stringify(THEME_STORAGE_KEY)}, ${JSON.stringify(theme)});
  document.documentElement.classList.toggle("dark", ${theme === "dark"});
  return ${JSON.stringify(theme)};
})()`;

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

const reloadPage = async () => {
  const loaded = new Promise((resolveLoad) => eventWaiters.set("Page.loadEventFired", resolveLoad));
  await send("Page.reload");
  await loaded;
  await sleep(RELOAD_SETTLE_MS);
};

try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", viewport);
  if (values.reload) await reloadPage();
  if (values.theme !== undefined) await evaluate(themeExpression(values.theme));
  const value = values.eval === undefined ? undefined : await evaluate(values.eval);
  await sleep(SETTLE_MS);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  const out = resolve(values.out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(data, "base64"));
  if (value !== undefined) console.log(JSON.stringify(value));
  console.log(out);
} finally {
  await send("Emulation.clearDeviceMetricsOverride").catch(() => undefined);
  socket.close();
}
