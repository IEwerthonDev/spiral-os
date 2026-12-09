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
  ModelProviderError,
  ModelRegistry,
  type AuditEvent,
  type CompletionRequest,
  type ModelProvider,
  type Task,
} from "./index.ts";

class FakeProvider implements ModelProvider {
  readonly id = "ollama";
  fail = false;
  async listModels() {
    return ["llama3.2"];
  }
  async complete(req: CompletionRequest) {
    if (this.fail) throw new ModelProviderError("ollama", "fora do ar");
    return { text: `feito: ${req.messages[0]?.content ?? ""}`, usage: { inputTokens: 10, outputTokens: 5 } };
  }
}

const task: Task = { id: "t1", title: "Proposta ACME", ownerId: AgentId("a1"), stage: "proposta", status: "in_progress", handoffs: [] };

function setup() {
  const provider = new FakeProvider();
  const audit = new InMemoryAuditRepository();
  let n = 0;
  const useCases = makeUseCases({
    agents: new InMemoryAgentRepository([
      createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "ollama/llama3.2", permissions: { send_email: "approval" } }),
      createAgent({ id: "a2", name: "Atendimento", role: "atendimento", model: "ollama/llama3.2" }),
    ]),
    tasks: new InMemoryTaskRepository([task]),
    approvals: new InMemoryApprovalRepository(),
    activity: new InMemoryActivityRepository(),
    workload: new InMemoryWorkloadRepository(),
    audit,
    models: new ModelRegistry([provider]),
    newId: () => `id-${String(++n).padStart(3, "0")}`,
    now: () => new Date(Date.UTC(2026, 0, 1, 12, 0, n)),
  });
  return { provider, audit, useCases };
}

const kinds = async (audit: InMemoryAuditRepository) => (await audit.list()).items.map((e) => e.kind).reverse();

describe("casos de uso registram no audit log", () => {
  it("registerAgent, handoff e moveTask", async () => {
    const { useCases, audit } = setup();
    await useCases.registerAgent({ id: "a9", name: "Novo", role: "operacoes", model: "ollama/x" });
    await useCases.handoff("t1", "a2", "Cliente aceitou, iniciar onboarding");
    await useCases.moveTask("t1", "contrato");
    const events = (await audit.list()).items.reverse();
    expect(events.map((e) => e.kind)).toEqual(["agent_created", "handoff", "stage_moved"]);
    expect(events[0]).toMatchObject({ agentId: "a9", detail: { model: "ollama/x" } });
    expect(events[1]).toMatchObject({ agentId: "a1", reasoning: "Cliente aceitou, iniciar onboarding" });
    expect(events[1]?.summary).toContain("Atendimento");
    expect(events[2]?.summary).toContain("contrato");
  });

  it("run guarda modelo, tokens, entrada e saída", async () => {
    const { useCases, audit } = setup();
    await useCases.runAgent("a2", "resumir ticket");
    const [event] = (await audit.list()).items;
    expect(event).toMatchObject({
      kind: "run",
      agentId: "a2",
      detail: { model: "ollama/llama3.2", inputTokens: 10, outputTokens: 5, input: "resumir ticket", output: "feito: resumir ticket" },
    });
    expect(event?.detail?.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("fluxo de aprovação: pedido, decisão e execução", async () => {
    const { useCases, audit } = setup();
    const out = await useCases.runAgent("a1", "enviar proposta", "send_email");
    if (out.status !== "approval_required") throw new Error("esperava aprovação");
    await useCases.decideApproval(out.approval.id, "approved");
    expect(await kinds(audit)).toEqual(["approval_requested", "approval_decided", "run"]);
  });

  it("rejeitar registra a decisão sem run", async () => {
    const { useCases, audit } = setup();
    const out = await useCases.runAgent("a1", "enviar proposta", "send_email");
    if (out.status !== "approval_required") throw new Error("esperava aprovação");
    await useCases.decideApproval(out.approval.id, "rejected");
    expect(await kinds(audit)).toEqual(["approval_requested", "approval_decided"]);
  });

  it("falha do provedor vira evento de erro; recusa de regra não", async () => {
    const { useCases, audit, provider } = setup();
    provider.fail = true;
    await expect(useCases.runAgent("a2", "oi")).rejects.toBeInstanceOf(ModelProviderError);
    await expect(useCases.runAgent("a2", "   ")).rejects.toBeInstanceOf(DomainError);
    const events = (await audit.list()).items;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "error", reasoning: "[ollama] fora do ar" });
  });

  it("falha ao executar pedido aprovado registra erro", async () => {
    const { useCases, audit, provider } = setup();
    const out = await useCases.runAgent("a1", "enviar proposta", "send_email");
    if (out.status !== "approval_required") throw new Error("esperava aprovação");
    provider.fail = true;
    await useCases.decideApproval(out.approval.id, "approved");
    expect(await kinds(audit)).toEqual(["approval_requested", "approval_decided", "error"]);
  });
});

describe("AuditRepository (em memória)", () => {
  const event = (i: number, over: Partial<AuditEvent> = {}): AuditEvent => ({
    id: `e${String(i).padStart(2, "0")}`,
    agentId: AgentId("a1"),
    kind: "run",
    summary: `evento ${i}`,
    at: new Date(Date.UTC(2026, 0, 1, 10, i)),
    ...over,
  });

  async function filled() {
    const repo = new InMemoryAuditRepository();
    for (let i = 0; i < 7; i++) await repo.append(event(i, i % 2 ? { agentId: AgentId("a2"), kind: "handoff" } : {}));
    return repo;
  }

  it("ordena do mais recente para o mais antigo", async () => {
    const { items } = await (await filled()).list();
    expect(items.map((e) => e.id)).toEqual(["e06", "e05", "e04", "e03", "e02", "e01", "e00"]);
  });

  it("filtra por agente, tipo e intervalo", async () => {
    const repo = await filled();
    expect((await repo.list({ agentId: AgentId("a2") })).items.map((e) => e.id)).toEqual(["e05", "e03", "e01"]);
    expect((await repo.list({ kind: "run" })).items).toHaveLength(4);
    const range = await repo.list({ from: new Date(Date.UTC(2026, 0, 1, 10, 2)), to: new Date(Date.UTC(2026, 0, 1, 10, 5)) });
    expect(range.items.map((e) => e.id)).toEqual(["e04", "e03", "e02"]);
  });

  it("pagina por cursor sem repetir nem pular", async () => {
    const repo = await filled();
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await repo.list({ limit: 3, ...(cursor ? { cursor } : {}) });
      seen.push(...page.items.map((e) => e.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(["e06", "e05", "e04", "e03", "e02", "e01", "e00"]);
  });

  it("desempata eventos no mesmo instante pelo id e rejeita cursor inválido", async () => {
    const repo = new InMemoryAuditRepository();
    const at = new Date(Date.UTC(2026, 0, 1));
    for (const id of ["a", "b", "c"]) await repo.append(event(0, { id, at }));
    const first = await repo.list({ limit: 2 });
    expect(first.items.map((e) => e.id)).toEqual(["c", "b"]);
    expect((await repo.list({ limit: 2, cursor: first.nextCursor ?? "" })).items.map((e) => e.id)).toEqual(["a"]);
    await expect(repo.list({ cursor: "lixo" })).rejects.toBeInstanceOf(DomainError);
  });
});
