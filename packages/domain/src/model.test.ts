import { describe, expect, it } from "vitest";
import {
  buildSystemPrompt,
  createAgent,
  DomainError,
  ModelRegistry,
  normalizeModel,
  runAgentTask,
  UnknownProviderError,
  type CompletionRequest,
  type ModelProvider,
} from "./index.ts";

class FakeProvider implements ModelProvider {
  readonly calls: CompletionRequest[] = [];
  constructor(readonly id: string, private readonly fail = false) {}
  async listModels() {
    if (this.fail) throw new Error("fora do ar");
    return [`${this.id}-model`];
  }
  async complete(req: CompletionRequest) {
    this.calls.push(req);
    return { text: `ok de ${this.id}`, usage: { inputTokens: 3, outputTokens: 2 } };
  }
}

describe("normalizeModel", () => {
  it("mantém modelos com prefixo", () => {
    expect(normalizeModel("openai-compatible/qwen2.5")).toBe("openai-compatible/qwen2.5");
  });
  it("mapeia modelos legados sem prefixo", () => {
    expect(normalizeModel("claude-sonnet")).toBe("anthropic/claude-sonnet-5-5");
    expect(normalizeModel("claude-opus-5-5")).toBe("anthropic/claude-opus-5-5");
    expect(normalizeModel("gpt-4.1")).toBe("openai/gpt-4.1");
    expect(normalizeModel("llama3")).toBe("ollama/llama3");
  });
});

describe("ModelRegistry", () => {
  const anthropic = new FakeProvider("anthropic");
  const ollama = new FakeProvider("ollama", true);
  const registry = new ModelRegistry([anthropic, ollama]);

  it("resolve pelo prefixo e preserva barras no nome", () => {
    const out = registry.resolve("ollama/library/llama3:8b");
    expect(out.provider.id).toBe("ollama");
    expect(out.model).toBe("library/llama3:8b");
  });
  it("erra com provedor desconhecido", () => {
    expect(() => registry.resolve("openai/gpt-4.1")).toThrow(UnknownProviderError);
    expect(() => registry.resolve("openai/gpt-4.1")).toThrow(DomainError);
  });
  it("lista modelos tolerando provedor fora do ar", async () => {
    const all = await registry.listAll();
    expect(all).toEqual([
      { provider: "anthropic", models: ["anthropic-model"] },
      { provider: "ollama", models: [], error: "fora do ar" },
    ]);
  });
});

describe("runAgentTask", () => {
  const agent = createAgent({
    id: "a1",
    name: "Vendas",
    role: "vendas",
    model: "claude-sonnet",
    instructions: "Sempre cite o prazo.",
  });

  it("monta system prompt com papel e instruções", () => {
    const prompt = buildSystemPrompt(agent);
    expect(prompt).toContain("Vendas");
    expect(prompt).toContain("vendas:");
    expect(prompt).toContain("Sempre cite o prazo.");
  });
  it("chama o provedor do modelo do agente", async () => {
    const provider = new FakeProvider("anthropic");
    const out = await runAgentTask(agent, "  Escreva a proposta  ", { models: new ModelRegistry([provider]), maxTokens: 100 });
    expect(out).toEqual({ agentId: "a1", model: "anthropic/claude-sonnet-5-5", text: "ok de anthropic", usage: { inputTokens: 3, outputTokens: 2 } });
    expect(provider.calls[0]).toMatchObject({
      model: "claude-sonnet-5-5",
      messages: [{ role: "user", content: "Escreva a proposta" }],
      maxTokens: 100,
    });
    expect(provider.calls[0]?.system).toContain("Sempre cite o prazo.");
  });
  it("exige entrada", async () => {
    await expect(runAgentTask(agent, " ", { models: new ModelRegistry() })).rejects.toThrow(DomainError);
  });
});
