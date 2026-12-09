import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.ts";
import { InMemorySettingsRepository } from "./in-memory.ts";
import { ModelRegistry, type ModelProvider } from "./model.ts";
import {
  applyNotificationPatch,
  applyProviderPatch,
  DEFAULT_NOTIFICATIONS,
  isActive,
  maskKey,
  resolveProviders,
  toProviderView,
  type ProviderConfig,
} from "./settings.ts";
import { makeSettingsUseCases } from "./settings-use-cases.ts";

const KEY = "sk-ant-api03-supersecretvalue-abcd";

describe("máscara de chave", () => {
  it("mostra prefixo e fim, nunca o meio", () => {
    expect(maskKey(KEY)).toBe("sk-…abcd");
    expect(maskKey(KEY)).not.toContain("secret");
  });
  it("chave curta não revela nada", () => {
    expect(maskKey("abc123")).toBe("••••");
  });
});

describe("visão para o cliente", () => {
  it("nunca contém a chave inteira, só máscara e hasKey", () => {
    const view = toProviderView({ providerId: "anthropic", enabled: true, apiKey: KEY, source: "saved" });
    expect(view).toMatchObject({ hasKey: true, keyMask: "sk-…abcd", ready: true });
    expect(JSON.stringify(view)).not.toContain(KEY);
    expect("apiKey" in view).toBe(false);
  });
  it("sem chave: hasKey falso e informa o que falta", () => {
    expect(toProviderView({ providerId: "openai", enabled: true, source: "default" })).toMatchObject({
      hasKey: false,
      ready: false,
      missing: "apiKey",
    });
    expect(toProviderView({ providerId: "openai-compatible", enabled: true, source: "default" }).missing).toBe("baseUrl");
    expect(toProviderView({ providerId: "ollama", enabled: true, source: "default" }).ready).toBe(true);
  });
});

describe("env + config salva", () => {
  const env: ProviderConfig[] = [
    { providerId: "anthropic", enabled: true, apiKey: "env-key-aaaaaaaa" },
    { providerId: "ollama", enabled: true },
  ];

  it("sempre devolve os 4 provedores, com origem", () => {
    const out = resolveProviders(env, []);
    expect(out.map((p) => [p.providerId, p.source])).toEqual([
      ["anthropic", "env"],
      ["openai", "default"],
      ["openai-compatible", "default"],
      ["ollama", "env"],
    ]);
  });

  it("a config salva tem prioridade e o ambiente preenche o que falta", () => {
    const out = resolveProviders(env, [{ providerId: "anthropic", enabled: true, baseUrl: "https://proxy.local" }]);
    const anthropic = out.find((p) => p.providerId === "anthropic");
    expect(anthropic).toMatchObject({ source: "saved", baseUrl: "https://proxy.local", apiKey: "env-key-aaaaaaaa" });
    const withKey = resolveProviders(env, [{ providerId: "anthropic", enabled: true, apiKey: "saved-key-bbbbbbbb" }]);
    expect(withKey.find((p) => p.providerId === "anthropic")?.apiKey).toBe("saved-key-bbbbbbbb");
  });

  it("salva desligada vence o ambiente", () => {
    const out = resolveProviders(env, [{ providerId: "anthropic", enabled: false }]);
    const anthropic = out.find((p) => p.providerId === "anthropic");
    expect(anthropic && isActive(anthropic)).toBe(false);
  });
});

describe("applyProviderPatch", () => {
  const base: ProviderConfig = { providerId: "openai-compatible", enabled: false };

  it("define URL (sem barra final) e chave, e é imutável", () => {
    const next = applyProviderPatch(base, { enabled: true, baseUrl: "http://localhost:1234/v1/", apiKey: "  k-123  " });
    expect(next).toEqual({ providerId: "openai-compatible", enabled: true, baseUrl: "http://localhost:1234/v1", apiKey: "k-123" });
    expect(base).toEqual({ providerId: "openai-compatible", enabled: false });
  });

  it("null remove, ausente mantém", () => {
    const full: ProviderConfig = { providerId: "openai", enabled: true, baseUrl: "https://x.test", apiKey: "abc" };
    expect(applyProviderPatch(full, { apiKey: null })).toEqual({ providerId: "openai", enabled: true, baseUrl: "https://x.test" });
    expect(applyProviderPatch(full, { baseUrl: "" })).toEqual({ providerId: "openai", enabled: true, apiKey: "abc" });
    expect(applyProviderPatch(full, {})).toEqual(full);
  });

  it("recusa URL inválida e chave vazia", () => {
    expect(() => applyProviderPatch(base, { baseUrl: "ftp://x" })).toThrow(DomainError);
    expect(() => applyProviderPatch(base, { baseUrl: "localhost:1234" })).toThrow(DomainError);
    expect(() => applyProviderPatch(base, { apiKey: "   " })).toThrow(DomainError);
  });
});

describe("notificações", () => {
  it("mescla só chaves booleanas conhecidas", () => {
    expect(applyNotificationPatch(DEFAULT_NOTIFICATIONS, { handoff: true }).handoff).toBe(true);
    expect(() => applyNotificationPatch(DEFAULT_NOTIFICATIONS, { x: true })).toThrow(DomainError);
    expect(() => applyNotificationPatch(DEFAULT_NOTIFICATIONS, { handoff: "sim" })).toThrow(DomainError);
  });
});

describe("casos de uso de configuração", () => {
  const env: ProviderConfig[] = [{ providerId: "anthropic", enabled: true, apiKey: "env-key-aaaaaaaa" }];
  const make = () => makeSettingsUseCases({ settings: new InMemorySettingsRepository(), envProviders: () => env });

  it("lista os 4 provedores sem expor chaves", async () => {
    const list = await make().listProviders();
    expect(list).toHaveLength(4);
    expect(JSON.stringify(list)).not.toContain("env-key-aaaaaaaa");
  });

  it("alterar um provedor do ambiente não o desliga sem querer", async () => {
    const uc = make();
    const view = await uc.updateProvider("anthropic", { baseUrl: "https://proxy.local" });
    expect(view).toMatchObject({ enabled: true, hasKey: true, source: "saved", baseUrl: "https://proxy.local" });
  });

  it("salva chave e devolve só a máscara; provedor desconhecido é 422", async () => {
    const uc = make();
    const view = await uc.updateProvider("openai", { enabled: true, apiKey: "sk-proj-0123456789-wxyz" });
    expect(view).toMatchObject({ enabled: true, hasKey: true, keyMask: "sk-…wxyz", ready: true });
    await expect(uc.updateProvider("groq", { enabled: true })).rejects.toThrow(DomainError);
  });

  it("preferências de notificação persistem", async () => {
    const uc = make();
    expect(await uc.getNotifications()).toEqual(DEFAULT_NOTIFICATIONS);
    expect((await uc.updateNotifications({ approvalPending: false })).approvalPending).toBe(false);
    expect((await uc.getNotifications()).approvalPending).toBe(false);
  });
});

describe("ModelRegistry.replace", () => {
  const fake = (id: string): ModelProvider => ({ id, listModels: async () => [], complete: async () => ({ text: "" }) });
  it("troca os provedores na mesma instância", () => {
    const registry = new ModelRegistry([fake("a")]);
    registry.replace([fake("b")]);
    expect(registry.providers().map((p) => p.id)).toEqual(["b"]);
    expect(() => registry.resolve("a/x")).toThrow();
  });
});
