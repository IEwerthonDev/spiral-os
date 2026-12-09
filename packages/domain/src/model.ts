import { DomainError } from "./errors.ts";

/**
 * Subconjunto estrutural de AbortSignal: o domínio não depende de DOM nem de Node,
 * mas aceita o AbortSignal real vindo da infraestrutura.
 */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void): void;
}

export interface ChatMessage {
  readonly role: "user" | "assistant";
  readonly content: string;
}

export interface CompletionRequest {
  readonly model: string;
  readonly system?: string;
  readonly messages: readonly ChatMessage[];
  readonly maxTokens?: number;
}

export interface TokenUsage {
  readonly inputTokens?: number;
  readonly outputTokens?: number;
}

export interface CompletionResult {
  readonly text: string;
  readonly usage?: TokenUsage;
}

/** Porta: qualquer provedor de modelo (Anthropic, OpenAI, Ollama, endpoint OpenAI-compatível...). */
export interface ModelProvider {
  readonly id: string;
  listModels(): Promise<string[]>;
  complete(req: CompletionRequest, signal?: AbortSignalLike): Promise<CompletionResult>;
}

/** Provedor não configurado/registrado para o prefixo pedido. */
export class UnknownProviderError extends DomainError {
  readonly providerId: string;
  constructor(providerId: string) {
    super(`Provedor de modelo desconhecido ou não configurado: ${providerId}`);
    this.providerId = providerId;
  }
}

/** Falha do provedor externo (rede, HTTP, resposta inválida). Não é regra de negócio. */
export class ModelProviderError extends Error {
  override readonly name = "ModelProviderError";
  readonly providerId: string;
  constructor(providerId: string, message: string) {
    super(`[${providerId}] ${message}`);
    this.providerId = providerId;
  }
}

/** Referência a um modelo no formato `<provedor>/<modelo>`. */
export interface ModelRef {
  readonly providerId: string;
  readonly model: string;
}

/** Apelidos antigos (sem prefixo) usados nos agentes de exemplo. */
const LEGACY_ALIASES: Readonly<Record<string, string>> = {
  "claude-sonnet": "anthropic/claude-sonnet-5-5",
  "claude-opus": "anthropic/claude-opus-5-5",
  "claude-haiku": "anthropic/claude-haiku-5-5",
};

/**
 * Converte um modelo legado sem prefixo em `<provedor>/<modelo>`:
 * `claude-*` → anthropic, `gpt-*`/`o1..o9*` → openai, qualquer outro → ollama (local).
 */
export function normalizeModel(model: string): string {
  const value = model.trim();
  if (!value) throw new DomainError("Modelo é obrigatório");
  if (value.includes("/")) return value;
  const alias = LEGACY_ALIASES[value];
  if (alias) return alias;
  if (value.startsWith("claude-")) return `anthropic/${value}`;
  if (/^(gpt-|o\d)/.test(value)) return `openai/${value}`;
  return `ollama/${value}`;
}

export function parseModelRef(model: string): ModelRef {
  const normalized = normalizeModel(model);
  const slash = normalized.indexOf("/");
  const providerId = normalized.slice(0, slash);
  const name = normalized.slice(slash + 1);
  if (!providerId || !name) throw new DomainError(`Modelo inválido: ${model}`);
  return { providerId, model: name };
}

export interface ProviderModels {
  readonly provider: string;
  readonly models: string[];
  readonly error?: string;
}

/** Resolve "anthropic/claude-sonnet-5-5" para o provedor registrado com id "anthropic". */
export class ModelRegistry {
  private readonly byId = new Map<string, ModelProvider>();

  constructor(providers: readonly ModelProvider[] = []) {
    providers.forEach((p) => this.byId.set(p.id, p));
  }

  /** Troca todos os provedores de uma vez (config mudou); quem já tem esta instância passa a ver os novos. */
  replace(providers: readonly ModelProvider[]): void {
    this.byId.clear();
    providers.forEach((p) => this.byId.set(p.id, p));
  }

  providers(): ModelProvider[] {
    return [...this.byId.values()];
  }

  resolve(model: string): { provider: ModelProvider; model: string } {
    const ref = parseModelRef(model);
    const provider = this.byId.get(ref.providerId);
    if (!provider) throw new UnknownProviderError(ref.providerId);
    return { provider, model: ref.model };
  }

  /** Lista modelos de todos os provedores; um provedor fora do ar não derruba os outros. */
  async listAll(): Promise<ProviderModels[]> {
    return Promise.all(
      this.providers().map(async (p): Promise<ProviderModels> => {
        try {
          return { provider: p.id, models: await p.listModels() };
        } catch (err) {
          return { provider: p.id, models: [], error: err instanceof Error ? err.message : String(err) };
        }
      }),
    );
  }
}
