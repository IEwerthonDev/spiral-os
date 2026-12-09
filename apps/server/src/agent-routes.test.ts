import { makeUseCases } from "@spiral/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { seedIfEmpty } from "./seed.ts";

let app: ReturnType<typeof createApp>;
let seeded: ReturnType<typeof createSqliteRepositories>;

async function boot(seed: boolean) {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  if (seed) await seedIfEmpty(repos);
  let n = 0;
  seeded = repos;
  app = createApp({ ...repos, useCases: makeUseCases({ ...repos, newId: () => `ev-${String(++n).padStart(4, "0")}` }) });
}

const send = (method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? undefined : { "content-type": "application/json" },
  });
const json = async <T>(res: Response) => (await res.json()) as T;
const auditKinds = async () => (await json<{ items: { kind: string }[] }>(await send("GET", "/api/audit"))).items.map((e) => e.kind);

describe("HTTP: onboarding com modelos de time", () => {
  beforeEach(() => boot(false));

  it("sem agentes a lista começa vazia e o modelo cria o time", async () => {
    expect(await json<unknown[]>(await send("GET", "/api/agents"))).toEqual([]);
    const res = await send("POST", "/api/onboarding/template", { template: "agencia", model: "ollama/qwen2.5" });
    expect(res.status).toBe(201);
    const body = await json<{ created: { id: string; model: string; instructions: string }[]; skipped: string[] }>(res);
    expect(body.created.map((a) => a.id)).toEqual(["vendas", "atendimento", "conteudo", "operacoes"]);
    expect(body.created.every((a) => a.model === "ollama/qwen2.5" && a.instructions.length > 0)).toBe(true);
    expect(await json<unknown[]>(await send("GET", "/api/agents"))).toHaveLength(4);
    expect((await auditKinds()).filter((k) => k === "agent_created")).toHaveLength(4);
  });

  it("usa ollama/llama3.2 quando o modelo não vem e é idempotente", async () => {
    const first = await json<{ created: { model: string }[] }>(await send("POST", "/api/onboarding/template", { template: "freelancer" }));
    expect(first.created.map((a) => a.model)).toEqual(["ollama/llama3.2", "ollama/llama3.2"]);
    const again = await json<{ created: unknown[]; skipped: string[] }>(await send("POST", "/api/onboarding/template", { template: "freelancer" }));
    expect(again.created).toEqual([]);
    expect(again.skipped).toEqual(["vendas", "conteudo"]);
  });

  it("recusa modelo desconhecido (422) e corpo malformado (400)", async () => {
    expect((await send("POST", "/api/onboarding/template", { template: "inexistente" })).status).toBe(422);
    expect((await send("POST", "/api/onboarding/template", {})).status).toBe(400);
  });
});

describe("HTTP: editar agente", () => {
  beforeEach(() => boot(true));

  it("PUT atualiza campos, mantém o resto e registra agent_updated", async () => {
    const res = await send("PUT", "/api/agents/vendas", { name: "Comercial", instructions: "Foco em contas grandes.", permissions: { spend_money: "approval" } });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ id: "vendas", name: "Comercial", role: "vendas", model: "ollama/llama3.2", permissions: { spend_money: "approval", send_email: "approval" } });
    const agents = await json<{ id: string; name: string }[]>(await send("GET", "/api/agents"));
    expect(agents.find((a) => a.id === "vendas")?.name).toBe("Comercial");
    expect((await auditKinds())[0]).toBe("agent_updated");
  });

  it("traduz erros: regra (422), corpo (400) e agente inexistente (422)", async () => {
    expect((await send("PUT", "/api/agents/vendas", { name: "x" })).status).toBe(422);
    expect((await send("PUT", "/api/agents/vendas", { role: "mago" })).status).toBe(422);
    expect((await send("PUT", "/api/agents/vendas", { name: 3 })).status).toBe(400);
    expect((await send("PUT", "/api/agents/vendas", { permissions: { voar: "autonomous" } })).status).toBe(400);
    expect((await send("PUT", "/api/agents/fantasma", { name: "Fantasma" })).status).toBe(422);
  });
});

describe("HTTP: excluir agente", () => {
  beforeEach(() => boot(true));

  it("recusa com tarefas abertas sem destino e mantém tudo", async () => {
    const res = await send("DELETE", "/api/agents/vendas");
    expect(res.status).toBe(422);
    expect((await json<{ error: string }>(res)).error).toMatch(/tarefas abertas/);
    expect(await json<unknown[]>(await send("GET", "/api/agents"))).toHaveLength(4);
    expect((await send("DELETE", "/api/agents/vendas?reassignTo=vendas")).status).toBe(422);
    expect((await send("DELETE", "/api/agents/vendas?reassignTo=fantasma")).status).toBe(422);
  });

  it("exclui reatribuindo: tarefas, aprovações, audit e mapa", async () => {
    await send("PUT", "/api/map/positions", { positions: { vendas: { x: 10, y: 20 } } });
    const res = await send("DELETE", "/api/agents/vendas?reassignTo=atendimento");
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ agentId: "vendas", reassignedTasks: 3, rejectedApprovals: 1 });

    const agents = await json<{ id: string }[]>(await send("GET", "/api/agents"));
    expect(agents.map((a) => a.id)).toEqual(["atendimento", "conteudo", "operacoes"]);

    const tasks = await json<{ id: string; ownerId: string; status: string; handoffs: { from: string; to: string }[] }[]>(await send("GET", "/api/tasks"));
    expect(tasks.filter((t) => t.ownerId === "vendas")).toEqual([]);
    expect(tasks.find((t) => t.id === "t1")).toMatchObject({ ownerId: "atendimento", status: "todo" });
    expect(tasks.find((t) => t.id === "t1")?.handoffs.at(-1)).toMatchObject({ from: "vendas", to: "atendimento" });

    const approvals = await json<{ agentId: string }[]>(await send("GET", "/api/approvals"));
    expect(approvals.map((a) => a.agentId)).toEqual(["conteudo"]);
    expect(Object.keys(await json<object>(await send("GET", "/api/workload")))).not.toContain("vendas");
    expect(Object.keys(await seeded.mapPositions.all())).not.toContain("vendas");

    const kinds = await auditKinds();
    expect(kinds[0]).toBe("agent_deleted");
    expect(kinds.filter((k) => k === "handoff").length).toBeGreaterThanOrEqual(3);

    const map = await json<{ nodes: { agentId: string }[]; edges: { from: string; to: string }[] }>(await send("GET", "/api/map"));
    expect(map.nodes.map((n) => n.agentId)).not.toContain("vendas");
    expect(map.edges.every((e) => e.from !== "vendas" && e.to !== "vendas")).toBe(true);
  });

  it("agente sem tarefas abertas é excluído sem destino", async () => {
    await send("POST", "/api/agents", { id: "novo", name: "Novo", role: "operacoes", model: "ollama/llama3.2" });
    expect((await send("DELETE", "/api/agents/novo")).status).toBe(200);
    expect(await json<unknown[]>(await send("GET", "/api/agents"))).toHaveLength(4);
    expect((await send("DELETE", "/api/agents/novo")).status).toBe(422);
  });
});
