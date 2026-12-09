/** Erro vindo da API local (mensagem já em português, pronta para o toast). */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const OFFLINE = "Não foi possível falar com o servidor local. Ele está rodando?";

async function errorMessage(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    // corpo sem JSON: cai na mensagem genérica
  }
  return `Erro ${res.status} na API`;
}

/** fetch fino para /api: JSON de ida e volta, erros viram ApiError. */
export async function request<T>(path: string, init?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; signal?: AbortSignal }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init?.signal,
    });
  } catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new ApiError(OFFLINE, 0);
  }
  // O proxy do Vite responde 502/503/504 quando o servidor está fora do ar.
  if (res.status >= 502 && res.status <= 504) throw new ApiError(OFFLINE, res.status);
  if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
  return (await res.json()) as T;
}
