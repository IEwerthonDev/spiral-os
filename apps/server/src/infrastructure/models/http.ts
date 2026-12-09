import { ModelProviderError, type AbortSignalLike } from "@spiral/domain";

export const DEFAULT_TIMEOUT_MS = 60_000;

/** Junta o timeout do adaptador com o cancelamento de quem chamou (ex.: cliente HTTP desconectou). */
export function withTimeout(ms: number, signal?: AbortSignalLike): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  if (signal instanceof AbortSignal) return AbortSignal.any([timeout, signal]);
  const controller = new AbortController();
  if (signal.aborted) controller.abort();
  else signal.addEventListener("abort", () => controller.abort());
  return AbortSignal.any([timeout, controller.signal]);
}

export interface JsonRequest {
  readonly providerId: string;
  readonly url: string;
  readonly method?: "GET" | "POST";
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignalLike;
}

/** fetch + JSON com erros sem vazar cabeçalhos (chaves de API nunca entram na mensagem). */
export async function requestJson(req: JsonRequest): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(req.url, {
      method: req.method ?? (req.body === undefined ? "GET" : "POST"),
      headers: { accept: "application/json", ...(req.body === undefined ? {} : { "content-type": "application/json" }), ...req.headers },
      ...(req.body === undefined ? {} : { body: JSON.stringify(req.body) }),
      signal: withTimeout(req.timeoutMs ?? DEFAULT_TIMEOUT_MS, req.signal),
    });
  } catch (err) {
    const reason = err instanceof Error && err.name === "TimeoutError" ? "tempo esgotado" : "falha de conexão";
    throw new ModelProviderError(req.providerId, `${reason} ao chamar ${new URL(req.url).origin}`);
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new ModelProviderError(req.providerId, `HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  try {
    return await res.json();
  } catch {
    throw new ModelProviderError(req.providerId, "resposta não é JSON");
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

export function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}
