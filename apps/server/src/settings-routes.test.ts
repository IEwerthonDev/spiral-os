import { makeSettingsUseCases, makeUseCases, ModelRegistry } from "@spiral/domain";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import { createModelRegistry, envProviderConfigs, reloadModels } from "./infrastructure/models/registry.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";

const KEY = "sk-ant-api03-supersecretvalue-abcd";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(handler: (url: string, init: RequestInit | undefined) => Response) {
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => handler(String(url), init));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function setup(env: Record<string, string | undefined> = {}) {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  const settingsUseCases = makeSettingsUseCases({ settings: repos.settings, envProviders: () => envProviderConfigs(env) });
  const models = new ModelRegistry();
  await reloadModels(models, settingsUseCases);
  const app = createApp({ ...repos, models, settingsUseCases, useCases: makeUseCases({ ...repos, models, newId: () => crypto.randomUUID() }) });
  const send = (method: string, path: string, body?: unknown) =>
    app.request(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }) });
  return { app, models, repos, send };
}

describe("HTTP de configuração de provedores", () => {
  it("lista os 4 provedores; só o Ollama vem ligado por padrão", async () => {
    const { send } = await setup();
    const list = (await (await send("GET", "/api/settings/providers")).json()) as Array<{ providerId: string; enabled: boolean }>;
    expect(list.map((p) => [p.providerId, p.enabled])).toEqual([
      ["anthropic", false],
      ["openai", false],
      ["openai-compatible", false],
      ["ollama", true],
    ]);
  });

  it("salva a chave e nunca a devolve inteira (nem no GET, nem no banco para o cliente)", async () => {
    const { send, repos } = await setup();
    const put = await send("PUT", "/api/settings/providers/anthropic", { enabled: true, apiKey: KEY });
    expect(put.status).toBe(200);
    const view = await put.json();
    expect(view).toMatchObject({ providerId: "anthropic", enabled: true, hasKey: true, keyMask: "sk-…abcd", source: "saved", ready: true });

    const text = await (await send("GET", "/api/settings/providers")).text();
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("supersecret");
    // Persistido de verdade no repositório (SQLite).
    expect((await repos.settings.getProvider("anthropic"))?.apiKey).toBe(KEY);
  });

  it("o registry é recriado sem reiniciar: o provedor aparece em /api/models e some ao desligar", async () => {
    stubFetch(() => json({ data: [{ id: "claude-x" }] }));
    const { send, models } = await setup();
    expect(models.providers().map((p) => p.id)).toEqual(["ollama"]);

    await send("PUT", "/api/settings/providers/anthropic", { enabled: true, apiKey: KEY });
    expect(models.providers().map((p) => p.id)).toEqual(["anthropic", "ollama"]);
    const listed = (await (await send("GET", "/api/models")).json()) as Array<{ provider: string; models: string[] }>;
    expect(listed.find((p) => p.provider === "anthropic")?.models).toEqual(["claude-x"]);

    await send("PUT", "/api/settings/providers/anthropic", { enabled: false });
    expect(models.providers().map((p) => p.id)).toEqual(["ollama"]);
  });

  it("a config salva tem prioridade sobre o ambiente", async () => {
    const env = { ANTHROPIC_API_KEY: "env-key-aaaaaaaaaaaa" };
    const fetchMock = stubFetch(() => json({ data: [] }));
    const { send, models } = await setup(env);
    expect(models.providers().map((p) => p.id)).toContain("anthropic");

    await send("PUT", "/api/settings/providers/anthropic", { apiKey: KEY });
    await models.resolve("anthropic/x").provider.listModels();
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe(KEY);

    await send("PUT", "/api/settings/providers/anthropic", { enabled: false });
    expect(models.providers().map((p) => p.id)).not.toContain("anthropic");
  });

  it("valida o corpo: 400 para tipo errado, 422 para URL inválida ou provedor desconhecido", async () => {
    const { send } = await setup();
    expect((await send("PUT", "/api/settings/providers/openai", { enabled: "sim" })).status).toBe(400);
    expect((await send("PUT", "/api/settings/providers/openai-compatible", { baseUrl: "ftp://x" })).status).toBe(422);
    expect((await send("PUT", "/api/settings/providers/groq", { enabled: true })).status).toBe(422);
  });

  it("remove a chave com null", async () => {
    const { send } = await setup();
    await send("PUT", "/api/settings/providers/openai", { enabled: true, apiKey: KEY });
    const view = await (await send("PUT", "/api/settings/providers/openai", { apiKey: null })).json();
    expect(view).toMatchObject({ hasKey: false, ready: false, missing: "apiKey" });
  });
});

describe("POST /api/settings/providers/:id/test", () => {
  it("lista os modelos para validar a conexão, usando a chave digitada ainda não salva", async () => {
    const fetchMock = stubFetch(() => json({ data: [{ id: "claude-a" }, { id: "claude-b" }] }));
    const { send } = await setup();
    const res = await send("POST", "/api/settings/providers/anthropic/test", { apiKey: KEY });
    expect(await res.json()).toEqual({ ok: true, models: ["claude-a", "claude-b"] });
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe(KEY);
  });

  it("sem chave: ok false e mensagem, sem chamar a rede", async () => {
    const fetchMock = stubFetch(() => json({}));
    const { send } = await setup();
    const body = await (await send("POST", "/api/settings/providers/openai/test")).json();
    expect(body).toEqual({ ok: false, error: "Informe a chave de API para testar." });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falha do provedor vira ok false, sem vazar a chave", async () => {
    stubFetch(() => new Response(`Invalid key ${KEY}`, { status: 401 }));
    const { send } = await setup();
    const res = await send("POST", "/api/settings/providers/anthropic/test", { apiKey: KEY });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toContain("HTTP 401");
    expect(body.error).not.toContain(KEY);
  });

  it("provedor fora do ar (Ollama) vira ok false", async () => {
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    const { send } = await setup();
    const body = (await (await send("POST", "/api/settings/providers/ollama/test")).json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/falha de conexão/);
  });
});

describe("HTTP de preferências de notificação", () => {
  it("devolve o padrão, aceita alteração parcial e persiste", async () => {
    const { send } = await setup();
    expect(await (await send("GET", "/api/settings/notifications")).json()).toEqual({ approvalPending: true, agentError: true, handoff: false });
    const put = await send("PUT", "/api/settings/notifications", { handoff: true });
    expect(await put.json()).toEqual({ approvalPending: true, agentError: true, handoff: true });
    expect(await (await send("GET", "/api/settings/notifications")).json()).toMatchObject({ handoff: true });
  });

  it("rejeita chave desconhecida ou valor não booleano", async () => {
    const { send } = await setup();
    expect((await send("PUT", "/api/settings/notifications", { foo: true })).status).toBe(422);
    expect((await send("PUT", "/api/settings/notifications", { handoff: "x" })).status).toBe(422);
    expect((await send("PUT", "/api/settings/notifications", [])).status).toBe(400);
  });
});

describe("createModelRegistry com config salva", () => {
  it("salva ligada com chave registra mesmo sem env; salva desligada remove o do env", () => {
    const saved = [{ providerId: "openai" as const, enabled: true, apiKey: "k" }, { providerId: "anthropic" as const, enabled: false }];
    const registry = createModelRegistry({ ANTHROPIC_API_KEY: "a" }, saved);
    expect(registry.providers().map((p) => p.id)).toEqual(["openai", "ollama"]);
  });
});
