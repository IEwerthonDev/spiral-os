import { createAgent, makeUseCases, ModelRegistry, type CompletionRequest, type ModelProvider } from "@spiral/domain";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { createSqliteRepositories, IN_MEMORY, openDatabase } from "./infrastructure/sqlite/index.ts";
import { migrate } from "./infrastructure/sqlite/migrations.ts";
import { createWorker } from "./infrastructure/worker.ts";

class FakeProvider implements ModelProvider {
  readonly id = "ollama";
  calls = 0;
  failWith: Error | undefined;
  async listModels() {
    return ["llama3.2"];
  }
  async complete(req: CompletionRequest) {
    this.calls++;
    if (this.failWith) throw this.failWith;
    return { text: `entrega ${this.calls}: ${req.messages[0]?.content.split("\n")[0] ?? ""}` };
  }
}

async function setup() {
  const provider = new FakeProvider();
  const repos = createSqliteRepositories(openDatabase(IN_MEMORY));
  const mk = (id: string, name: string, permissions = {}) =>
    createAgent({ id, name, role: "vendas", model: "ollama/llama3.2", permissions });
  await repos.agents.save(mk("a1", "Vendas", { send_email: "approval", edit_crm: "autonomous", spend_money: "blocked" }));
  await repos.agents.save(mk("a2", "Operações"));
  const models = new ModelRegistry([provider]);
  const useCases = makeUseCases({ ...repos, models, newId: () => crypto.randomUUID() });
  const worker = createWorker({ agents: repos.agents, useCases, enabled: false, log: () => undefined });
  const app = createApp({ ...repos, models, useCases, worker });
  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json" } });
  const json = async <T>(res: Response) => (await res.json()) as T;
  return { app, call, json, provider, repos, worker, useCases };
}

type TaskJson = { id: string; status: string; ownerId: string; stage: string; result?: string; error?: string; action?: string; nextAgentId?: string };

describe("HTTP: criar tarefa", () => {
  it("POST /api/tasks cria em todo e aparece em GET /api/tasks", async () => {
    const { call, json } = await setup();
    const res = await call("POST", "/api/tasks", {
      title: "Proposta Acme",
      description: "Escreva a proposta",
      ownerId: "a1",
      stage: "proposta",
      action: "edit_crm",
      nextAgentId: "a2",
    });
    expect(res.status).toBe(201);
    const created = await json<TaskJson & { title: string; description: string }>(res);
    expect(created).toMatchObject({ title: "Proposta Acme", description: "Escreva a proposta", status: "todo", stage: "proposta", action: "edit_crm", nextAgentId: "a2" });
    const list = await json<TaskJson[]>(await call("GET", "/api/tasks"));
    expect(list.map((t) => t.id)).toEqual([created.id]);
  });

  it("regra de negócio violada responde 422 e corpo malformado 400", async () => {
    const { call } = await setup();
    expect((await call("POST", "/api/tasks", { title: "x", ownerId: "a1", stage: "lead" })).status).toBe(422);
    expect((await call("POST", "/api/tasks", { title: "Ok", ownerId: "a1", stage: "fim" })).status).toBe(422);
    expect((await call("POST", "/api/tasks", { title: "Ok", ownerId: "zzz", stage: "lead" })).status).toBe(422);
    expect((await call("POST", "/api/tasks", { title: "Ok", ownerId: "a1", stage: "lead", action: "voar" })).status).toBe(422);
    expect((await call("POST", "/api/tasks", { ownerId: "a1", stage: "lead" })).status).toBe(400);
    expect((await call("POST", "/api/tasks", { title: 5, ownerId: "a1", stage: "lead" })).status).toBe(400);
  });
});

