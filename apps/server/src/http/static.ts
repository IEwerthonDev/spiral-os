import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import type { Hono } from "hono";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function fileIn(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const full = normalize(join(root, decoded));
  if (full !== root && !full.startsWith(root + sep)) return null; // bloqueia ../
  try {
    return statSync(full).isFile() ? full : null;
  } catch {
    return null;
  }
}

/** Serve o build da web (webDir) como estático, com fallback SPA para index.html. Registrar depois das rotas /api. */
export function registerStatic(app: Hono, webDir: string): void {
  const root = normalize(webDir);
  app.get("*", (c) => {
    const path = new URL(c.req.url).pathname;
    if (path === "/api" || path.startsWith("/api/")) return c.json({ error: "Não encontrado" }, 404);
    const file = fileIn(root, path);
    if (file) {
      const headers: Record<string, string> = { "content-type": MIME[extname(file)] ?? "application/octet-stream" };
      if (path.startsWith("/assets/")) headers["cache-control"] = "public, max-age=31536000, immutable";
      return c.body(readFileSync(file), 200, headers);
    }
    if (extname(path) !== "") return c.text("Não encontrado", 404); // arquivo inexistente: não cai no SPA
    const index = fileIn(root, "/index.html");
    if (!index) return c.text("Build da web não encontrado", 404);
    return c.body(readFileSync(index), 200, { "content-type": MIME[".html"] ?? "text/html", "cache-control": "no-cache" });
  });
}