import { ModelProviderError } from "@spiral/domain";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnthropicProvider } from "./anthropic.ts";
import { OllamaProvider } from "./ollama.ts";
import { OpenAIProvider } from "./openai.ts";
import { createModelRegistry } from "./registry.ts";

type FetchArgs = [input: string, init: RequestInit];

function mockFetch(payload: unknown, status = 200) {
  const fn = vi.fn(async (..._args: FetchArgs) => new Response(JSON.stringify(payload), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

function call(fn: ReturnType<typeof mockFetch>, index = 0) {
  const args = fn.mock.calls[index];
  if (!args) throw new Error("fetch não foi chamado");
  const [url, init] = args;
  const headers = new Headers(init.headers);
  const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  return { url, init, headers, body };
}

const request = { model: "m", system: "sys", messages: [{ role: "user" as const, content: "oi" }], maxTokens: 50 };

afterEach(() => vi.unstubAllGlobals());

describe("AnthropicProvider", () => {
  const provider = new AnthropicProvider({ apiKey: "sk-test" });

  it("envia a Messages API e junta os blocos de texto", async () => {
    const fn = mockFetch({
      content: [{ type: "thinking", thinking: "" }, { type: "text", text: "Olá" }, { type: "text", text: "!" }],
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 2 },
    });
    const out = await provider.complete(request);
    const { url, init, headers, body } = call(fn);
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(headers.get("x-api-key")).toBe("sk-test");
    expect(headers.get("anthropic-version")).toBe("2023-06-01");
    expect(body).toEqual({ model: "m", max_tokens: 50, system: "sys", messages: [{ role: "user", content: "oi" }] });
    expect(out).toEqual({ text: "Olá!", usage: { inputTokens: 10, outputTokens: 2 } });
  });

  it("lista modelos", async () => {
    const fn = mockFetch({ data: [{ id: "claude-sonnet-5-5" }, { id: "claude-opus-5-5" }] });
    expect(await provider.listModels()).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(call(fn).url).toBe("https://api.anthropic.com/v1/models?limit=100");
  });

  it("traduz erro HTTP sem vazar a chave", async () => {
    mockFetch({ error: { message: "invalid x-api-key" } }, 401);
    const err = await provider.complete(request).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ModelProviderError);
    expect(String(err)).toContain("HTTP 401");
    expect(String(err)).not.toContain("sk-test");
  });
});

describe("OpenAIProvider", () => {
  it("envia chat completions com system como primeira mensagem", async () => {
    const provider = new OpenAIProvider({ id: "openai", baseUrl: "https://api.openai.com/v1/", apiKey: "sk-oa", maxTokensField: "max_completion_tokens" });
    const fn = mockFetch({ choices: [{ message: { role: "assistant", content: "Resposta" } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    const out = await provider.complete(request);
    const { url, headers, body } = call(fn);
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(headers.get("authorization")).toBe("Bearer sk-oa");
    expect(body).toEqual({
      model: "m",
      messages: [{ role: "system", content: "sys" }, { role: "user", content: "oi" }],
      max_completion_tokens: 50,
    });
    expect(out).toEqual({ text: "Resposta", usage: { inputTokens: 7, outputTokens: 3 } });
  });

  it("endpoint compatível sem chave usa max_tokens e lista /models", async () => {
    const provider = new OpenAIProvider({ id: "openai-compatible", baseUrl: "http://localhost:1234/v1" });
    const fn = mockFetch({ choices: [{ message: { content: "ok" } }] });
    expect(await provider.complete(request)).toEqual({ text: "ok" });
    const { headers, body } = call(fn);
    expect(headers.has("authorization")).toBe(false);
    expect(body).toMatchObject({ max_tokens: 50 });

    const list = mockFetch({ data: [{ id: "qwen2.5-7b" }] });
    expect(await provider.listModels()).toEqual(["qwen2.5-7b"]);
    expect(call(list).url).toBe("http://localhost:1234/v1/models");
  });

  it("falha com resposta sem choices", async () => {
    mockFetch({ choices: [] });
    const provider = new OpenAIProvider({ id: "openai-compatible", baseUrl: "http://localhost:1234/v1" });
    await expect(provider.complete(request)).rejects.toThrow(ModelProviderError);
  });
});

describe("OllamaProvider", () => {
  const provider = new OllamaProvider();

  it("envia /api/chat sem streaming", async () => {
    const fn = mockFetch({ message: { role: "assistant", content: "Oi local" }, prompt_eval_count: 5, eval_count: 4 });
    const out = await provider.complete(request);
    const { url, body } = call(fn);
    expect(url).toBe("http://127.0.0.1:11434/api/chat");
    expect(body).toEqual({
      model: "m",
      stream: false,
      messages: [{ role: "system", content: "sys" }, { role: "user", content: "oi" }],
      options: { num_predict: 50 },
    });
    expect(out).toEqual({ text: "Oi local", usage: { inputTokens: 5, outputTokens: 4 } });
  });

  it("lista modelos de /api/tags", async () => {
    const fn = mockFetch({ models: [{ name: "llama3:latest" }] });
    expect(await provider.listModels()).toEqual(["llama3:latest"]);
    expect(call(fn).url).toBe("http://127.0.0.1:11434/api/tags");
  });

  it("traduz falha de conexão", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(provider.listModels()).rejects.toThrow(/falha de conexão/);
  });
});

describe("createModelRegistry", () => {
  it("registra só o que está configurado; Ollama sempre", () => {
    expect(createModelRegistry({}).providers().map((p) => p.id)).toEqual(["ollama"]);
    const all = createModelRegistry({
      ANTHROPIC_API_KEY: "a",
      OPENAI_API_KEY: "b",
      OPENAI_COMPATIBLE_BASE_URL: "http://localhost:1234/v1",
      OLLAMA_BASE_URL: "http://10.0.0.2:11434",
    });
    expect(all.providers().map((p) => p.id)).toEqual(["anthropic", "openai", "openai-compatible", "ollama"]);
  });
});