describe("HTTP: autorun e status do worker", () => {
  it("PUT /api/agents/:id/autorun liga e desliga; agentes nascem desligados", async () => {
    const { call, json } = await setup();
    expect((await json<{ autoRun: boolean }[]>(await call("GET", "/api/agents"))).map((a) => a.autoRun)).toEqual([false, false]);
    const on = await call("PUT", "/api/agents/a1/autorun", { enabled: true });
    expect(await json(on)).toMatchObject({ id: "a1", autoRun: true });
    expect((await json<{ autoRun: boolean }[]>(await call("GET", "/api/agents"))).map((a) => a.autoRun)).toEqual([true, false]);
    expect(await json(await call("PUT", "/api/agents/a1/autorun", { enabled: false }))).toMatchObject({ autoRun: false });
  });

  it("autorun inválido responde 400 e agente desconhecido 422", async () => {
    const { call } = await setup();
    expect((await call("PUT", "/api/agents/a1/autorun", { enabled: "sim" })).status).toBe(400);
    expect((await call("PUT", "/api/agents/a1/autorun", {})).status).toBe(400);
    expect((await call("PUT", "/api/agents/zzz/autorun", { enabled: true })).status).toBe(422);
  });

  it("editar o agente também aceita autoRun", async () => {
    const { call, json } = await setup();
    expect(await json(await call("PUT", "/api/agents/a2", { autoRun: true }))).toMatchObject({ autoRun: true });
    expect((await call("PUT", "/api/agents/a2", { autoRun: "x" })).status).toBe(400);
  });

  it("GET /api/worker devolve o status", async () => {
    const { call, json } = await setup();
    expect(await json(await call("GET", "/api/worker"))).toMatchObject({ enabled: false, running: false, busyAgents: [], processed: 0, failed: 0 });
  });
});

describe("HTTP: processar a próxima tarefa", () => {
  it("fila vazia responde idle", async () => {
    const { call, json } = await setup();
    expect(await json(await call("POST", "/api/agents/a1/process"))).toEqual({ outcome: "idle" });
  });

  it("executa a mais antiga, guarda o resultado e faz o handoff automático", async () => {
    const { call, json, provider } = await setup();
    const first = await json<TaskJson>(await call("POST", "/api/tasks", { title: "Primeira", ownerId: "a1", stage: "lead", nextAgentId: "a2" }));
    await call("POST", "/api/tasks", { title: "Segunda", ownerId: "a1", stage: "lead" });
    const res = await call("POST", "/api/agents/a1/process");
    expect(res.status).toBe(200);
    const out = await json<{ outcome: string; handedOffTo: string; task: TaskJson }>(res);
    expect(out).toMatchObject({ outcome: "done", handedOffTo: "a2", task: { id: first.id, ownerId: "a2", stage: "qualificacao", status: "todo" } });
    expect(out.task.result).toContain("entrega 1");
    expect(provider.calls).toBe(1);
    const tasks = await json<TaskJson[]>(await call("GET", "/api/tasks"));
    expect(tasks.map((t) => t.status)).toEqual(["todo", "todo"]);
    const audit = await json<{ items: { kind: string }[] }>(await call("GET", "/api/audit"));
    expect(audit.items.map((e) => e.kind)).toEqual(expect.arrayContaining(["task_created", "run", "handoff", "stage_moved"]));
  });

  it("ação bloqueada vira tarefa com erro (200) sem chamar o modelo", async () => {
    const { call, json, provider } = await setup();
    await call("POST", "/api/tasks", { title: "Pagar fornecedor", ownerId: "a1", stage: "lead", action: "spend_money" });
    const out = await json<{ outcome: string; task: TaskJson }>(await call("POST", "/api/agents/a1/process"));
    expect(out.outcome).toBe("error");
    expect(out.task.error).toContain("bloqueado");
    expect(provider.calls).toBe(0);
  });

  it("ação com aprovação cria a pendência; aprovar conclui a tarefa", async () => {
    const { call, json, provider } = await setup();
    await call("POST", "/api/tasks", { title: "Enviar proposta", ownerId: "a1", stage: "lead", action: "send_email" });
    const out = await json<{ outcome: string; approval: { id: string; taskId: string }; task: TaskJson }>(await call("POST", "/api/agents/a1/process"));
    expect(out.outcome).toBe("awaiting_approval");
    expect(out.task.status).toBe("awaiting_approval");
    expect(provider.calls).toBe(0);
    const pending = await json<{ id: string; taskId: string }[]>(await call("GET", "/api/approvals"));
    expect(pending).toMatchObject([{ id: out.approval.id, taskId: out.task.id }]);

    await call("POST", `/api/approvals/${out.approval.id}/approved`);
    const task = (await json<TaskJson[]>(await call("GET", "/api/tasks")))[0];
    expect(task).toMatchObject({ status: "done" });
    expect(task?.result).toContain("entrega 1");
  });

  it("falha do modelo fica na tarefa e a resposta continua 200", async () => {
    const { call, json, provider } = await setup();
    provider.failWith = new Error("modelo fora do ar");
    await call("POST", "/api/tasks", { title: "Qualquer", ownerId: "a1", stage: "lead" });
    const out = await json<{ outcome: string; task: TaskJson }>(await call("POST", "/api/agents/a1/process"));
    expect(out).toMatchObject({ outcome: "error", task: { status: "error", error: "modelo fora do ar" } });
  });

  it("agente desconhecido responde 422", async () => {
    expect((await (await setup()).call("POST", "/api/agents/zzz/process")).status).toBe(422);
  });
});

