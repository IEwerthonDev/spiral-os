import { describe, expect, it } from "vitest";
import {
  AgentId,
  changedAgentFields,
  createAgent,
  createTask,
  DomainError,
  InMemoryActivityRepository,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryAuditRepository,
  InMemoryTaskRepository,
  InMemoryWorkloadRepository,
  makeUseCases,
  ModelRegistry,
  stageOwner,
  updateAgent,
  type CompletionRequest,
  type ModelProvider,
  type Permissions,
  type Task,
} from "./index.ts";

class FakeProvider implements ModelProvider {
  readonly id = "ollama";
  requests: CompletionRequest[] = [];
  failWith: Error | undefined;
  async listModels() {
    return ["llama3.2"];
  }
  async complete(req: CompletionRequest) {
    this.requests.push(req);
    if (this.failWith) throw this.failWith;
    return { text: `resultado ${this.requests.length}` };
  }
}

interface AgentSpec {
  id: string;
  permissions?: Partial<Permissions>;
  autoRun?: boolean;
}

function setup(specs: AgentSpec[] = [{ id: "a1" }, { id: "a2" }], tasks: Task[] = []) {
  const provider = new FakeProvider();
  const agents = new InMemoryAgentRepository(
    specs.map((s) =>
      createAgent({
        id: s.id,
        name: s.id.toUpperCase(),
        role: "vendas",
        model: "ollama/llama3.2",
        ...(s.permissions ? { permissions: s.permissions } : {}),
        ...(s.autoRun !== undefined ? { autoRun: s.autoRun } : {}),
      }),
    ),
  );
  const taskRepo = new InMemoryTaskRepository(tasks);
  const approvals = new InMemoryApprovalRepository();
  const audit = new InMemoryAuditRepository();
  const workload = new InMemoryWorkloadRepository();
  const activity = new InMemoryActivityRepository();
  let n = 0;
  const useCases = makeUseCases({
    agents,
    tasks: taskRepo,
    approvals,
    activity,
    audit,
    workload,
    models: new ModelRegistry([provider]),
    newId: () => `id-${++n}`,
  });
  return { provider, agents, taskRepo, approvals, audit, workload, activity, useCases };
}

const task = (id: string, ownerId: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: `Tarefa ${id}`,
  ownerId: AgentId(ownerId),
  stage: "lead",
  status: "todo",
  handoffs: [],
  ...extra,
});

describe("autoRun do agente", () => {
  it("é false por padrão e a edição muda (aparece nos campos alterados)", () => {
    const agent = createAgent({ id: "a", name: "Ana", role: "vendas", model: "ollama/x" });
    expect(agent.autoRun).toBe(false);
    const edited = updateAgent(agent, { autoRun: true });
    expect(edited.autoRun).toBe(true);
    expect(changedAgentFields(agent, edited)).toEqual(["trabalho autônomo"]);
  });

  it("setAutoRun liga, desliga e registra no audit", async () => {
    const { useCases, agents, audit } = setup();
    expect((await useCases.setAutoRun("a1", true)).autoRun).toBe(true);
    expect((await agents.get(AgentId("a1")))?.autoRun).toBe(true);
    await useCases.setAutoRun("a1", true); // sem mudança: não registra de novo
    await useCases.setAutoRun("a1", false);
    const events = (await audit.list({ kind: "agent_updated" })).items;
    expect(events.map((e) => e.summary)).toEqual([
      "Agente A1 editado: trabalho autônomo desligado",
      "Agente A1 editado: trabalho autônomo ligado",
    ]);
  });

  it("setAutoRun de agente inexistente é regra de negócio violada", async () => {
    await expect(setup().useCases.setAutoRun("x", true)).rejects.toThrow(DomainError);
  });
});

