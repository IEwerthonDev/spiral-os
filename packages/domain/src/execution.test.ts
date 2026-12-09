import { describe, expect, it } from "vitest";
import {
  AgentId,
  createAgent,
  DomainError,
  InMemoryActivityRepository,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryAuditRepository,
  InMemoryTaskRepository,
  InMemoryWorkloadRepository,
  makeUseCases,
  ModelRegistry,
  type CompletionRequest,
  type ModelProvider,
} from "./index.ts";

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

function setup() {
  const provider = new FakeProvider();
  const agents = new InMemoryAgentRepository([
    createAgent({
      id: "a1",
      name: "Vendas",
      role: "vendas",
      model: "ollama/llama3.2",
      permissions: { send_email: "approval", edit_crm: "autonomous", spend_money: "blocked" },
    }),
  ]);
  const approvals = new InMemoryApprovalRepository();
  const audit = new InMemoryAuditRepository();
  const useCases = makeUseCases({
    agents,
    approvals,
    tasks: new InMemoryTaskRepository(),
    activity: new InMemoryActivityRepository(),
    audit,
    workload: new InMemoryWorkloadRepository(),
    models: new ModelRegistry([provider]),
    newId: () => "ap-new",
  });
  return { provider, approvals, audit, useCases };
}

describe("execução de agente respeitando permissões", () => {
  it("sem ação apenas gera texto", async () => {
    const { useCases, provider } = setup();
    const out = await useCases.runAgent("a1", "oi");
    expect(out).toMatchObject({ status: "completed", result: { text: "feito: oi" } });
    expect(provider.calls).toBe(1);
  });

  it("autonomous executa", async () => {
    const { useCases } = setup();
    expect((await useCases.runAgent("a1", "atualizar lead", "edit_crm")).status).toBe("completed");
  });

  it("blocked recusa sem chamar o modelo", async () => {
    const { useCases, provider } = setup();
    await expect(useCases.runAgent("a1", "pagar", "spend_money")).rejects.toBeInstanceOf(DomainError);
    expect(provider.calls).toBe(0);
  });

  it("approval cria aprovação pendente e não executa", async () => {
    const { useCases, provider, approvals } = setup();
    const out = await useCases.runAgent("a1", "enviar proposta ao cliente", "send_email");
    expect(out.status).toBe("approval_required");
    expect(provider.calls).toBe(0);
    const [pending] = await approvals.pending();
    expect(pending).toMatchObject({
      id: "ap-new",
      agentId: "a1",
      impact: "Enviar e-mail",
      state: "pending",
      run: { input: "enviar proposta ao cliente", capability: "send_email" },
    });
    expect(pending?.reasoning).toBe("enviar proposta ao cliente");
  });

  it("aprovar executa o run guardado e salva o resultado", async () => {
    const { useCases, provider } = setup();
    await useCases.runAgent("a1", "enviar proposta", "send_email");
    const decided = await useCases.decideApproval("ap-new", "approved");
    expect(provider.calls).toBe(1);
    expect(decided.state).toBe("approved");
    expect(decided.run?.result?.text).toBe("feito: enviar proposta");
    expect((await useCases.getApproval("ap-new")).run?.result?.text).toBe("feito: enviar proposta");
    await expect(useCases.decideApproval("ap-new", "approved")).rejects.toBeInstanceOf(DomainError);
    expect(provider.calls).toBe(1);
  });

  it("rejeitar descarta sem executar", async () => {
    const { useCases, provider } = setup();
    await useCases.runAgent("a1", "enviar proposta", "send_email");
    const decided = await useCases.decideApproval("ap-new", "rejected");
    expect(decided.state).toBe("rejected");
    expect(decided.run?.result).toBeUndefined();
    expect(provider.calls).toBe(0);
  });

  it("falha do modelo ao aprovar fica registrada no run", async () => {
    const failing = makeUseCases({
      agents: new InMemoryAgentRepository([createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "openai/gpt-4.1" })]),
      approvals: new InMemoryApprovalRepository([
        { id: "x", agentId: AgentId("a1"), action: "a", reasoning: "r", impact: "i", requestedAt: new Date(), state: "pending", run: { input: "oi", capability: "send_email" } },
      ]),
      tasks: new InMemoryTaskRepository(),
      activity: new InMemoryActivityRepository(),
      audit: new InMemoryAuditRepository(),
      workload: new InMemoryWorkloadRepository(),
      models: new ModelRegistry([]),
    });
    const decided = await failing.decideApproval("x", "approved");
    expect(decided.state).toBe("approved");
    expect(decided.run?.error).toContain("openai");
  });
});
