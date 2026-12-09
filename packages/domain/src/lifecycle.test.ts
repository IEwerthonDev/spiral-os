import { describe, expect, it } from "vitest";
import {
  AgentId,
  CAPABILITIES,
  changedAgentFields,
  createAgent,
  DEFAULT_TEAM_MODEL,
  DomainError,
  getTeamTemplate,
  InMemoryActivityRepository,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryAuditRepository,
  InMemoryMapPositionRepository,
  InMemoryTaskRepository,
  InMemoryWorkloadRepository,
  makeUseCases,
  TEAM_TEMPLATES,
  updateAgent,
  type Approval,
  type Task,
} from "./index.ts";

const task = (id: string, owner: string, status: Task["status"] = "in_progress"): Task => ({
  id,
  title: `Tarefa ${id}`,
  ownerId: AgentId(owner),
  stage: "lead",
  status,
  handoffs: [],
});

function setup(tasks: Task[] = [], approvals: Approval[] = []) {
  const repos = {
    agents: new InMemoryAgentRepository([
      createAgent({ id: "vendas", name: "Vendas", role: "vendas", model: "ollama/llama3.2" }),
      createAgent({ id: "atendimento", name: "Atendimento", role: "atendimento", model: "ollama/llama3.2" }),
    ]),
    tasks: new InMemoryTaskRepository(tasks),
    approvals: new InMemoryApprovalRepository(approvals),
    activity: new InMemoryActivityRepository(),
    workload: new InMemoryWorkloadRepository(),
    audit: new InMemoryAuditRepository(),
    mapPositions: new InMemoryMapPositionRepository(),
  };
  let n = 0;
  const useCases = makeUseCases({ ...repos, newId: () => `id-${String(++n).padStart(3, "0")}` });
  return { ...repos, useCases };
}

const auditKinds = async (audit: InMemoryAuditRepository) => (await audit.list()).items.map((e) => e.kind).reverse();

describe("modelos de time", () => {
  it("define os quatro modelos, com permissões completas e ids únicos", () => {
    expect(TEAM_TEMPLATES.map((t) => t.id)).toEqual(["agencia", "freelancer", "ecommerce", "zero"]);
    expect(getTeamTemplate("agencia").agents.map((a) => a.role)).toEqual(["vendas", "atendimento", "conteudo", "operacoes"]);
    expect(getTeamTemplate("freelancer").agents.map((a) => a.role)).toEqual(["vendas", "conteudo"]);
    expect(getTeamTemplate("ecommerce").agents.map((a) => a.role)).toEqual(["atendimento", "operacoes", "conteudo"]);
    expect(getTeamTemplate("zero").agents).toEqual([]);
    for (const template of TEAM_TEMPLATES) {
      expect(new Set(template.agents.map((a) => a.id)).size).toBe(template.agents.length);
      for (const agent of template.agents) {
        expect(agent.instructions.length).toBeGreaterThan(20);
        expect(Object.keys(agent.permissions).sort()).toEqual([...CAPABILITIES].sort());
        expect(agent.permissions.spend_money).not.toBe("autonomous");
      }
    }
  });

  it("recusa modelo desconhecido", () => {
    expect(() => getTeamTemplate("nada")).toThrow(DomainError);
  });

  it("applyTeamTemplate cria os agentes com o modelo padrão e registra no audit", async () => {
    const s = setup();
    const out = await s.useCases.applyTeamTemplate("zero");
    expect(out.created).toEqual([]);

    const fresh = setup();
    await fresh.agents.remove(AgentId("vendas"));
    await fresh.agents.remove(AgentId("atendimento"));
    const result = await fresh.useCases.applyTeamTemplate("freelancer");
    expect(result.created.map((a) => a.id)).toEqual(["vendas", "conteudo"]);
    expect(result.created.every((a) => a.model === DEFAULT_TEAM_MODEL)).toBe(true);
    expect(result.created[0]?.permissions.send_email).toBe("approval");
    expect(await auditKinds(fresh.audit)).toEqual(["agent_created", "agent_created"]);
  });

  it("usa o modelo informado e mantém quem já existe (refazer só completa o time)", async () => {
    const s = setup();
    const result = await s.useCases.applyTeamTemplate("agencia", { model: "openai/gpt-4.1" });
    expect(result.skipped).toEqual(["vendas", "atendimento"]);
    expect(result.created.map((a) => a.id)).toEqual(["conteudo", "operacoes"]);
    expect(result.created.every((a) => a.model === "openai/gpt-4.1")).toBe(true);
    expect((await s.agents.get(AgentId("vendas")))?.model).toBe("ollama/llama3.2");
    expect(await s.agents.list()).toHaveLength(4);
  });
});

