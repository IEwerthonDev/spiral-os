import { describe, expect, it } from "vitest";
import {
  AgentId,
  buildAgentMap,
  createAgent,
  DomainError,
  InMemoryActivityRepository,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryAuditRepository,
  InMemoryMapPositionRepository,
  InMemoryTaskRepository,
  InMemoryWorkloadRepository,
  makeMapUseCases,
  makeUseCases,
  MAP_ACTIVE_WINDOW_MS,
  type AuditEvent,
  type Task,
} from "./index.ts";

const NOW = new Date("2026-03-01T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

const vendas = createAgent({ id: "vendas", name: "Vendas", role: "vendas", model: "m", now: NOW });
const ops = createAgent({ id: "ops", name: "Operações", role: "operacoes", model: "m", now: NOW });
const atend = createAgent({ id: "atend", name: "Atendimento", role: "atendimento", model: "m", now: NOW });
const agents = [vendas, ops, atend];

const task = (id: string, owner: string, handoffs: Task["handoffs"] = [], status: Task["status"] = "in_progress"): Task => ({
  id, title: `Tarefa ${id}`, ownerId: AgentId(owner), stage: "lead", status, handoffs,
});
const handoff = (from: string, to: string, at: Date) => ({ from: AgentId(from), to: AgentId(to), context: "contexto suficiente", at });
const auditHandoff = (id: string, from: string, to: string | undefined, at: Date): AuditEvent => ({
  id, agentId: AgentId(from), kind: "handoff", summary: "Handoff", reasoning: "motivo do handoff", at, ...(to ? { targetId: AgentId(to) } : {}),
});

const build = (tasks: Task[], auditHandoffs: AuditEvent[] = [], positions = {}) =>
  buildAgentMap({ agents, workload: { vendas: { current: "Lead Acme", queue: 2, progress: 0.4 } }, tasks, auditHandoffs, positions, now: NOW });

describe("buildAgentMap", () => {
  it("sem handoffs: nós com carga e nenhuma aresta", () => {
    const map = build([task("t1", "vendas"), task("t2", "vendas", [], "done")]);
    expect(map.edges).toEqual([]);
    expect(map.interactions).toEqual([]);
    expect(map.nodes.map((n) => n.agentId)).toEqual(["vendas", "ops", "atend"]);
    expect(map.nodes[0]).toMatchObject({ current: "Lead Acme", queue: 2, progress: 0.4, openTasks: 1, status: "idle" });
    expect(map.nodes[1]).toMatchObject({ queue: 0, progress: 0, openTasks: 0 });
    expect(map.nodes[1]?.current).toBeUndefined();
  });

  it("agrega handoffs das tarefas por par dirigido, com contagem e último momento", () => {
    const map = build([
      task("t1", "ops", [handoff("vendas", "ops", minutesAgo(90)), handoff("vendas", "ops", minutesAgo(5))]),
      task("t2", "vendas", [handoff("ops", "vendas", minutesAgo(200))]),
    ]);
    expect(map.edges).toHaveLength(2);
    expect(map.edges[0]).toMatchObject({ from: "vendas", to: "ops", count: 2, active: true });
    expect(map.edges[0]?.lastAt).toEqual(minutesAgo(5));
    expect(map.edges[1]).toMatchObject({ from: "ops", to: "vendas", count: 1, active: false });
    expect(map.interactions.map((i) => i.taskTitle)).toEqual(["Tarefa t1", "Tarefa t1", "Tarefa t2"]);
  });

  it("a conexão só fica ativa dentro da janela recente", () => {
    const edge = (min: number) => build([task("t", "ops", [handoff("vendas", "ops", minutesAgo(min))])]).edges[0];
    expect(edge(MAP_ACTIVE_WINDOW_MS / 60_000)?.active).toBe(true);
    expect(edge(MAP_ACTIVE_WINDOW_MS / 60_000 + 1)?.active).toBe(false);
  });

  it("usa os eventos de handoff do audit log e não conta duas vezes o que já está na tarefa", () => {
    const at = minutesAgo(10);
    const map = build(
      [task("t1", "ops", [handoff("vendas", "ops", at)])],
      [
        auditHandoff("e1", "vendas", "ops", new Date(at.getTime() + 300)), // mesmo handoff, registrado milissegundos depois
        auditHandoff("e2", "atend", "ops", minutesAgo(60)), // só existe no audit
        auditHandoff("e3", "atend", undefined, minutesAgo(61)), // sem destino: não vira aresta
      ],
    );
    expect(map.edges.map((e) => `${e.from}>${e.to}:${e.count}`)).toEqual(["vendas>ops:1", "atend>ops:1"]);
    expect(map.interactions.find((i) => i.id === "e2")).toMatchObject({ context: "motivo do handoff" });
  });

  it("ignora conexões com agentes que não existem mais e handoffs para si mesmo", () => {
    const map = build([task("t1", "ops", [handoff("fantasma", "ops", minutesAgo(1)), handoff("ops", "ops", minutesAgo(2))])]);
    expect(map.edges).toEqual([]);
  });

  it("devolve a posição salva só dos nós que têm uma", () => {
    const map = build([], [], { ops: { x: 10, y: -20 } });
    expect(map.nodes.find((n) => n.agentId === "ops")?.position).toEqual({ x: 10, y: -20 });
    expect(map.nodes.find((n) => n.agentId === "vendas")?.position).toBeUndefined();
  });
});

function setup() {
  const tasks = new InMemoryTaskRepository([task("t1", "vendas")]);
  const audit = new InMemoryAuditRepository();
  const base = {
    agents: new InMemoryAgentRepository(agents),
    tasks,
    approvals: new InMemoryApprovalRepository(),
    activity: new InMemoryActivityRepository(),
    workload: new InMemoryWorkloadRepository(),
    audit,
  };
  let n = 0;
  const useCases = makeUseCases({ ...base, newId: () => `id-${++n}`, now: () => NOW });
  const map = makeMapUseCases({ ...base, mapPositions: new InMemoryMapPositionRepository(), now: () => NOW });
  return { useCases, map };
}

describe("makeMapUseCases", () => {
  it("um handoff feito pelo caso de uso vira uma única conexão ativa", async () => {
    const { useCases, map } = setup();
    await useCases.handoff("t1", "ops", "Lead qualificado, iniciar proposta");
    const result = await map.getMap();
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0]).toMatchObject({ from: "vendas", to: "ops", count: 1, active: true });
  });

  it("salva posições, mescla com as anteriores e valida", async () => {
    const { map } = setup();
    await map.savePositions({ vendas: { x: 1, y: 2 } });
    const saved = await map.savePositions({ ops: { x: 3, y: 4 } });
    expect(saved).toEqual({ vendas: { x: 1, y: 2 }, ops: { x: 3, y: 4 } });
    expect((await map.getMap()).nodes[0]?.position).toEqual({ x: 1, y: 2 });

    await expect(map.savePositions({})).rejects.toThrow(DomainError);
    await expect(map.savePositions({ nada: { x: 0, y: 0 } })).rejects.toThrow("Agente não encontrado");
    await expect(map.savePositions({ vendas: { x: Number.NaN, y: 0 } })).rejects.toThrow("fora do mapa");
    await expect(map.savePositions({ vendas: { x: 0, y: 99_999 } })).rejects.toThrow("fora do mapa");
  });
});
