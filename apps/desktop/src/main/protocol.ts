import { protocol } from "electron";
import { readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

export function registerAppProtocol(rendererRoot: string): void {
  protocol.handle("app", async (request) => {
    try {
      const url = new URL(request.url);
      const pathname = decodeURIComponent(url.pathname);
      const rel = pathname.replace(/^\/+/, "") || "index.html";
      const file = resolve(rendererRoot, rel);
      const inside = relative(rendererRoot, file);
      if (inside.startsWith("..") || inside.includes("\0")) {
        return new Response("Forbidden", { status: 403 });
      }
      const data = await readFile(file);
      const headers: Record<string, string> = {
        "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
        "x-content-type-options": "nosniff",
        "cross-origin-opener-policy": "same-origin",
        "referrer-policy": "no-referrer",
      };
      if (file.endsWith(".html")) headers["content-security-policy"] = CSP;
      return new Response(data, { headers });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

export function resolveRendererFile(rendererRoot: string, rel: string): string {
  return join(rendererRoot, rel);
}
