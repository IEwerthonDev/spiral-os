import { makeUseCases } from "@spiral/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { seedIfEmpty } from "./seed.ts";

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  await seedIfEmpty(repos);
  let n = 0;
  app = createApp({ ...repos, useCases: makeUseCases({ ...repos, newId: () => `id-${++n}` }) });
});

const post = (path: string, body: unknown) =>
  app.request(path, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("HTTP", () => {
  it("lista agentes, tarefas, aprovações, atividade e carga", async () => {
    const counts: Record<string, number> = {};
    for (const path of ["agents", "tasks", "approvals", "activity"]) {
      const res = await app.request(`/api/${path}`);
      expect(res.status).toBe(200);
      counts[path] = ((await res.json()) as unknown[]).length;
    }
    expect(counts).toEqual({ agents: 4, tasks: 8, approvals: 2, activity: 3 });
    const workload = (await (await app.request("/api/workload")).json()) as Record<string, { queue: number }>;
    expect(workload.vendas?.queue).toBe(3);
  });

  it("cria agente (201) e traduz DomainError em 422", async () => {
    const ok = await post("/api/agents", { id: "novo", name: "Novo", role: "operacoes", model: "m" });
    expect(ok.status).toBe(201);
    expect(await post("/api/agents", { id: "novo", name: "Novo", role: "operacoes", model: "m" })).toHaveProperty("status", 422);
    expect(await post("/api/agents", { id: "x", name: "x", role: "vendas", model: "m" })).toHaveProperty("status", 422);
  });

  it("responde 400 para corpo malformado", async () => {
    expect((await post("/api/agents", { id: "x" })).status).toBe(400);
    const res = await app.request("/api/agents", { method: "POST", body: "{", headers: { "content-type": "application/json" } });
    expect(res.status).toBe(400);
  });

  it("faz handoff e registra no feed", async () => {
    const res = await post("/api/tasks/t1/handoff", { to: "operacoes", context: "Lead pronto para proposta" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ownerId: "operacoes", status: "todo" });
    const [first] = (await (await app.request("/api/activity")).json()) as { text: string }[];
    expect(first?.text).toBe("Lead pronto para proposta → Operações");
  });

  it("move de etapa uma por vez", async () => {
    expect((await post("/api/tasks/t1/stage", { stage: "qualificacao" })).status).toBe(200);
    expect((await post("/api/tasks/t1/stage", { stage: "cliente" })).status).toBe(422);
    const tasks = (await (await app.request("/api/tasks")).json()) as { id: string; stage: string }[];
    expect(tasks.find((t) => t.id === "t1")?.stage).toBe("qualificacao");
  });

  it("decide aprovação uma vez só", async () => {
    const res = await app.request("/api/approvals/ap1/approved", { method: "POST" });
    expect(await res.json()).toMatchObject({ id: "ap1", state: "approved" });
    expect((await app.request("/api/approvals/ap1/rejected", { method: "POST" })).status).toBe(422);
    expect(await (await app.request("/api/approvals")).json()).toHaveLength(1);
  });
});
