import { ModelRegistry, type ModelProvider } from "@spiral/domain";
import { AnthropicProvider } from "./anthropic.ts";
import { OllamaProvider } from "./ollama.ts";
import { OpenAIProvider } from "./openai.ts";

export type ModelEnv = Readonly<Record<string, string | undefined>>;

function value(env: ModelEnv, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

/**
 * Lê a configuração só do ambiente e registra apenas os provedores configurados.
 * Ollama sempre entra (é local). Nunca registra/loga as chaves.
 */
export function createModelRegistry(env: ModelEnv): ModelRegistry {
  const providers: ModelProvider[] = [];

  const anthropicKey = value(env, "ANTHROPIC_API_KEY");
  if (anthropicKey) providers.push(new AnthropicProvider({ apiKey: anthropicKey }));

  const openaiKey = value(env, "OPENAI_API_KEY");
  if (openaiKey) {
    providers.push(
      new OpenAIProvider({ id: "openai", baseUrl: "https://api.openai.com/v1", apiKey: openaiKey, maxTokensField: "max_completion_tokens" }),
    );
  }

  const compatibleUrl = value(env, "OPENAI_COMPATIBLE_BASE_URL");
  if (compatibleUrl) {
    const apiKey = value(env, "OPENAI_COMPATIBLE_API_KEY");
    providers.push(new OpenAIProvider({ id: "openai-compatible", baseUrl: compatibleUrl, ...(apiKey ? { apiKey } : {}) }));
  }

  const ollamaUrl = value(env, "OLLAMA_BASE_URL");
  providers.push(new OllamaProvider(ollamaUrl ? { baseUrl: ollamaUrl } : {}));

  return new ModelRegistry(providers);
}
