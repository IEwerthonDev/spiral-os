import { ModelProviderError, type AbortSignalLike, type CompletionRequest, type CompletionResult, type ModelProvider } from "@spiral/domain";
import { asArray, asNumber, isRecord, requestJson, trimSlash } from "./http.ts";

export const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export interface OllamaConfig {
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
}

/** Adaptador do Ollama local (/api/chat e /api/tags). Modelos locais podem demorar: timeout maior. */
export class OllamaProvider implements ModelProvider {
  readonly id = "ollama";
  private readonly baseUrl: string;
  private readonly config: OllamaConfig;

  constructor(config: OllamaConfig = {}) {
    this.config = config;
    this.baseUrl = trimSlash(config.baseUrl ?? DEFAULT_OLLAMA_URL);
  }

  async listModels(): Promise<string[]> {
    const body = await requestJson({ providerId: this.id, url: `${this.baseUrl}/api/tags`, timeoutMs: 5_000 });
    if (!isRecord(body)) return [];
    return asArray(body.models).flatMap((m) => (isRecord(m) && typeof m.name === "string" ? [m.name] : []));
  }

  async complete(req: CompletionRequest, signal?: AbortSignalLike): Promise<CompletionResult> {
    const body = await requestJson({
      providerId: this.id,
      url: `${this.baseUrl}/api/chat`,
      body: {
        model: req.model,
        stream: false,
        messages: [
          ...(req.system ? [{ role: "system", content: req.system }] : []),
          ...req.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
        ...(req.maxTokens ? { options: { num_predict: req.maxTokens } } : {}),
      },
      timeoutMs: this.config.timeoutMs ?? 180_000,
      ...(signal ? { signal } : {}),
    });
    if (!isRecord(body) || !isRecord(body.message)) throw new ModelProviderError(this.id, "resposta inesperada");
    const text = typeof body.message.content === "string" ? body.message.content : "";
    return { text, usage: { inputTokens: asNumber(body.prompt_eval_count), outputTokens: asNumber(body.eval_count) } };
  }
}
