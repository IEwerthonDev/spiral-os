import {
  createAgent,
  makeUseCases,
  ModelRegistry,
  type CompletionRequest,
  type ModelProvider,
} from "@spiral/domain";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { migrate } from "./infrastructure/sqlite/migrations.ts";

class FakeProvider implements ModelProvider {
  readonly id = "ollama";
  calls = 0;
  async listModels() {
    return ["llama3.2"];
  }
  async complete(req: CompletionRequest) {
    this.calls++;
    return { text: `feito: ${req.messages[0]?.content ?? ""}` };
  }
}

async function setup() {
  const provider = new FakeProvider();
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  await repos.agents.save(
    createAgent({
      id: "a1",
      name: "Vendas",
      role: "vendas",
      model: "ollama/llama3.2",
      permissions: { send_email: "approval", edit_crm: "autonomous", spend_money: "blocked" },
    }),
  );
  const models = new ModelRegistry([provider]);
  const app = createApp({ ...repos, models, useCases: makeUseCases({ ...repos, models, newId: () => crypto.randomUUID() }) });
  const post = (path: string, body?: unknown) =>
    app.request(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json" } });
  return { app, post, provider };
}

describe("HTTP: execução com permissões", () => {
  it("autonomous executa (200)", async () => {
    const { post, provider } = await setup();
    const res = await post("/api/agents/a1/run", { input: "atualizar lead", action: "edit_crm" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ text: "feito: atualizar lead" });
    expect(provider.calls).toBe(1);
  });

  it("blocked responde 422 sem executar", async () => {
    const { post, provider } = await setup();
    const res = await post("/api/agents/a1/run", { input: "pagar", action: "spend_money" });
    expect(res.status).toBe(422);
    expect(provider.calls).toBe(0);
  });

  it("ação desconhecida responde 422", async () => {
    const { post } = await setup();
    expect((await post("/api/agents/a1/run", { input: "x", action: "voar" })).status).toBe(422);
  });

  it("approval responde 202, lista a pendência e só executa ao aprovar", async () => {
    const { app, post, provider } = await setup();
    const res = await post("/api/agents/a1/run", { input: "enviar proposta", action: "send_email" });
    expect(res.status).toBe(202);
    const approval = (await res.json()) as { id: string; state: string; impact: string };
    expect(approval).toMatchObject({ state: "pending", impact: "Enviar e-mail" });
    expect(provider.calls).toBe(0);

    const pending = (await (await app.request("/api/approvals")).json()) as { id: string }[];
    expect(pending.map((a) => a.id)).toEqual([approval.id]);

    const decided = await post(`/api/approvals/${approval.id}/approved`);
    expect(decided.status).toBe(200);
    expect(await decided.json()).toMatchObject({ state: "approved", run: { result: { text: "feito: enviar proposta" } } });
    expect(provider.calls).toBe(1);

    const fetched = await (await app.request(`/api/approvals/${approval.id}`)).json();
    expect(fetched).toMatchObject({ run: { result: { text: "feito: enviar proposta" } } });
    expect((await post(`/api/approvals/${approval.id}/approved`)).status).toBe(422);
    expect(provider.calls).toBe(1);
  });

  it("rejeitar não executa", async () => {
    const { post, provider } = await setup();
    const approval = (await (await post("/api/agents/a1/run", { input: "enviar", action: "send_email" })).json()) as { id: string };
    const decided = await post(`/api/approvals/${approval.id}/rejected`);
    expect(await decided.json()).toMatchObject({ state: "rejected" });
    expect(provider.calls).toBe(0);
  });

  it("migração troca o modelo openbot-local por ollama/llama3.2 em bancos existentes", () => {
    const path = join(mkdtempSync(join(tmpdir(), "spiral-")), "t.db");
    const old = new DatabaseSync(path);
    migrate(old, 2); // banco como estava antes da migração do modelo
    old.prepare("INSERT INTO agents VALUES ('x','X','vendas','openbot-local','','idle','{}','2026-01-01T00:00:00.000Z')").run();
    old.prepare("INSERT INTO agents VALUES ('y','Y','vendas','claude-sonnet','','idle','{}','2026-01-01T00:00:00.000Z')").run();
    old.prepare("INSERT INTO agents VALUES ('z','Z','vendas','ollama/qwen','','idle','{}','2026-01-01T00:00:00.000Z')").run();
    old.close();
    const db = openDatabase(path);
    expect(db.prepare("SELECT model FROM agents WHERE id='x'").get()?.model).toBe("ollama/llama3.2");
    expect(db.prepare("SELECT model FROM agents WHERE id='y'").get()?.model).toBe("ollama/llama3.2");
    expect(db.prepare("SELECT model FROM agents WHERE id='z'").get()?.model).toBe("ollama/qwen");
    db.close();
  });
});