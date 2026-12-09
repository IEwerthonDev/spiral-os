import { makeUseCases } from "@spiral/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { seedIfEmpty } from "./seed.ts";

interface Page {
  items: { id: string; agentId: string; kind: string; summary: string; reasoning?: string; detail?: { model?: string }; at: string }[];
  nextCursor?: string;
}

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  await seedIfEmpty(repos);
  // Ids crescentes: eventos no mesmo milissegundo desempatam pela ordem de criação.
  let n = 0;
  app = createApp({ ...repos, useCases: makeUseCases({ ...repos, newId: () => `ev-${String(++n).padStart(4, "0")}` }) });
});

const post = (path: string, body?: unknown) =>
  app.request(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json" } });
const audit = async (query = ""): Promise<Page> => (await app.request(`/api/audit${query}`)).json() as Promise<Page>;

describe("HTTP: audit log", () => {
  it("lista os eventos de exemplo, do mais recente para o mais antigo", async () => {
    const page = await audit();
    expect(page.items.map((e) => e.id)).toEqual(["au4", "au3", "au2", "au1"]);
    expect(page.nextCursor).toBeUndefined();
    expect(page.items[2]).toMatchObject({ kind: "error", detail: { model: "ollama/llama3.2" } });
  });

  it("filtra por agente e por tipo", async () => {
    expect((await audit("?agent=vendas")).items.map((e) => e.id)).toEqual(["au4", "au3"]);
    expect((await audit("?kind=handoff")).items.map((e) => e.id)).toEqual(["au4", "au1"]);
    expect((await audit("?agent=vendas&kind=handoff")).items.map((e) => e.id)).toEqual(["au4"]);
    expect((await audit("?agent=ninguem")).items).toEqual([]);
  });

  it("pagina por cursor", async () => {
    const first = await audit("?limit=3");
    expect(first.items).toHaveLength(3);
    expect(first.nextCursor).toBeTruthy();
    const second = await audit(`?limit=3&cursor=${encodeURIComponent(first.nextCursor ?? "")}`);
    expect(second.items.map((e) => e.id)).toEqual(["au1"]);
    expect(second.nextCursor).toBeUndefined();
  });

  it("valida os parâmetros: 400 para tipo, limite e data inválidos; 422 para cursor inválido", async () => {
    expect((await app.request("/api/audit?kind=voar")).status).toBe(400);
    expect((await app.request("/api/audit?limit=abc")).status).toBe(400);
    expect((await app.request("/api/audit?from=ontem")).status).toBe(400);
    expect((await app.request("/api/audit?cursor=lixo")).status).toBe(422);
  });

  it("filtra por intervalo", async () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    expect((await audit(`?from=${encodeURIComponent(future)}`)).items).toEqual([]);
    expect((await audit(`?to=${encodeURIComponent(future)}`)).items).toHaveLength(4);
  });

  it("ações na API passam a aparecer no log", async () => {
    await post("/api/agents", { id: "novo", name: "Novo", role: "operacoes", model: "ollama/x" });
    await post("/api/tasks/t1/handoff", { to: "operacoes", context: "Passar para fechamento do contrato" });
    await post("/api/tasks/t3/stage", { stage: "proposta" });
    await post("/api/approvals/ap1/rejected");
    const kinds = (await audit("?limit=4")).items.map((e) => e.kind);
    expect(kinds).toEqual(["approval_decided", "stage_moved", "handoff", "agent_created"]);
  });
});
