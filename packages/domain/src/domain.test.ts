import { describe, expect, it } from "vitest";
import {
  createAgent,
  decide,
  DomainError,
  EMPTY_WORKLOAD,
  handoffTask,
  InMemoryActivityRepository,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryAuditRepository,
  InMemoryTaskRepository,
  InMemoryWorkloadRepository,
  makeUseCases,
  moveToStage,
  urgency,
  type Task,
} from "./index.ts";

const vendas = createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "claude-sonnet" });
const atendimento = createAgent({ id: "a2", name: "Atendimento", role: "atendimento", model: "ollama/llama3" });
const task: Task = { id: "t1", title: "Proposta ACME", ownerId: vendas.id, stage: "proposta", status: "in_progress", handoffs: [] };

describe("Agent", () => {
  it("aplica permissões padrão e começa ocioso", () => {
    expect(vendas.status).toBe("idle");
    expect(vendas.permissions.spend_money).toBe("blocked");
  });
  it("rejeita nome curto", () => {
    expect(() => createAgent({ id: "x", name: "a", role: "vendas", model: "m" })).toThrow(DomainError);
  });
});

describe("handoff", () => {
  it("transfere o dono e registra o contexto", () => {
    const out = handoffTask(task, vendas, atendimento, "Cliente aceitou, agendar onboarding");
    expect(out.ownerId).toBe(atendimento.id);
    expect(out.handoffs).toHaveLength(1);
  });
  it("exige contexto", () => {
    expect(() => handoffTask(task, vendas, atendimento, "ok")).toThrow(/contexto/);
  });
  it("bloqueia agente sem permissão", () => {
    const locked = createAgent({ id: "a3", name: "Travado", role: "vendas", model: "m", permissions: { handoff: "blocked" } });
    expect(() => handoffTask({ ...task, ownerId: locked.id }, locked, atendimento, "contexto suficiente")).toThrow(/permissão/);
  });
});

describe("fluxo", () => {
  it("não pula etapas", () => {
    expect(() => moveToStage(task, "lead")).toThrow(DomainError);
    expect(moveToStage(task, "contrato").stage).toBe("contrato");
  });
});

describe("approval", () => {
  const base = { id: "ap1", agentId: vendas.id, action: "Enviar proposta", reasoning: "r", impact: "i", state: "pending" as const };
  it("cresce a urgência com o tempo", () => {
    const now = new Date("2026-01-01T12:20:00Z");
    expect(urgency({ ...base, requestedAt: new Date("2026-01-01T12:18:00Z") }, now)).toBe("low");
    expect(urgency({ ...base, requestedAt: new Date("2026-01-01T12:00:00Z") }, now)).toBe("high");
  });
  it("não decide duas vezes", () => {
    const done = decide({ ...base, requestedAt: new Date() }, "approved");
    expect(() => decide(done, "rejected")).toThrow(DomainError);
  });
});

describe("use cases", () => {
  function setup() {
    const activity = new InMemoryActivityRepository();
    const audit = new InMemoryAuditRepository();
    const workload = new InMemoryWorkloadRepository();
    const tasks = new InMemoryTaskRepository([task]);
    const uc = makeUseCases({
      agents: new InMemoryAgentRepository([vendas, atendimento]),
      tasks,
      approvals: new InMemoryApprovalRepository(),
      activity,
      audit,
      workload,
      newId: () => "id-fixo",
    });
    return { uc, activity, audit, workload, tasks };
  }

  it("faz handoff via repositórios e registra no feed", async () => {
    const { uc, activity } = setup();
    const out = await uc.handoff("t1", "a2", "Contrato assinado, iniciar onboarding");
    expect(out.ownerId).toBe("a2");
    const [item] = await activity.recent();
    expect(item).toMatchObject({ id: "id-fixo", agentId: "a1", text: "Contrato assinado, iniciar onboarding → Atendimento" });
  });

  it("move a tarefa uma etapa e persiste", async () => {
    const { uc, tasks } = setup();
    await uc.moveTask("t1", "contrato");
    expect((await tasks.get("t1"))?.stage).toBe("contrato");
  });

  it("rejeita etapa inexistente ou salto de etapa", async () => {
    const { uc } = setup();
    await expect(uc.moveTask("t1", "nada")).rejects.toThrow(DomainError);
    await expect(uc.moveTask("t1", "lead")).rejects.toThrow(DomainError);
  });

  it("registra agente com carga vazia", async () => {
    const { uc, workload } = setup();
    await uc.registerAgent({ id: "a9", name: "Novo", role: "operacoes", model: "m" });
    expect((await workload.all()).a9).toEqual(EMPTY_WORKLOAD);
  });
});
