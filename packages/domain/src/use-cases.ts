import { EMPTY_WORKLOAD, handoffActivity } from "./activity.ts";
import { AgentId, createAgent, type Agent, type CreateAgentInput } from "./agent.ts";
import { decide, type Approval } from "./approval.ts";
import { DomainError } from "./errors.ts";
import type {
  ActivityRepository,
  AgentRepository,
  ApprovalRepository,
  TaskRepository,
  WorkloadRepository,
} from "./ports.ts";
import { handoffTask, isFlowStage, moveToStage, type Task } from "./task.ts";

export interface UseCaseDeps {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  activity: ActivityRepository;
  workload: WorkloadRepository;
  /** Gerador de ids e relógio injetáveis (testes determinísticos). */
  newId?: () => string;
  now?: () => Date;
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

  return {
    async registerAgent(input: CreateAgentInput): Promise<Agent> {
      const agent = createAgent({ ...input, now: input.now ?? now() });
      if (await deps.agents.get(agent.id)) throw new DomainError("Já existe um agente com este id");
      await deps.agents.save(agent);
      await deps.workload.save(agent.id, EMPTY_WORKLOAD);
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
      return updated;
    },

    async moveTask(taskId: string, stage: string): Promise<Task> {
      if (!isFlowStage(stage)) throw new DomainError(`Etapa inválida: ${stage}`);
      const updated = moveToStage(await findTask(taskId), stage);
      await deps.tasks.save(updated);
      return updated;
    },

    async decideApproval(id: string, decision: "approved" | "rejected"): Promise<Approval> {
      const approval = await deps.approvals.get(id);
      if (!approval) throw new DomainError("Aprovação não encontrada");
      const updated = decide(approval, decision);
      await deps.approvals.save(updated);
      return updated;
    },
  };
}

export type UseCases = ReturnType<typeof makeUseCases>;