describe("worker", () => {
  async function workerSetup(provider?: ModelProvider) {
    const base = await setup();
    const p = provider ?? base.provider;
    const models = new ModelRegistry([p]);
    const useCases = makeUseCases({ ...base.repos, models, newId: () => crypto.randomUUID() });
    const logs: string[] = [];
    return { ...base, useCases, logs, mk: (options: { intervalMs?: number; taskTimeoutMs?: number; enabled?: boolean } = {}) =>
      createWorker({ agents: base.repos.agents, useCases, log: (m) => logs.push(m), ...options }) };
  }

  const addTask = (useCases: Awaited<ReturnType<typeof setup>>["useCases"], ownerId: string, title: string) =>
    useCases.createTask({ title, ownerId, stage: "lead" });

  it("a rodada só processa agentes com autoRun, uma tarefa por agente", async () => {
    const { mk, useCases, repos, provider } = await workerSetup();
    await addTask(useCases, "a1", "A1 primeira");
    await addTask(useCases, "a1", "A1 segunda");
    await addTask(useCases, "a2", "A2 única");
    await useCases.setAutoRun("a1", true);

    const worker = mk();
    await worker.tick();
    expect(provider.calls).toBe(1);
    const tasks = await repos.tasks.list();
    expect(tasks.map((t) => t.status)).toEqual(["done", "todo", "todo"]);
    await worker.tick();
    expect((await repos.tasks.list()).map((t) => t.status)).toEqual(["done", "done", "todo"]);
    expect(worker.status()).toMatchObject({ processed: 2, failed: 0 });
    expect(worker.status().lastTickAt).toBeTypeOf("string");
  });

  it("sem sobreposição: com o agente ocupado a rodada seguinte o pula e o 'processar agora' é recusado", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    const slow: ModelProvider = {
      id: "ollama",
      listModels: async () => [],
      complete: async () => {
        calls++;
        await gate;
        return { text: "lento" };
      },
    };
    const { mk, useCases, repos } = await workerSetup(slow);
    await addTask(useCases, "a1", "Uma");
    await addTask(useCases, "a1", "Duas");
    await useCases.setAutoRun("a1", true);
    const worker = mk();

    const first = worker.tick();
    await new Promise((r) => setTimeout(r, 20));
    expect(worker.status().busyAgents).toEqual(["a1"]);
    await worker.tick(); // agente ocupado: nada novo começa
    await expect(worker.runNow("a1")).rejects.toThrow("já está processando");
    expect(calls).toBe(1);

    release();
    await first;
    expect(worker.status().busyAgents).toEqual([]);
    expect((await repos.tasks.list()).map((t) => t.status)).toEqual(["done", "todo"]);
    expect(calls).toBe(1);
  });

  it("erro do modelo e erro inesperado não derrubam a rodada nem o processo", async () => {
    const { mk, useCases, repos, provider, logs } = await workerSetup();
    provider.failWith = new Error("modelo fora do ar");
    await addTask(useCases, "a1", "Vai falhar");
    await useCases.setAutoRun("a1", true);
    await useCases.setAutoRun("a2", true);
    const worker = mk();
    await expect(worker.tick()).resolves.toBeUndefined();
    expect((await repos.tasks.list())[0]).toMatchObject({ status: "error", error: "modelo fora do ar" });
    expect(worker.status()).toMatchObject({ processed: 1, failed: 1 });

    // falha fora do caso de uso (ex.: banco): vira log e a próxima rodada segue
    const broken = createWorker({
      agents: repos.agents,
      useCases: { processNextTask: async () => { throw new Error("banco travou"); } },
      log: (m) => logs.push(m),
    });
    await expect(broken.tick()).resolves.toBeUndefined();
    expect(broken.status().lastError).toBe("banco travou");
    expect(logs.some((m) => m.includes("banco travou"))).toBe(true);
    const brokenList = createWorker({
      agents: { ...repos.agents, list: async () => { throw new Error("sem banco"); } },
      useCases,
      log: (m) => logs.push(m),
    });
    await expect(brokenList.tick()).resolves.toBeUndefined();
    expect(brokenList.status().lastError).toBe("sem banco");
  });

  it("timeout cancela o modelo e a tarefa vira erro", async () => {
    const hangs: ModelProvider = {
      id: "ollama",
      listModels: async () => [],
      complete: (_req, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(new Error("tempo esgotado")));
        }),
    };
    const { mk, useCases, repos } = await workerSetup(hangs);
    await addTask(useCases, "a1", "Trava");
    const worker = mk({ taskTimeoutMs: 30 });
    const out = await worker.runNow("a1");
    expect(out).toMatchObject({ outcome: "error", task: { status: "error", error: "tempo esgotado" } });
    expect((await repos.tasks.list())[0]?.status).toBe("error");
    expect(worker.status().busyAgents).toEqual([]);
  });

  it("o loop roda no intervalo configurado e para com stop()", async () => {
    const { mk, useCases, repos } = await workerSetup();
    await useCases.setAutoRun("a1", true);
    const worker = mk({ intervalMs: 15 });
    worker.start();
    worker.start(); // idempotente
    expect(worker.status()).toMatchObject({ running: true, intervalMs: 15, enabled: true });

    await addTask(useCases, "a1", "Pelo loop");
    await waitFor(async () => (await repos.tasks.list())[0]?.status === "done");
    worker.stop();
    expect(worker.status().running).toBe(false);

    await addTask(useCases, "a1", "Depois de parar");
    await new Promise((r) => setTimeout(r, 60));
    expect((await repos.tasks.list())[1]?.status).toBe("todo");
  });

  it("desabilitado (SPIRAL_WORKER=0) não liga o loop, mas processa manualmente", async () => {
    const { mk, useCases, repos } = await workerSetup();
    await useCases.setAutoRun("a1", true);
    await addTask(useCases, "a1", "Manual");
    const worker = mk({ intervalMs: 10, enabled: false });
    worker.start();
    await new Promise((r) => setTimeout(r, 50));
    expect(worker.status()).toMatchObject({ enabled: false, running: false });
    expect((await repos.tasks.list())[0]?.status).toBe("todo");
    expect((await worker.runNow("a1")).outcome).toBe("done");
  });
});

