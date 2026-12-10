import { EMPTY_WORKLOAD, handoffActivity } from "./activity.ts";
import { AgentId, changeStatus, type Agent, type AgentStatus } from "./agent.ts";
import type { Approval } from "./approval.ts";
import type { AuditDetail, AuditKind } from "./audit.ts";
import { DomainError } from "./errors.ts";
import { requestAgentRun } from "./execution.ts";
import type { AbortSignalLike, ModelRegistry } from "./model.ts";
import type { ActivityRepository, AgentRepository, ApprovalRepository, TaskRepository, WorkloadRepository } from "./ports.ts";
import { runAuditDetail, type AgentRunResult } from "./run-agent.ts";
import { createTask, handoffTask, moveToStage, nextStageOf, stageOwner, type CreateTaskInput, type Task } from "./task.ts";

export type NewTaskInput = Omit<CreateTaskInput, "id">;

/** O que aconteceu ao processar a próxima tarefa de um agente. */
export interface ProcessResult {
  readonly outcome: "idle" | "done" | "awaiting_approval" | "error";
  /** Estado final da tarefa (ausente em "idle": a fila estava vazia). */
  readonly task?: Task;
  readonly approval?: Approval;
  /** Agente que recebeu a tarefa no handoff automático. */
  readonly handedOffTo?: AgentId;
}

export interface TaskQueueContext {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  activity: ActivityRepository;
  workload: WorkloadRepository;
  models: ModelRegistry;
  newId: () => string;
  now: () => Date;
  findAgent: (id: string) => Promise<Agent>;
  record: (
    agentId: AgentId,
    kind: AuditKind,
    summary: string,
    extra?: { reasoning?: string; detail?: AuditDetail; targetId?: AgentId },
  ) => Promise<void>;
}

const MAX_CONTEXT_CHARS = 4000;
const STARTED_PROGRESS = 0.1;

/** Texto que o agente recebe: título, instrução e o contexto do último handoff. */
export function buildTaskPrompt(task: Task): string {
  const parts = [`Tarefa: ${task.title}`, `Etapa do fluxo: ${task.stage}`];
  if (task.description) parts.push(`Instrução:\n${task.description}`);
  const last = task.handoffs[task.handoffs.length - 1];
  if (last) parts.push(`Contexto recebido no handoff:\n${last.context}`);
  parts.push("Execute a tarefa e responda com o resultado pronto para entrega.");
  return parts.join("\n\n");
}

/** Fila da tarefa de um agente: as "todo" na ordem em que foram criadas/recebidas. */
export const todoQueue = (tasks: readonly Task[]): Task[] => tasks.filter((t) => t.status === "todo");

