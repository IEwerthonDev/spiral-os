import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { beforeAll, describe, expect, it } from "vitest";
import { registerStatic } from "./static.ts";

let app: Hono;

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), "spiral-web-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<html>spa</html>");
  writeFileSync(join(dir, "assets", "app.js"), "console.log(1)");
  app = new Hono();
  app.get("/api/health", (c) => c.json({ ok: true }));
  registerStatic(app, dir);
});

describe("estático com fallback SPA", () => {
  it("serve arquivos com content-type e cache de assets", async () => {
    const res = await app.request("/assets/app.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("rotas do cliente caem no index.html", async () => {
    for (const path of ["/", "/agentes", "/mesa/123"]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("<html>spa</html>");
    }
  });

  it("não engole a API nem arquivos inexistentes", async () => {
    expect((await app.request("/api/health")).status).toBe(200);
    expect((await app.request("/api/nada")).status).toBe(404);
    expect((await app.request("/assets/nada.js")).status).toBe(404);
  });

  it("não sai do diretório (path traversal)", async () => {
    const res = await app.request("/%2e%2e/%2e%2e/etc/passwd");
    expect(await res.text()).not.toContain("root:"); // cai no SPA, nunca em arquivos fora do diretório
  });
});