describe("createTask", () => {
  it("cria em todo com instrução, ação e próximo agente, e registra no audit", async () => {
    const { useCases, taskRepo, audit, workload } = setup();
    const created = await useCases.createTask({
      title: "  Proposta Acme ",
      description: "Escreva a proposta",
      ownerId: "a1",
      stage: "proposta",
      action: "send_email",
      nextAgentId: "a2",
    });
    expect(created).toMatchObject({
      title: "Proposta Acme",
      description: "Escreva a proposta",
      ownerId: "a1",
      stage: "proposta",
      status: "todo",
      action: "send_email",
      nextAgentId: "a2",
      handoffs: [],
    });
    expect(await taskRepo.get(created.id)).toEqual(created);
    expect((await workload.all())["a1"]?.queue).toBe(1);
    expect((await audit.list({ kind: "task_created" })).items).toHaveLength(1);
  });

  it.each([
    [{ title: "x", ownerId: "a1", stage: "lead" }, "título"],
    [{ title: "Ok", ownerId: "a1", stage: "fim" }, "Etapa inválida"],
    [{ title: "Ok", ownerId: "a1", stage: "lead", action: "voar" }, "Ação inválida"],
    [{ title: "Ok", ownerId: "a1", stage: "lead", nextAgentId: "a1" }, "outro"],
    [{ title: "Ok", ownerId: "ninguem", stage: "lead" }, "Agente não encontrado"],
    [{ title: "Ok", ownerId: "a1", stage: "lead", nextAgentId: "ninguem" }, "Agente não encontrado"],
  ])("recusa entrada inválida %#", async (input, message) => {
    await expect(setup().useCases.createTask(input)).rejects.toThrow(message);
  });

  it("createTask puro: ação vazia é ignorada", () => {
    expect(createTask({ id: "t", title: "Ok", ownerId: "a", stage: "lead", action: "" }).action).toBeUndefined();
  });
});

describe("processNextTask: fila", () => {
  it("fila vazia não faz nada", async () => {
    const { useCases, provider } = setup();
    expect(await useCases.processNextTask("a1")).toEqual({ outcome: "idle" });
    expect(provider.requests).toHaveLength(0);
  });

  it("pega a tarefa todo mais antiga do próprio agente e salva o resultado", async () => {
    const { useCases, provider, taskRepo, audit } = setup(
      [{ id: "a1" }, { id: "a2" }],
      [
        task("t0", "a1", { status: "done" }),
        task("t1", "a2"),
        task("t2", "a1", { description: "Detalhe importante" }),
        task("t3", "a1"),
      ],
    );
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("done");
    expect(out.task).toMatchObject({ id: "t2", status: "done", result: "resultado 1" });
    expect(provider.requests).toHaveLength(1);
    const sent = provider.requests[0]?.messages[0]?.content ?? "";
    expect(sent).toContain("Tarefa t2");
    expect(sent).toContain("Detalhe importante");
    expect((await taskRepo.get("t3"))?.status).toBe("todo");
    expect((await taskRepo.get("t1"))?.status).toBe("todo");
    const run = (await audit.list({ kind: "run" })).items[0];
    expect(run?.summary).toBe("Concluiu a tarefa: Tarefa t2");
    expect(run?.detail).toMatchObject({ model: "ollama/llama3.2", output: "resultado 1" });
  });

  it("enquanto executa, a tarefa fica in_progress e a carga mostra a tarefa atual", async () => {
    const { useCases, provider, taskRepo, workload, agents } = setup([{ id: "a1" }], [task("t1", "a1"), task("t2", "a1")]);
    let seen: unknown;
    provider.complete = async () => {
      const w = (await workload.all())["a1"];
      seen = {
        status: (await taskRepo.get("t1"))?.status,
        current: w?.current,
        queue: w?.queue,
        progress: w?.progress,
        agent: (await agents.get(AgentId("a1")))?.status,
      };
      return { text: "ok" };
    };
    await useCases.processNextTask("a1");
    expect(seen).toEqual({ status: "in_progress", current: "Tarefa t1", queue: 1, progress: 0.1, agent: "working" });
    const after = (await workload.all())["a1"];
    expect(after).toMatchObject({ queue: 1, progress: 0 });
    expect(after?.current).toBeUndefined();
    expect((await agents.get(AgentId("a1")))?.status).toBe("idle");
  });

  it("erro do modelo vira erro na tarefa e no audit, sem lançar", async () => {
    const { useCases, provider, audit, agents } = setup([{ id: "a1" }], [task("t1", "a1")]);
    provider.failWith = new Error("modelo fora do ar");
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("error");
    expect(out.task).toMatchObject({ status: "error", error: "modelo fora do ar" });
    expect(out.task?.result).toBeUndefined();
    const err = (await audit.list({ kind: "error" })).items[0];
    expect(err).toMatchObject({ summary: "Falha na tarefa: Tarefa t1", reasoning: "modelo fora do ar" });
    expect((await agents.get(AgentId("a1")))?.status).toBe("error");
    // a tarefa com erro não volta para a fila sozinha
    expect(await useCases.processNextTask("a1")).toEqual({ outcome: "idle" });
  });

  it("agente inexistente é regra de negócio violada", async () => {
    await expect(setup().useCases.processNextTask("x")).rejects.toThrow("Agente não encontrado");
  });
});

