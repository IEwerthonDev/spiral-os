import { ModelProviderError, type AbortSignalLike, type CompletionRequest, type CompletionResult, type ModelProvider } from "@spiral/domain";
import { asArray, asNumber, isRecord, requestJson, trimSlash } from "./http.ts";

export interface OpenAIConfig {
  /** "openai" para a API oficial, "openai-compatible" para LM Studio, vLLM, OpenRouter e afins. */
  readonly id: string;
  readonly baseUrl: string;
  readonly apiKey?: string;
  /** A API oficial usa `max_completion_tokens`; servidores compatíveis costumam aceitar só `max_tokens`. */
  readonly maxTokensField?: "max_tokens" | "max_completion_tokens";
  readonly timeoutMs?: number;
}

/** Adaptador de chat completions (OpenAI e qualquer endpoint compatível) via fetch. */
export class OpenAIProvider implements ModelProvider {
  readonly id: string;
  private readonly baseUrl: string;
  private readonly config: OpenAIConfig;

  constructor(config: OpenAIConfig) {
    this.config = config;
    this.id = config.id;
    this.baseUrl = trimSlash(config.baseUrl);
  }

  private headers(): Record<string, string> {
    return this.config.apiKey ? { authorization: `Bearer ${this.config.apiKey}` } : {};
  }

  async listModels(): Promise<string[]> {
    const body = await requestJson({ providerId: this.id, url: `${this.baseUrl}/models`, headers: this.headers(), timeoutMs: 10_000 });
    if (!isRecord(body)) return [];
    return asArray(body.data).flatMap((m) => (isRecord(m) && typeof m.id === "string" ? [m.id] : []));
  }

  async complete(req: CompletionRequest, signal?: AbortSignalLike): Promise<CompletionResult> {
    const messages = [
      ...(req.system ? [{ role: "system", content: req.system }] : []),
      ...req.messages.map((m) => ({ role: m.role, content: m.content })),
    ];
    const body = await requestJson({
      providerId: this.id,
      url: `${this.baseUrl}/chat/completions`,
      headers: this.headers(),
      body: {
        model: req.model,
        messages,
        ...(req.maxTokens ? { [this.config.maxTokensField ?? "max_tokens"]: req.maxTokens } : {}),
      },
      ...(this.config.timeoutMs ? { timeoutMs: this.config.timeoutMs } : {}),
      ...(signal ? { signal } : {}),
    });
    if (!isRecord(body)) throw new ModelProviderError(this.id, "resposta inesperada");

    const choice = asArray(body.choices)[0];
    const message = isRecord(choice) ? choice.message : undefined;
    if (!isRecord(message)) throw new ModelProviderError(this.id, "resposta sem choices");
    const text = typeof message.content === "string" ? message.content : "";
    const usage = isRecord(body.usage)
      ? { inputTokens: asNumber(body.usage.prompt_tokens), outputTokens: asNumber(body.usage.completion_tokens) }
      : undefined;
    return usage ? { text, usage } : { text };
  }
}
