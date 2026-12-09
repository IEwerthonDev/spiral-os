import type { ProviderId, ProviderModels, ProviderSettingsView } from "@spiral/domain";

export interface ProviderInfo {
  name: string;
  kind: "API" | "Local";
  description: string;
  /** Mostra o campo de chave (e se ela é obrigatória). */
  key: "required" | "optional" | "none";
  urlRequired: boolean;
  urlPlaceholder: string;
}

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  anthropic: {
    name: "Anthropic",
    kind: "API",
    description: "API Claude. Modelos de alto desempenho para raciocínio e redação.",
    key: "required",
    urlRequired: false,
    urlPlaceholder: "https://api.anthropic.com (opcional)",
  },
  openai: {
    name: "OpenAI",
    kind: "API",
    description: "Modelos GPT pela API oficial da OpenAI.",
    key: "required",
    urlRequired: false,
    urlPlaceholder: "https://api.openai.com/v1 (opcional)",
  },
  "openai-compatible": {
    name: "OpenAI-compatível",
    kind: "API",
    description: "Qualquer endpoint compatível: LM Studio, vLLM, OpenRouter, OpenBots...",
    key: "optional",
    urlRequired: true,
    urlPlaceholder: "http://localhost:1234/v1",
  },
  ollama: {
    name: "Ollama",
    kind: "Local",
    description: "Modelos locais rodando na sua máquina. Sem custo, sem rede.",
    key: "none",
    urlRequired: false,
    urlPlaceholder: "http://127.0.0.1:11434 (padrão)",
  },
};

/** Provedores que ainda não existem no Spiral OS (cards "em breve"). */
export const COMING_SOON = [
  { name: "Groq", description: "Inferência ultra-rápida" },
  { name: "Google Gemini", description: "Modelos Gemini pela API do Google" },
  { name: "Mistral", description: "Modelos abertos e comerciais da Mistral" },
] as const;

export type Tone = "ok" | "warn" | "error" | "idle";

export interface ConnectionStatus {
  tone: Tone;
  /** Sempre texto: nunca só cor. */
  label: string;
  detail?: string;
}

/** Estado do provedor em texto: conectado / sem chave / sem URL / fora do ar / desativado. */
export function connectionStatus(view: ProviderSettingsView, listed: ProviderModels | undefined): ConnectionStatus {
  if (!view.enabled) return { tone: "idle", label: "desativado" };
  if (view.missing === "apiKey") return { tone: "warn", label: "sem chave" };
  if (view.missing === "baseUrl") return { tone: "warn", label: "sem URL" };
  if (!listed) return { tone: "idle", label: "verificando" };
  if (listed.error) return { tone: "error", label: "fora do ar", detail: listed.error };
  return { tone: "ok", label: "conectado" };
}

export const TONE_TEXT: Record<Tone, string> = {
  ok: "text-working",
  warn: "text-approval",
  error: "text-error",
  idle: "text-tertiary",
};

export const TONE_DOT: Record<Tone, string> = {
  ok: "bg-working",
  warn: "bg-approval",
  error: "bg-error",
  idle: "bg-idle",
};

/** Conectado de verdade (ligado, com credenciais): vai para "Conectados" em Integrações. */
export const isConnected = (view: ProviderSettingsView): boolean => view.enabled && view.ready;
