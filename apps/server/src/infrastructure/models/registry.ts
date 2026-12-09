import { isActive, ModelRegistry, resolveProviders, type ModelProvider, type ProviderConfig, type SettingsUseCases } from "@spiral/domain";
import { AnthropicProvider } from "./anthropic.ts";
import { OllamaProvider } from "./ollama.ts";
import { OpenAIProvider } from "./openai.ts";

export type ModelEnv = Readonly<Record<string, string | undefined>>;

function value(env: ModelEnv, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

const withDefined = (base: ProviderConfig, extra: { baseUrl?: string | undefined; apiKey?: string | undefined }): ProviderConfig => ({
  ...base,
  ...(extra.baseUrl !== undefined && { baseUrl: extra.baseUrl }),
  ...(extra.apiKey !== undefined && { apiKey: extra.apiKey }),
});

/** Configuração vinda só das variáveis de ambiente. Ollama sempre entra (é local). Nunca loga as chaves. */
export function envProviderConfigs(env: ModelEnv): ProviderConfig[] {
  const anthropicKey = value(env, "ANTHROPIC_API_KEY");
  const openaiKey = value(env, "OPENAI_API_KEY");
  const compatibleUrl = value(env, "OPENAI_COMPATIBLE_BASE_URL");
  return [
    withDefined({ providerId: "anthropic", enabled: anthropicKey !== undefined }, { apiKey: anthropicKey }),
    withDefined({ providerId: "openai", enabled: openaiKey !== undefined }, { apiKey: openaiKey }),
    withDefined(
      { providerId: "openai-compatible", enabled: compatibleUrl !== undefined },
      { baseUrl: compatibleUrl, apiKey: value(env, "OPENAI_COMPATIBLE_API_KEY") },
    ),
    withDefined({ providerId: "ollama", enabled: true }, { baseUrl: value(env, "OLLAMA_BASE_URL") }),
  ];
}

/** Adaptador para uma config pronta (ligada e com chave/URL); `undefined` se não está ativa. */
export function buildProvider(config: ProviderConfig): ModelProvider | undefined {
  if (!isActive(config)) return undefined;
  const { baseUrl, apiKey } = config;
  switch (config.providerId) {
    case "anthropic":
      return apiKey ? new AnthropicProvider({ apiKey, ...(baseUrl ? { baseUrl } : {}) }) : undefined;
    case "openai":
      return new OpenAIProvider({
        id: "openai",
        baseUrl: baseUrl ?? "https://api.openai.com/v1",
        ...(apiKey ? { apiKey } : {}),
        maxTokensField: "max_completion_tokens",
      });
    case "openai-compatible":
      return baseUrl ? new OpenAIProvider({ id: "openai-compatible", baseUrl, ...(apiKey ? { apiKey } : {}) }) : undefined;
    case "ollama":
      return new OllamaProvider(baseUrl ? { baseUrl } : {});
  }
}

/** Registry só com o ambiente e, opcionalmente, config salva (a salva tem prioridade). */
export function createModelRegistry(env: ModelEnv, saved: readonly ProviderConfig[] = []): ModelRegistry {
  return new ModelRegistry(resolveProviders(envProviderConfigs(env), saved).flatMap((c) => buildProvider(c) ?? []));
}

/** Recria os provedores a partir de env + config salva, na mesma instância do registry (sem reiniciar o processo). */
export async function reloadModels(registry: ModelRegistry, settings: SettingsUseCases): Promise<void> {
  registry.replace((await settings.effectiveProviders()).flatMap((c) => buildProvider(c) ?? []));
}
