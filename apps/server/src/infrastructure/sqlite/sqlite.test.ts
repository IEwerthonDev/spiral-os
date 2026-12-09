import { AgentId, createAgent, handoffTask, type Task } from "@spiral/domain";
import { describe, expect, it } from "vitest";
import { seedIfEmpty } from "../../seed.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase, resolveDbPath } from "./index.ts";

const setup = () => createSqliteRepositories(openDatabase(IN_MEMORY));
const vendas = createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "m", permissions: { spend_money: "approval" } });
const atendimento = createAgent({ id: "a2", name: "Atendimento", role: "atendimento", model: "m" });

describe("SqliteAgentRepository", () => {
  it("salva, lê (com permissões e datas) e atualiza sem duplicar", async () => {
    const { agents } = setup();
    await agents.save(vendas);
    await agents.save({ ...vendas, status: "working" });
    const [read] = await agents.list();
    expect(await agents.list()).toHaveLength(1);
    expect(read).toEqual({ ...vendas, status: "working" });
    expect(read?.lastActivityAt).toBeInstanceOf(Date);
  });

  it("remove", async () => {
    const { agents } = setup();
    await agents.save(vendas);
    await agents.remove(vendas.id);
    expect(await agents.get(vendas.id)).toBeUndefined();
  });
});

describe("SqliteTaskRepository", () => {
  it("persiste handoffs como JSON e revive as datas", async () => {
    const { tasks } = setup();
    const task: Task = { id: "t1", title: "Acme", ownerId: vendas.id, stage: "lead", status: "todo", handoffs: [] };
    const moved = handoffTask(task, vendas, atendimento, "Contexto suficiente aqui", new Date("2026-01-01T10:00:00Z"));
    await tasks.save(moved);
    const read = await tasks.get("t1");
    expect(read).toEqual(moved);
    expect(read?.handoffs[0]?.at).toBeInstanceOf(Date);
    expect(await tasks.byOwner(AgentId("a2"))).toHaveLength(1);
    expect(await tasks.byOwner(AgentId("a1"))).toHaveLength(0);
  });
});

describe("SqliteApprovalRepository", () => {
  it("lista só as pendentes", async () => {
    const { approvals } = setup();
    const base = { agentId: vendas.id, action: "a", reasoning: "r", impact: "i", requestedAt: new Date() };
    await approvals.save({ ...base, id: "p", state: "pending" });
    await approvals.save({ ...base, id: "d", state: "approved" });
    expect((await approvals.pending()).map((a) => a.id)).toEqual(["p"]);
    expect((await approvals.get("d"))?.state).toBe("approved");
  });
});

describe("activity e workload", () => {
  it("feed vem do mais recente para o mais antigo", async () => {
    const { activity } = setup();
    await activity.add({ id: "old", agentId: vendas.id, text: "x", at: new Date("2026-01-01") });
    await activity.add({ id: "new", agentId: vendas.id, text: "y", at: new Date("2026-02-01") });
    expect((await activity.recent()).map((a) => a.id)).toEqual(["new", "old"]);
    expect(await activity.recent(1)).toHaveLength(1);
  });

  it("workload omite campos opcionais vazios", async () => {
    const { workload } = setup();
    const startedAt = new Date("2026-01-01T00:00:00Z");
    await workload.save(vendas.id, { current: "c", startedAt, queue: 2, progress: 0.5 });
    await workload.save(atendimento.id, { queue: 0, progress: 0 });
    expect(await workload.all()).toEqual({ a1: { current: "c", startedAt, queue: 2, progress: 0.5 }, a2: { queue: 0, progress: 0 } });
  });
});

describe("seed e configuração", () => {
  it("semeia só quando o banco está vazio", async () => {
    const repos = setup();
    expect(await seedIfEmpty(repos)).toBe(true);
    expect(await seedIfEmpty(repos)).toBe(false);
    expect(await repos.agents.list()).toHaveLength(4);
    expect(await repos.tasks.list()).toHaveLength(8);
  });

  it("usa SPIRAL_DB ou ~/.spiral-os/spiral.db", () => {
    expect(resolveDbPath({ SPIRAL_DB: "/tmp/x.db" })).toBe("/tmp/x.db");
    expect(resolveDbPath({})).toMatch(/\.spiral-os[\\/]spiral\.db$/);
  });
});