describe("processNextTask: permissões", () => {
  const perms = { edit_crm: "autonomous", send_email: "approval", spend_money: "blocked" } as const;

  it("ação autônoma executa", async () => {
    const { useCases, provider } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "edit_crm" })]);
    expect((await useCases.processNextTask("a1")).outcome).toBe("done");
    expect(provider.requests).toHaveLength(1);
  });

  it("ação bloqueada vira erro com o motivo e não chama o modelo", async () => {
    const { useCases, provider, audit } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "spend_money" })]);
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("error");
    expect(out.task?.error).toContain("Gastar dinheiro");
    expect(out.task?.error).toContain("bloqueado");
    expect(provider.requests).toHaveLength(0);
    expect((await audit.list({ kind: "error" })).items[0]?.summary).toBe("Tarefa recusada: Tarefa t1");
  });

  it("ação com aprovação cria Approval e a tarefa espera, sem executar", async () => {
    const { useCases, provider, approvals, audit, agents } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "send_email" })]);
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("awaiting_approval");
    expect(out.task?.status).toBe("awaiting_approval");
    expect(out.approval).toMatchObject({ state: "pending", agentId: "a1", taskId: "t1", impact: "Enviar e-mail", action: "Enviar e-mail: Tarefa t1" });
    expect(provider.requests).toHaveLength(0);
    expect(await approvals.pending()).toHaveLength(1);
    expect((await audit.list({ kind: "approval_requested" })).items).toHaveLength(1);
    expect((await agents.get(AgentId("a1")))?.status).toBe("approval");
    // enquanto espera, não pega outra vez
    expect(await useCases.processNextTask("a1")).toEqual({ outcome: "idle" });
  });

  it("aprovar executa e conclui a tarefa com o resultado", async () => {
    const { useCases, provider, taskRepo, agents } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "send_email" })]);
    const { approval } = await useCases.processNextTask("a1");
    await useCases.decideApproval(approval?.id ?? "", "approved");
    expect(provider.requests).toHaveLength(1);
    expect(await taskRepo.get("t1")).toMatchObject({ status: "done", result: "resultado 1" });
    expect((await agents.get(AgentId("a1")))?.status).toBe("idle");
  });

  it("rejeitar não executa e a tarefa fica com erro explicando", async () => {
    const { useCases, provider, taskRepo } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "send_email" })]);
    const { approval } = await useCases.processNextTask("a1");
    await useCases.decideApproval(approval?.id ?? "", "rejected");
    expect(provider.requests).toHaveLength(0);
    const after = await taskRepo.get("t1");
    expect(after?.status).toBe("error");
    expect(after?.error).toContain("rejeitada");
  });

  it("aprovar com falha do modelo deixa a tarefa com o erro", async () => {
    const { useCases, provider, taskRepo } = setup([{ id: "a1", permissions: perms }], [task("t1", "a1", { action: "send_email" })]);
    const { approval } = await useCases.processNextTask("a1");
    provider.failWith = new Error("sem resposta");
    await useCases.decideApproval(approval?.id ?? "", "approved");
    expect(await taskRepo.get("t1")).toMatchObject({ status: "error", error: "sem resposta" });
  });
});

