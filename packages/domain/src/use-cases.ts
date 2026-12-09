import { AgentId, createAgent, type Agent, type CreateAgentInput } from "./agent.ts";
import { decide, type Approval } from "./approval.ts";
import { DomainError } from "./errors.ts";
import type { AgentRepository, ApprovalRepository, TaskRepository } from "./ports.ts";
import { handoffTask, type Task } from "./task.ts";

/** Casos de uso: orquestram entidades + portas. Um arquivo enquanto forem poucos. */
export function makeUseCases(deps: {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
}) {
  return {
    async registerAgent(input: CreateAgentInput): Promise<Agent> {
      const agent = createAgent(input);
      if (await deps.agents.get(agent.id)) throw new DomainError("Já existe um agente com este id");
      await deps.agents.save(agent);
      return agent;
    },

    async handoff(taskId: string, toId: string, context: string): Promise<Task> {
      const task = await deps.tasks.get(taskId);
      if (!task) throw new DomainError("Tarefa não encontrada");
      const [from, to] = await Promise.all([deps.agents.get(task.ownerId), deps.agents.get(AgentId(toId))]);
      if (!from || !to) throw new DomainError("Agente não encontrado");
      const updated = handoffTask(task, from, to, context);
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
