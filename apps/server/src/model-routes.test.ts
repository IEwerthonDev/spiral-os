import {
  createAgent,
  makeUseCases,
  ModelProviderError,
  ModelRegistry,
  type CompletionRequest,
  type ModelProvider,
} from "@spiral/domain";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";

class FakeProvider implements ModelProvider {
  constructor(readonly id: string, private readonly down = false) {}
  async listModels() {
    if (this.down) throw new ModelProviderError(this.id, "falha de conexão");
    return ["m1"];
  }
  async complete(req: CompletionRequest) {
    if (this.down) throw new ModelProviderError(this.id, "falha de conexão");
    return { text: `eco: ${req.messages[0]?.content ?? ""}` };
  }
}

async function setup() {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  await repos.agents.save(createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "claude-sonnet" }));
  await repos.agents.save(createAgent({ id: "a2", name: "Local", role: "operacoes", model: "ollama/llama3" }));
  await repos.agents.save(createAgent({ id: "a3", name: "Sem provedor", role: "operacoes", model: "openai/gpt-4.1" }));
  const models = new ModelRegistry([new FakeProvider("anthropic"), new FakeProvider("ollama", true)]);
  return createApp({ ...repos, models, useCases: makeUseCases({ ...repos, models, newId: () => crypto.randomUUID() }) });
}

const run = async (id: string, body: unknown) =>
  (await setup()).request(`/api/agents/${id}/run`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("HTTP de modelos", () => {
  it("lista provedores tolerando um fora do ar", async () => {
    const res = await (await setup()).request("/api/models");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { provider: "anthropic", models: ["m1"] },
      { provider: "ollama", models: [], error: "[ollama] falha de conexão" },
    ]);
  });

  it("executa com o modelo legado do agente", async () => {
    const res = await run("a1", { input: "proposta" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ agentId: "a1", model: "anthropic/claude-sonnet-5-5", text: "eco: proposta" });
  });

  it("422 para provedor não configurado, agente inexistente ou corpo inválido", async () => {
    expect((await run("a3", { input: "x" })).status).toBe(422);
    expect((await run("nope", { input: "x" })).status).toBe(422);
    expect((await run("a1", { texto: "x" })).status).toBe(422);
  });

  it("502 quando o provedor falha", async () => {
    const res = await run("a2", { input: "x" });
    expect(res.status).toBe(502);
  });
});