describe("processNextTask: handoff automático", () => {
  it("com nextAgentId entrega ao agente com o resultado como contexto e avança a etapa", async () => {
    const { useCases, taskRepo, activity, audit } = setup(
      [{ id: "a1" }, { id: "a2" }],
      [task("t1", "a1", { stage: "lead", nextAgentId: AgentId("a2") })],
    );
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("done");
    expect(out.handedOffTo).toBe("a2");
    const saved = await taskRepo.get("t1");
    expect(saved).toMatchObject({ ownerId: "a2", status: "todo", stage: "qualificacao", result: "resultado 1" });
    expect(saved?.nextAgentId).toBeUndefined();
    expect(saved?.handoffs).toHaveLength(1);
    expect(saved?.handoffs[0]).toMatchObject({ from: "a1", to: "a2" });
    expect(saved?.handoffs[0]?.context).toContain("resultado 1");
    expect((await activity.recent())[0]?.text).toContain("→ A2");
    const kinds = (await audit.list()).items.map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(["run", "handoff", "stage_moved"]));
  });

  it("o agente seguinte recebe o resultado do anterior no prompt", async () => {
    const { useCases, provider } = setup([{ id: "a1" }, { id: "a2" }], [task("t1", "a1", { nextAgentId: AgentId("a2") })]);
    await useCases.processNextTask("a1");
    await useCases.processNextTask("a2");
    expect(provider.requests[1]?.messages[0]?.content).toContain("resultado 1");
  });

  it("sem nextAgentId usa o dono padrão da próxima etapa (maioria dos cards)", async () => {
    const { useCases, taskRepo } = setup(
      [{ id: "a1" }, { id: "a2" }, { id: "a3" }],
      [
        task("t1", "a1", { stage: "lead" }),
        task("q1", "a2", { stage: "qualificacao", status: "done" }),
        task("q2", "a2", { stage: "qualificacao", status: "done" }),
        task("q3", "a3", { stage: "qualificacao", status: "done" }),
      ],
    );
    expect(stageOwner(await taskRepo.list(), "qualificacao")).toBe("a2");
    const out = await useCases.processNextTask("a1");
    expect(out.handedOffTo).toBe("a2");
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a2", stage: "qualificacao", status: "todo" });
  });

  it("sem destino conhecido a tarefa fica concluída com o resultado", async () => {
    const { useCases, taskRepo } = setup([{ id: "a1" }], [task("t1", "a1")]);
    const out = await useCases.processNextTask("a1");
    expect(out.handedOffTo).toBeUndefined();
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a1", status: "done", stage: "lead", result: "resultado 1" });
  });

  it("quando o dono padrão é o próprio agente, não faz handoff", async () => {
    const { useCases, taskRepo } = setup(
      [{ id: "a1" }],
      [task("t1", "a1", { stage: "lead" }), task("q1", "a1", { stage: "qualificacao", status: "done" })],
    );
    expect((await useCases.processNextTask("a1")).handedOffTo).toBeUndefined();
    expect((await taskRepo.get("t1"))?.status).toBe("done");
  });

  it("na última etapa, nextAgentId entrega sem mover a etapa", async () => {
    const { useCases, taskRepo } = setup([{ id: "a1" }, { id: "a2" }], [task("t1", "a1", { stage: "cliente", nextAgentId: AgentId("a2") })]);
    await useCases.processNextTask("a1");
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a2", stage: "cliente", status: "todo" });
  });

  it("sem permissão de handoff a tarefa fica concluída e o motivo vai para o audit", async () => {
    const { useCases, taskRepo, audit } = setup(
      [{ id: "a1", permissions: { handoff: "blocked" } }, { id: "a2" }],
      [task("t1", "a1", { nextAgentId: AgentId("a2") })],
    );
    const out = await useCases.processNextTask("a1");
    expect(out.outcome).toBe("done");
    expect(out.handedOffTo).toBeUndefined();
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a1", status: "done", result: "resultado 1" });
    const err = (await audit.list({ kind: "error" })).items[0];
    expect(err?.summary).toBe("Handoff automático não feito: Tarefa t1");
    expect(err?.reasoning).toContain("handoff");
  });

  it("encadeia: o segundo agente conclui e entrega ao terceiro", async () => {
    const { useCases, taskRepo } = setup(
      [{ id: "a1" }, { id: "a2" }, { id: "a3" }],
      [task("t1", "a1", { nextAgentId: AgentId("a2") })],
    );
    await useCases.processNextTask("a1");
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a2", stage: "qualificacao" });
    await useCases.processNextTask("a2"); // sem nextAgentId e sem dono na etapa seguinte: fica concluída
    expect(await taskRepo.get("t1")).toMatchObject({ ownerId: "a2", status: "done", result: "resultado 2" });
  });
});