function clearOutput(task: Task): Task {
  const { result, error, ...rest } = task;
  void result;
  void error;
  return rest;
}

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Criar tarefas e deixar os agentes pegarem, executarem e entregarem sozinhos. */
export function makeTaskQueue(ctx: TaskQueueContext) {
  /** Status do agente e carga de trabalho em um só lugar; ignora agente excluído no meio da execução. */
  async function settle(agentId: AgentId, status: AgentStatus, current?: { title: string; startedAt: Date; progress: number }) {
    const agent = await ctx.agents.get(agentId);
    if (!agent) return;
    await ctx.agents.save(changeStatus(agent, status, ctx.now()));
    const queue = todoQueue(await ctx.tasks.byOwner(agentId)).length;
    await ctx.workload.save(
      agentId,
      current ? { current: current.title, startedAt: current.startedAt, queue, progress: current.progress } : { queue, progress: 0 },
    );
  }

  async function failTask(task: Task, agent: Agent, message: string, summary: string, detail?: AuditDetail): Promise<ProcessResult> {
    const failed: Task = { ...clearOutput(task), status: "error", error: message };
    await ctx.tasks.save(failed);
    if (summary) await ctx.record(agent.id, "error", summary, { reasoning: message, ...(detail ? { detail } : {}) });
    await settle(agent.id, "error");
    return { outcome: "error", task: failed };
  }

  /** Quem recebe a tarefa depois de pronta: o `nextAgentId` da tarefa ou o dono padrão da próxima etapa. */
  async function nextOwner(task: Task): Promise<Agent | undefined> {
    if (task.nextAgentId) {
      const chosen = await ctx.agents.get(task.nextAgentId);
      if (chosen) return chosen;
    }
    const stage = nextStageOf(task.stage);
    const id = stage ? stageOwner(await ctx.tasks.list(), stage) : undefined;
    return id ? ctx.agents.get(id) : undefined;
  }

  /** Handoff automático com o resultado como contexto, e a tarefa avança uma etapa. */
  async function continueFlow(task: Task, from: Agent): Promise<{ task: Task; to?: Agent }> {
    const to = await nextOwner(task);
    if (!to || to.id === from.id) return { task };

    const at = ctx.now();
    const context = `Resultado de ${from.name} em "${task.title}":\n${truncate(task.result ?? "", MAX_CONTEXT_CHARS)}`;
    let handed: Task;
    try {
      handed = handoffTask(task, from, to, context, at);
    } catch (err) {
      if (!(err instanceof DomainError)) throw err;
      await ctx.record(from.id, "error", `Handoff automático não feito: ${task.title}`, { reasoning: err.message });
      return { task };
    }
    const { nextAgentId, ...withoutNext } = handed;
    void nextAgentId; // já foi usado: o próximo agente decide o destino seguinte pelo fluxo
    const stage = nextStageOf(task.stage);
    const updated = stage ? moveToStage(withoutNext, stage) : withoutNext;

    await ctx.tasks.save(updated);
    await ctx.activity.add(handoffActivity(ctx.newId(), from, to, context, at));
    await ctx.record(from.id, "handoff", `Handoff automático para ${to.name}: ${task.title}`, { reasoning: context, targetId: to.id });
    if (stage) await ctx.record(to.id, "stage_moved", `${task.title} movida de ${task.stage} para ${stage}`);
    return { task: updated, to };
  }

  /** Marca como concluída (com o resultado) e segue o fluxo. `detail` só vem quando esta chamada fez a execução. */
  async function complete(task: Task, agent: Agent, run: AgentRunResult, summary: string, detail?: AuditDetail): Promise<ProcessResult> {
    const done: Task = { ...clearOutput(task), status: "done", result: run.text };
    await ctx.tasks.save(done);
    if (detail) await ctx.record(agent.id, "run", summary, { detail });
    const flow = await continueFlow(done, agent);
    await settle(agent.id, "idle");
    return { outcome: "done", task: flow.task, ...(flow.to ? { handedOffTo: flow.to.id } : {}) };
  }

  return {
    async createTask(input: NewTaskInput): Promise<Task> {
      const task = createTask({ ...input, id: ctx.newId() });
      const owner = await ctx.findAgent(task.ownerId);
      if (task.nextAgentId) await ctx.findAgent(task.nextAgentId);
      await ctx.tasks.save(task);
      const load = (await ctx.workload.all())[owner.id] ?? EMPTY_WORKLOAD;
      await ctx.workload.save(owner.id, { ...load, queue: load.queue + 1 });
      await ctx.record(owner.id, "task_created", `Tarefa criada: ${task.title}`, {
        reasoning: task.description ?? `Etapa ${task.stage}`,
      });
      return task;
    },

    /**
     * Pega a tarefa "todo" mais antiga do agente e a executa com o modelo dele, respeitando as permissões:
     * autônoma ou sem ação executa; "approval" cria uma Approval e a tarefa espera; "blocked" vira erro com o motivo.
     * Ao concluir, faz o handoff automático (se houver próximo agente) com o resultado como contexto.
     */
    async processNextTask(agentId: string, options: { signal?: AbortSignalLike } = {}): Promise<ProcessResult> {
      const agent = await ctx.findAgent(agentId);
      const queue = todoQueue(await ctx.tasks.byOwner(agent.id));
      const next = queue[0];
      if (!next) return { outcome: "idle" };

      const startedAt = ctx.now();
      const running: Task = { ...clearOutput(next), status: "in_progress" };
      await ctx.tasks.save(running);
      await settle(agent.id, "working", { title: next.title, startedAt, progress: STARTED_PROGRESS });

      const input = buildTaskPrompt(next);
      try {
        const outcome = await requestAgentRun(agent, input, next.action, {
          models: ctx.models,
          approvals: ctx.approvals,
          newId: ctx.newId,
          now: ctx.now,
          task: { id: next.id, title: next.title },
          ...(options.signal ? { signal: options.signal } : {}),
        });
        if (outcome.status === "approval_required") {
          const waiting: Task = { ...running, status: "awaiting_approval" };
          await ctx.tasks.save(waiting);
          await ctx.record(agent.id, "approval_requested", `Pediu aprovação: ${outcome.approval.action}`, {
            reasoning: outcome.approval.reasoning,
          });
          await settle(agent.id, "approval");
          return { outcome: "awaiting_approval", task: waiting, approval: outcome.approval };
        }
        const detail = runAuditDetail(input, outcome.result, ctx.now().getTime() - startedAt.getTime());
        return await complete(running, agent, outcome.result, `Concluiu a tarefa: ${next.title}`, detail);
      } catch (err) {
        if (!(err instanceof Error)) throw err;
        const duration = ctx.now().getTime() - startedAt.getTime();
        const summary = err instanceof DomainError ? `Tarefa recusada: ${next.title}` : `Falha na tarefa: ${next.title}`;
        return failTask(running, agent, err.message, summary, { durationMs: duration, input });
      }
    },

    /** Chamado depois da decisão humana: a tarefa que esperava a aprovação conclui, falha ou segue o fluxo. */
    async settleTaskAfterApproval(approval: Approval): Promise<void> {
      if (!approval.taskId) return;
      const task = await ctx.tasks.get(approval.taskId);
      const agent = await ctx.agents.get(approval.agentId);
      if (!task || !agent || task.status !== "awaiting_approval") return;
      if (approval.state === "rejected") {
        await failTask(task, agent, "A aprovação foi rejeitada: a ação não foi executada", `Tarefa não executada: ${task.title}`);
      } else if (approval.run?.result) {
        await complete(task, agent, approval.run.result, `Concluiu a tarefa: ${task.title}`);
      } else if (approval.run?.error) {
        await failTask(task, agent, approval.run.error, "");
      }
    },
  };
}

export type TaskQueue = ReturnType<typeof makeTaskQueue>;
