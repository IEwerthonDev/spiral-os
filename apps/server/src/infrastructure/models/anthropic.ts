import { ModelProviderError, type AbortSignalLike, type CompletionRequest, type CompletionResult, type ModelProvider } from "@spiral/domain";
import { asArray, asNumber, isRecord, requestJson, trimSlash } from "./http.ts";

export const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_MAX_TOKENS = 4096;

export interface AnthropicConfig {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
}

/** Adaptador da Messages API da Anthropic via fetch (sem SDK). */
export class AnthropicProvider implements ModelProvider {
  readonly id = "anthropic";
  private readonly baseUrl: string;
  private readonly config: AnthropicConfig;

  constructor(config: AnthropicConfig) {
    this.config = config;
    this.baseUrl = trimSlash(config.baseUrl ?? "https://api.anthropic.com");
  }

  private headers(): Record<string, string> {
    return { "x-api-key": this.config.apiKey, "anthropic-version": ANTHROPIC_VERSION };
  }

  async listModels(): Promise<string[]> {
    const body = await requestJson({ providerId: this.id, url: `${this.baseUrl}/v1/models?limit=100`, headers: this.headers(), timeoutMs: 10_000 });
    if (!isRecord(body)) return [];
    return asArray(body.data).flatMap((m) => (isRecord(m) && typeof m.id === "string" ? [m.id] : []));
  }

  async complete(req: CompletionRequest, signal?: AbortSignalLike): Promise<CompletionResult> {
    const body = await requestJson({
      providerId: this.id,
      url: `${this.baseUrl}/v1/messages`,
      headers: this.headers(),
      body: {
        model: req.model,
        max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
        ...(req.system ? { system: req.system } : {}),
        messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      },
      ...(this.config.timeoutMs ? { timeoutMs: this.config.timeoutMs } : {}),
      ...(signal ? { signal } : {}),
    });
    if (!isRecord(body)) throw new ModelProviderError(this.id, "resposta inesperada");
    if (body.stop_reason === "refusal") throw new ModelProviderError(this.id, "o modelo recusou a solicitação");

    const text = asArray(body.content)
      .flatMap((block) => (isRecord(block) && block.type === "text" && typeof block.text === "string" ? [block.text] : []))
      .join("");
    const usage = isRecord(body.usage)
      ? { inputTokens: asNumber(body.usage.input_tokens), outputTokens: asNumber(body.usage.output_tokens) }
      : undefined;
    return usage ? { text, usage } : { text };
  }
}
