import {
  applyProviderPatch,
  parseProviderId,
  type ModelRegistry,
  type ProviderTestResult,
  type SettingsUseCases,
} from "@spiral/domain";
import type { Context, Hono } from "hono";
import { asBody, BadRequest, providerPatch } from "./http/body.ts";
import { buildProvider, reloadModels } from "./infrastructure/models/registry.ts";

async function jsonBody(c: Context, optional = false): Promise<unknown> {
  const raw = await c.req.text();
  if (optional && !raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequest("Corpo JSON inválido");
  }
}

/** Tira qualquer rastro da chave de uma mensagem de erro antes de mandá-la ao cliente. */
const redact = (message: string, secret: string | undefined): string => (secret ? message.split(secret).join("•••") : message);

/**
 * Rotas de configuração: provedores de modelo (com teste de conexão) e preferências de notificação.
 * Depois de salvar um provedor, o registry de modelos é recriado na hora, sem reiniciar o servidor.
 */
export function registerSettingsRoutes(app: Hono, deps: { settings: SettingsUseCases; models: ModelRegistry }) {
  const { settings, models } = deps;

  app.get("/api/settings/providers", async (c) => c.json(await settings.listProviders()));

  app.put("/api/settings/providers/:id", async (c) => {
    const view = await settings.updateProvider(c.req.param("id"), providerPatch(await jsonBody(c)));
    await reloadModels(models, settings);
    return c.json(view);
  });

  app.post("/api/settings/providers/:id/test", async (c) => {
    const providerId = parseProviderId(c.req.param("id"));
    const draft = providerPatch(await jsonBody(c, true));
    const current = (await settings.effectiveProviders()).find((p) => p.providerId === providerId);
    if (!current) throw new Error("Provedor não encontrado");
    // Testa o que está no formulário (chave/URL digitadas, ainda não salvas) sobre a config efetiva.
    const config = applyProviderPatch({ ...current, enabled: true }, { baseUrl: draft.baseUrl, apiKey: draft.apiKey });
    const provider = buildProvider(config);
    if (!provider) {
      const error = config.providerId === "openai-compatible" ? "Informe a URL base para testar." : "Informe a chave de API para testar.";
      return c.json<ProviderTestResult>({ ok: false, error });
    }
    try {
      return c.json<ProviderTestResult>({ ok: true, models: await provider.listModels() });
    } catch (err) {
      return c.json<ProviderTestResult>({ ok: false, error: redact(err instanceof Error ? err.message : "Falha ao conectar", config.apiKey) });
    }
  });

  app.get("/api/settings/notifications", async (c) => c.json(await settings.getNotifications()));

  app.put("/api/settings/notifications", async (c) =>
    c.json(await settings.updateNotifications(asBody(await jsonBody(c)))),
  );
}