async function waitFor(check: () => Promise<boolean>, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error("tempo esgotado esperando a condição");
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe("SQLite: persistência da fila", () => {
  it("guarda campos da tarefa, autoRun e vínculo da aprovação", async () => {
    const { repos, useCases } = await setup();
    await useCases.setAutoRun("a1", true);
    const task = await useCases.createTask({ title: "Enviar", description: "Detalhe", ownerId: "a1", stage: "proposta", action: "send_email", nextAgentId: "a2" });
    const out = await useCases.processNextTask("a1");
    expect(out.approval?.taskId).toBe(task.id);
    expect((await repos.agents.get(task.ownerId))?.autoRun).toBe(true);
    expect(await repos.tasks.get(task.id)).toMatchObject({ description: "Detalhe", action: "send_email", nextAgentId: "a2", status: "awaiting_approval" });
    expect((await repos.approvals.get(out.approval?.id ?? ""))?.taskId).toBe(task.id);
  });

  it("migração: banco antigo ganha as colunas novas com autoRun desligado", () => {
    const path = join(mkdtempSync(join(tmpdir(), "spiral-")), "queue.db");
    const old = new DatabaseSync(path);
    migrate(old, 6);
    old.prepare("INSERT INTO agents VALUES ('x','X','vendas','ollama/llama3.2','','idle','{}','2026-01-01T00:00:00.000Z')").run();
    old.prepare("INSERT INTO tasks VALUES ('t','Antiga','x','lead','todo','[]')").run();
    old.close();
    const db = openDatabase(path);
    expect(db.prepare("SELECT auto_run FROM agents WHERE id='x'").get()?.auto_run).toBe(0);
    expect(db.prepare("SELECT description, result, error FROM tasks WHERE id='t'").get()).toEqual({ description: null, result: null, error: null });
    db.close();
  });
});