describe("updateAgent", () => {
  const base = createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "ollama/llama3.2", instructions: "Antiga" });

  it("muda só o que foi enviado e preserva id e status", () => {
    const out = updateAgent(base, { name: "  Comercial ", permissions: { spend_money: "approval" } });
    expect(out).toMatchObject({ id: "a1", name: "Comercial", role: "vendas", status: "idle", instructions: "Antiga" });
    expect(out.permissions.spend_money).toBe("approval");
    expect(out.permissions.send_email).toBe(base.permissions.send_email);
    expect(changedAgentFields(base, out)).toEqual(["nome", "permissões"]);
  });

  it("aplica as mesmas validações da criação", () => {
    expect(() => updateAgent(base, { name: "a" })).toThrow(/2 caracteres/);
    expect(() => updateAgent(base, { model: "  " })).toThrow(/Modelo/);
    expect(() => updateAgent(base, { role: "mago" as never })).toThrow(/Papel inválido/);
  });

  it("caso de uso salva e registra agent_updated; sem mudança não registra", async () => {
    const s = setup();
    const updated = await s.useCases.updateAgent("vendas", { role: "operacoes", instructions: "Nova instrução" });
    expect(updated).toMatchObject({ role: "operacoes", instructions: "Nova instrução" });
    expect((await s.agents.get(AgentId("vendas")))?.role).toBe("operacoes");
    const [event] = (await s.audit.list()).items;
    expect(event).toMatchObject({ kind: "agent_updated", agentId: "vendas" });
    expect(event?.summary).toContain("papel, instruções");

    await s.useCases.updateAgent("vendas", { role: "operacoes" });
    expect(await auditKinds(s.audit)).toEqual(["agent_updated"]);
    await expect(s.useCases.updateAgent("fantasma", { name: "Fantasma" })).rejects.toThrow(/não encontrado/);
  });
});

describe("deleteAgent", () => {
  const pending: Approval = {
    id: "ap1",
    agentId: AgentId("vendas"),
    action: "Enviar proposta",
    reasoning: "r",
    impact: "i",
    requestedAt: new Date("2026-01-01T12:00:00Z"),
    state: "pending",
  };

  it("exige destino quando há tarefas abertas e não apaga nada", async () => {
    const s = setup([task("t1", "vendas"), task("t2", "vendas", "done")]);
    await expect(s.useCases.deleteAgent("vendas")).rejects.toThrow(/1 tarefa aberta/);
    await expect(s.useCases.deleteAgent("vendas", { reassignTo: "vendas" })).rejects.toThrow(/outro/);
    await expect(s.useCases.deleteAgent("vendas", { reassignTo: "fantasma" })).rejects.toThrow(/não encontrado/);
    expect(await s.agents.get(AgentId("vendas"))).toBeDefined();
    expect(await s.tasks.list()).toHaveLength(2);
    expect(await auditKinds(s.audit)).toEqual([]);
  });

  it("reatribui as tarefas como handoff + audit, rejeita aprovações pendentes e limpa o agente", async () => {
    const s = setup([task("t1", "vendas"), task("t2", "vendas", "awaiting_approval"), task("t3", "vendas", "done"), task("t4", "atendimento")], [pending]);
    await s.mapPositions.save({ vendas: { x: 1, y: 2 }, atendimento: { x: 3, y: 4 } });
    await s.workload.save(AgentId("vendas"), { queue: 2, progress: 0.5 });

    const out = await s.useCases.deleteAgent("vendas", { reassignTo: "atendimento" });
    expect(out).toMatchObject({ reassignedTasks: 2, movedDoneTasks: 1, removedDoneTasks: 0, rejectedApprovals: 1 });

    expect(await s.agents.get(AgentId("vendas"))).toBeUndefined();
    expect(Object.keys(await s.workload.all())).not.toContain("vendas");
    expect(Object.keys(await s.mapPositions.all())).toEqual(["atendimento"]);
    expect(await s.approvals.pending()).toEqual([]);

    const t1 = await s.tasks.get("t1");
    expect(t1).toMatchObject({ ownerId: "atendimento", status: "todo" });
    expect(t1?.handoffs).toHaveLength(1);
    expect(t1?.handoffs[0]).toMatchObject({ from: "vendas", to: "atendimento" });
    expect(t1?.handoffs[0]?.context).toContain("Vendas foi excluído");
    expect(await s.tasks.get("t3")).toMatchObject({ ownerId: "atendimento", status: "done" });
    expect((await s.tasks.get("t4"))?.handoffs).toEqual([]);

    const events = (await s.audit.list()).items.reverse();
    expect(events.map((e) => e.kind)).toEqual(["handoff", "handoff", "approval_decided", "agent_deleted"]);
    expect(events[0]).toMatchObject({ agentId: "vendas", targetId: "atendimento" });
    expect(events[3]).toMatchObject({ agentId: "vendas", targetId: "atendimento" });
    expect(events[3]?.summary).toContain("excluído");
  });

  it("sem tarefas abertas dispensa destino e remove as concluídas", async () => {
    const s = setup([task("t1", "vendas", "done"), task("t2", "atendimento")]);
    const out = await s.useCases.deleteAgent("vendas");
    expect(out).toMatchObject({ reassignedTasks: 0, removedDoneTasks: 1, movedDoneTasks: 0 });
    expect((await s.tasks.list()).map((t) => t.id)).toEqual(["t2"]);
    expect(await auditKinds(s.audit)).toEqual(["agent_deleted"]);
  });

  it("a reatribuição não depende da permissão de handoff do agente excluído", async () => {
    const s = setup([task("t1", "vendas")]);
    await s.useCases.updateAgent("vendas", { permissions: { handoff: "blocked" } });
    await expect(s.useCases.deleteAgent("vendas", { reassignTo: "atendimento" })).resolves.toMatchObject({ reassignedTasks: 1 });
  });
});
