import { parseModelRef, type ProviderModels } from "@spiral/domain";

/** Variáveis de ambiente que registram cada provedor (README, "Modelos suportados"). */
const ENV_HINT: Record<string, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  "openai-compatible": "OPENAI_COMPATIBLE_BASE_URL",
  ollama: "OLLAMA_BASE_URL",
};

export type ProviderStatus =
  | { state: "available"; providerId: string; warning?: string }
  | { state: "unavailable"; providerId: string; hint: string };

/** Provedor do modelo do agente: registrado no servidor (disponível) ou não. */
export function providerStatus(model: string, providers: readonly ProviderModels[]): ProviderStatus {
  let providerId: string;
  try {
    providerId = parseModelRef(model).providerId;
  } catch {
    return { state: "unavailable", providerId: model, hint: "O modelo deste agente é inválido. Use o formato provedor/modelo." };
  }
  const found = providers.find((p) => p.provider === providerId);
  if (found) return { state: "available", providerId, ...(found.error ? { warning: found.error } : {}) };
  const env = ENV_HINT[providerId];
  return {
    state: "unavailable",
    providerId,
    hint: env
      ? `Provedor "${providerId}" não configurado. Defina ${env} no .env e reinicie o servidor.`
      : `Provedor "${providerId}" desconhecido. Veja "Modelos suportados" no README.`,
  };
}