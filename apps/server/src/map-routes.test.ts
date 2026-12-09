import { makeUseCases } from "@spiral/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { migrate } from "./infrastructure/sqlite/migrations.ts";
import { seedIfEmpty } from "./seed.ts";
import { DatabaseSync } from "node:sqlite";

interface MapJson {
  nodes: { agentId: string; name: string; status: string; current?: string; queue: number; openTasks: number; position?: { x: number; y: number } }[];
  edges: { from: string; to: string; count: number; lastAt: string; active: boolean }[];
  interactions: { id: string; from: string; to: string; context: string; taskTitle?: string }[];
}

let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  await seedIfEmpty(repos);
  app = createApp({ ...repos, useCases: makeUseCases({ ...repos }) });
});

describe("migração do mapa", () => {
  it("preenche o destino dos handoffs antigos a partir do texto e cria a tabela de posições", () => {
    const db = new DatabaseSync(":memory:");
    migrate(db, 5);
    db.prepare("INSERT INTO agents VALUES ('ops','Operações','operacoes','m','','idle','{}','2026-01-01T00:00:00.000Z')").run();
    const event = db.prepare("INSERT INTO audit_events (id, agent_id, kind, summary, at) VALUES (?, 'vendas', ?, ?, '2026-01-01T00:00:00.000Z')");
    event.run("e1", "handoff", "Handoff para Operações: lead qualificado");
    event.run("e2", "handoff", "Handoff para Alguém: x");
    event.run("e3", "run", "Handoff para Operações: texto parecido, mas não é handoff");
    migrate(db);
    const target = (id: string) => db.prepare("SELECT target_id FROM audit_events WHERE id = ?").get(id)?.target_id;
    expect(target("e1")).toBe("ops");
    expect(target("e2")).toBeNull();
    expect(target("e3")).toBeNull();
    expect(db.prepare("SELECT count(*) AS n FROM map_positions").get()?.n).toBe(0);
  });
});

const send = (method: "POST" | "PUT", path: string, body?: unknown) =>
  app.request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json" } });
const getMap = async (): Promise<MapJson> => (await app.request("/api/map")).json() as Promise<MapJson>;

describe("HTTP: mapa de agentes", () => {
  it("devolve nós com status e carga e conexões vindas do histórico de handoffs", async () => {
    const map = await getMap();
    expect(map.nodes.map((n) => n.agentId)).toEqual(["vendas", "atendimento", "conteudo", "operacoes"]);
    expect(map.nodes[0]).toMatchObject({ name: "Vendas", status: "working", current: "Qualificando lead da Acme Corp", queue: 3, openTasks: 3 });
    expect(map.nodes[0]?.position).toBeUndefined();

    const edges = map.edges.map((e) => `${e.from}>${e.to}:${e.count}:${e.active}`).sort();
    expect(edges).toEqual(["atendimento>operacoes:1:true", "conteudo>vendas:1:false", "vendas>operacoes:1:true"]);
    expect(map.interactions[0]).toMatchObject({ from: "vendas", to: "operacoes", taskTitle: "Betaworks" });
  });

  it("um novo handoff pela API aparece no mapa e soma na conexão", async () => {
    const res = await send("POST", "/api/tasks/t1/handoff", { to: "operacoes", context: "Lead pronto para proposta" });
    expect(res.status).toBe(200);
    const map = await getMap();
    expect(map.edges.find((e) => e.from === "vendas" && e.to === "operacoes")).toMatchObject({ count: 2, active: true });
    expect(map.interactions[0]).toMatchObject({ from: "vendas", to: "operacoes", taskTitle: "Acme Corp", context: "Lead pronto para proposta" });
  });

  it("salva posições e devolve nas leituras seguintes", async () => {
    const res = await send("PUT", "/api/map/positions", { positions: { vendas: { x: 120.5, y: -40 } } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ vendas: { x: 120.5, y: -40 } });
    await send("PUT", "/api/map/positions", { positions: { operacoes: { x: 1, y: 2 } } });
    const map = await getMap();
    expect(map.nodes.find((n) => n.agentId === "vendas")?.position).toEqual({ x: 120.5, y: -40 });
    expect(map.nodes.find((n) => n.agentId === "operacoes")?.position).toEqual({ x: 1, y: 2 });
  });

  it("valida o corpo: 400 para formato errado, 422 para agente ou coordenada inválidos", async () => {
    expect((await send("PUT", "/api/map/positions", { positions: { vendas: { x: "a", y: 0 } } })).status).toBe(400);
    expect((await send("PUT", "/api/map/positions", [])).status).toBe(400);
    expect((await send("PUT", "/api/map/positions", {})).status).toBe(400);
    expect((await send("PUT", "/api/map/positions", { positions: {} })).status).toBe(422);
    expect((await send("PUT", "/api/map/positions", { positions: { ninguem: { x: 0, y: 0 } } })).status).toBe(422);
    expect((await send("PUT", "/api/map/positions", { positions: { vendas: { x: 1e9, y: 0 } } })).status).toBe(422);
  });
});
