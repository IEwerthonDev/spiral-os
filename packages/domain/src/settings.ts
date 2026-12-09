import { DomainError } from "./errors.ts";

/** Provedores de modelo que o Spiral OS sabe configurar. */
export const PROVIDER_IDS = ["anthropic", "openai", "openai-compatible", "ollama"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export function isProviderId(value: unknown): value is ProviderId {
  return PROVIDER_IDS.some((id) => id === value);
}

export function parseProviderId(value: unknown): ProviderId {
  const found = PROVIDER_IDS.find((id) => id === value);
  if (!found) throw new DomainError(`Provedor desconhecido: ${String(value)}`);
  return found;
}

/** Configuração de um provedor. `apiKey` é segredo: só existe no servidor, nunca vai inteira para o cliente. */
export interface ProviderConfig {
  readonly providerId: ProviderId;
  readonly enabled: boolean;
  readonly baseUrl?: string;
  readonly apiKey?: string;
}

/** O que cada provedor precisa para funcionar. */
const REQUIREMENTS: Readonly<Record<ProviderId, "apiKey" | "baseUrl" | undefined>> = {
  anthropic: "apiKey",
  openai: "apiKey",
  "openai-compatible": "baseUrl",
  ollama: undefined,
};

/** Máscara segura para mostrar na tela: "sk-…abcd". Chaves curtas não revelam nada. */
export function maskKey(key: string): string {
  const value = key.trim();
  if (value.length < 12) return "••••";
  return `${value.slice(0, 3)}…${value.slice(-4)}`;
}

export type ProviderSource = "saved" | "env" | "default";

/** Visão segura de um provedor para o cliente: sem a chave, só máscara e `hasKey`. */
export interface ProviderSettingsView {
  readonly providerId: ProviderId;
  readonly enabled: boolean;
  readonly baseUrl?: string;
  readonly hasKey: boolean;
  readonly keyMask?: string;
  /** De onde veio a configuração efetiva: salva na interface, variável de ambiente ou padrão. */
  readonly source: ProviderSource;
  /** Tem tudo o que precisa (chave ou URL) para ser usado. */
  readonly ready: boolean;
  /** O que falta, quando `ready` é falso. */
  readonly missing?: "apiKey" | "baseUrl";
}

/** Configuração efetiva (env + salva) com a origem; ainda contém o segredo, só para uso no servidor. */
export interface EffectiveProvider extends ProviderConfig {
  readonly source: ProviderSource;
}

export function missingRequirement(config: ProviderConfig): "apiKey" | "baseUrl" | undefined {
  const need = REQUIREMENTS[config.providerId];
  if (need === "apiKey" && !config.apiKey) return "apiKey";
  if (need === "baseUrl" && !config.baseUrl) return "baseUrl";
  return undefined;
}

/** Provedor que deve ser registrado: ligado e com o que precisa. */
export function isActive(config: ProviderConfig): boolean {
  return config.enabled && missingRequirement(config) === undefined;
}

export function toProviderView(config: EffectiveProvider): ProviderSettingsView {
  const missing = missingRequirement(config);
  return {
    providerId: config.providerId,
    enabled: config.enabled,
    ...(config.baseUrl !== undefined && { baseUrl: config.baseUrl }),
    hasKey: Boolean(config.apiKey),
    ...(config.apiKey ? { keyMask: maskKey(config.apiKey) } : {}),
    source: config.source,
    ready: missing === undefined,
    ...(missing !== undefined && { missing }),
  };
}

/**
 * Junta a configuração vinda do ambiente com a salva na interface, campo a campo:
 * a salva tem prioridade e o ambiente preenche o que ela não define. Sempre devolve os 4 provedores.
 */
export function resolveProviders(fromEnv: readonly ProviderConfig[], saved: readonly ProviderConfig[]): EffectiveProvider[] {
  return PROVIDER_IDS.map((providerId): EffectiveProvider => {
    const env = fromEnv.find((c) => c.providerId === providerId);
    const mine = saved.find((c) => c.providerId === providerId);
    const baseUrl = mine?.baseUrl ?? env?.baseUrl;
    const apiKey = mine?.apiKey ?? env?.apiKey;
    return {
      providerId,
      enabled: mine ? mine.enabled : (env?.enabled ?? false),
      ...(baseUrl !== undefined && { baseUrl }),
      ...(apiKey !== undefined && { apiKey }),
      source: mine ? "saved" : env?.enabled ? "env" : "default",
    };
  });
}

/**
 * Alteração pedida pela interface. `apiKey`/`baseUrl`: texto define, `null` remove, ausente mantém.
 */
export interface ProviderPatch {
  readonly enabled?: boolean;
  readonly baseUrl?: string | null;
  readonly apiKey?: string | null;
}

const URL_PATTERN = /^https?:\/\/[^\s/?#]+[^\s]*$/i;

/** Aplica a alteração sobre a config salva, validando URL e chave. Retorna um novo objeto. */
export function applyProviderPatch(current: ProviderConfig, patch: ProviderPatch): ProviderConfig {
  let baseUrl = current.baseUrl;
  if (patch.baseUrl !== undefined) {
    const next = patch.baseUrl?.trim();
    if (!next) {
      baseUrl = undefined;
    } else if (!URL_PATTERN.test(next)) {
      throw new DomainError("URL base inválida: use http:// ou https://");
    } else {
      baseUrl = next.replace(/\/+$/, "");
    }
  }
  let apiKey = current.apiKey;
  if (patch.apiKey !== undefined) {
    const next = patch.apiKey?.trim();
    if (patch.apiKey !== null && !next) throw new DomainError("A chave não pode ser vazia; para remover, envie null");
    apiKey = next || undefined;
  }
  return {
    providerId: current.providerId,
    enabled: patch.enabled ?? current.enabled,
    ...(baseUrl !== undefined && { baseUrl }),
    ...(apiKey !== undefined && { apiKey }),
  };
}

/** Resultado de "Testar conexão": modelos listados ou o motivo da falha (sem segredos). */
export type ProviderTestResult =
  | { readonly ok: true; readonly models: string[] }
  | { readonly ok: false; readonly error: string };

/** Quando avisar o usuário. */
export interface NotificationPreferences {
  readonly approvalPending: boolean;
  readonly agentError: boolean;
  readonly handoff: boolean;
}

export const DEFAULT_NOTIFICATIONS: NotificationPreferences = { approvalPending: true, agentError: true, handoff: false };

export const NOTIFICATION_KEYS = ["approvalPending", "agentError", "handoff"] as const;

/** Mescla uma alteração parcial: só chaves booleanas conhecidas são aceitas. */
export function applyNotificationPatch(current: NotificationPreferences, patch: Readonly<Record<string, unknown>>): NotificationPreferences {
  const next: Record<(typeof NOTIFICATION_KEYS)[number], boolean> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    const known = NOTIFICATION_KEYS.find((k) => k === key);
    if (!known) throw new DomainError(`Preferência desconhecida: ${key}`);
    if (typeof value !== "boolean") throw new DomainError(`A preferência "${key}" deve ser verdadeiro ou falso`);
    next[known] = value;
  }
  return next;
}
