import { EMPTY_WORKLOAD, handoffActivity } from "./activity.ts";
import { AgentId, createAgent, type Agent, type Capability, type CreateAgentInput } from "./agent.ts";
import { decide, type Approval } from "./approval.ts";
import type { AuditDetail, AuditEvent, AuditKind, AuditPage, AuditQuery } from "./audit.ts";
import { DomainError } from "./errors.ts";
import { requestAgentRun, type RunRequestOutcome } from "./execution.ts";
import { ModelRegistry, type AbortSignalLike } from "./model.ts";
import { runAgentTask, type AgentRunResult } from "./run-agent.ts";
import type {
  ActivityRepository,
  AgentRepository,
  ApprovalRepository,
  AuditRepository,
  TaskRepository,
  WorkloadRepository,
} from "./ports.ts";
import { handoffTask, isFlowStage, moveToStage, type Task } from "./task.ts";

export interface UseCaseDeps {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  activity: ActivityRepository;
  audit: AuditRepository;
  workload: WorkloadRepository;
  /** Provedores de modelo; sem eles, execuções de agente não funcionam. */
  models?: ModelRegistry;
  /** Gerador de ids e relógio injetáveis (testes determinísticos). */
  newId?: () => string;
  now?: () => Date;
}

function summarizeText(text: string, max = 80): string {
  const flat = text.trim().replace(/\s+/g, " ");
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

const fallbackId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Casos de uso: orquestram entidades + portas. Um arquivo enquanto forem poucos. */
export function makeUseCases(deps: UseCaseDeps) {
  const newId = deps.newId ?? fallbackId;
  const now = deps.now ?? (() => new Date());

  async function findTask(id: string): Promise<Task> {
    const task = await deps.tasks.get(id);
    if (!task) throw new DomainError("Tarefa não encontrada");
    return task;
  }

  const models = deps.models ?? new ModelRegistry();

  async function findAgent(id: string): Promise<Agent> {
    const agent = await deps.agents.get(AgentId(id));
    if (!agent) throw new DomainError("Agente não encontrado");
    return agent;
  }

  async function record(
    agentId: AgentId,
    kind: AuditKind,
    summary: string,
    extra: { reasoning?: string; detail?: AuditDetail; targetId?: AgentId } = {},
  ): Promise<void> {
    const event: AuditEvent = {
      id: newId(),
      agentId,
      kind,
      summary,
      ...(extra.reasoning ? { reasoning: extra.reasoning } : {}),
      ...(extra.detail ? { detail: extra.detail } : {}),
      ...(extra.targetId ? { targetId: extra.targetId } : {}),
      at: now(),
    };
    await deps.audit.append(event);
  }

  function runDetail(input: string, result: AgentRunResult, durationMs: number): AuditDetail {
    return {
      model: result.model,
      durationMs,
      ...(result.usage?.inputTokens !== undefined ? { inputTokens: result.usage.inputTokens } : {}),
      ...(result.usage?.outputTokens !== undefined ? { outputTokens: result.usage.outputTokens } : {}),
      input,
      output: result.text,
    };
  }

  /** Executa o run guardado numa aprovação já aprovada e guarda resultado ou erro. */
  async function executeApprovedRun(approval: Approval): Promise<Approval> {
    const run = approval.run;
    if (!run) return approval;
    const startedAt = now().getTime();
    try {
      const agent = await findAgent(approval.agentId);
      const result = await runAgentTask(agent, run.input, { models });
      await record(agent.id, "run", `Executou o pedido aprovado: ${approval.action}`, {
        reasoning: approval.reasoning,
        detail: runDetail(run.input, result, now().getTime() - startedAt),
      });
      return { ...approval, run: { ...run, result } };
    } catch (err) {
      if (!(err instanceof Error)) throw err;
      await record(approval.agentId, "error", `Falha ao executar o pedido aprovado: ${approval.action}`, {
        reasoning: err.message,
        detail: { durationMs: now().getTime() - startedAt, input: run.input },
      });
      return { ...approval, run: { ...run, error: err.message } };
    }
  }

  return {
    async runAgent(
      agentId: string,
      input: string,
      action?: Capability,
      signal?: AbortSignalLike,
    ): Promise<RunRequestOutcome> {
      const agent = await findAgent(agentId);
      const startedAt = now().getTime();
      let outcome: RunRequestOutcome;
      try {
        outcome = await requestAgentRun(agent, input, action, {
          models,
          approvals: deps.approvals,
          newId,
          now,
          ...(signal ? { signal } : {}),
        });
      } catch (err) {
        // Regra de negócio violada (DomainError) é recusa, não falha de execução: não entra como erro.
        if (err instanceof Error && !(err instanceof DomainError)) {
          await record(agent.id, "error", `Falha ao executar: ${summarizeText(input)}`, {
            reasoning: err.message,
            detail: { durationMs: now().getTime() - startedAt, input: input.trim() },
          });
        }
        throw err;
      }
      if (outcome.status === "approval_required") {
        await record(agent.id, "approval_requested", `Pediu aprovação: ${outcome.approval.action}`, {
          reasoning: outcome.approval.reasoning,
        });
      } else {
        await record(agent.id, "run", `Executou: ${summarizeText(input)}`, {
          detail: runDetail(input.trim(), outcome.result, now().getTime() - startedAt),
        });
      }
      return outcome;
    },

    listAudit(query?: AuditQuery): Promise<AuditPage> {
      return deps.audit.list(query);
    },

    async getApproval(id: string): Promise<Approval> {
      const approval = await deps.approvals.get(id);
      if (!approval) throw new DomainError("Aprovação não encontrada");
      return approval;
    },

    async registerAgent(input: CreateAgentInput): Promise<Agent> {
      const agent = createAgent({ ...input, now: input.now ?? now() });
      if (await deps.agents.get(agent.id)) throw new DomainError("Já existe um agente com este id");
      await deps.agents.save(agent);
      await deps.workload.save(agent.id, EMPTY_WORKLOAD);
      await record(agent.id, "agent_created", `Agente ${agent.name} criado`, {
        detail: { model: agent.model },
      });
      return agent;
    },

    async handoff(taskId: string, toId: string, context: string): Promise<Task> {
      const task = await findTask(taskId);
      const [from, to] = await Promise.all([deps.agents.get(task.ownerId), deps.agents.get(AgentId(toId))]);
      if (!from || !to) throw new DomainError("Agente não encontrado");
      const at = now();
      const updated = handoffTask(task, from, to, context, at);
      await deps.tasks.save(updated);
      await deps.activity.add(handoffActivity(newId(), from, to, context, at));
      await record(from.id, "handoff", `Handoff para ${to.name}: ${task.title}`, { reasoning: context.trim(), targetId: to.id });
      return updated;
    },

    async moveTask(taskId: string, stage: string): Promise<Task> {
      if (!isFlowStage(stage)) throw new DomainError(`Etapa inválida: ${stage}`);
      const before = await findTask(taskId);
      const updated = moveToStage(before, stage);
      await deps.tasks.save(updated);
      await record(updated.ownerId, "stage_moved", `${updated.title} movida de ${before.stage} para ${stage}`);
      return updated;
    },

    async decideApproval(id: string, decision: "approved" | "rejected"): Promise<Approval> {
      const approval = await deps.approvals.get(id);
      if (!approval) throw new DomainError("Aprovação não encontrada");
      const updated = decide(approval, decision);
      // Grava a decisão antes de executar: uma segunda aprovação concorrente já cai em "já decidida".
      await deps.approvals.save(updated);
      await record(
        updated.agentId,
        "approval_decided",
        `${decision === "approved" ? "Aprovado" : "Rejeitado"}: ${updated.action}`,
        { reasoning: updated.reasoning },
      );
      if (decision !== "approved" || !updated.run) return updated;
      const executed = await executeApprovedRun(updated);
      await deps.approvals.save(executed);
      return executed;
    },
  };
}

export type UseCases = ReturnType<typeof makeUseCases>;
