import { EMPTY_WORKLOAD } from "./activity.ts";
import { AgentId, changedAgentFields, createAgent, updateAgent, type Agent, type CreateAgentInput, type UpdateAgentInput } from "./agent.ts";
import { decide } from "./approval.ts";
import type { AuditDetail, AuditKind } from "./audit.ts";
import { DomainError } from "./errors.ts";
import type { AgentRepository, ApprovalRepository, MapPositionRepository, TaskRepository, WorkloadRepository } from "./ports.ts";
import { reassignTask, type Task } from "./task.ts";
import { DEFAULT_TEAM_MODEL, getTeamTemplate } from "./team-templates.ts";

export interface TeamTemplateResult {
  readonly template: string;
  /** Agentes criados agora. */
  readonly created: Agent[];
  /** Ids que já existiam e foram mantidos como estavam. */
  readonly skipped: string[];
}

export interface AgentDeletion {
  readonly agentId: string;
  readonly name: string;
  /** Tarefas abertas que mudaram de dono. */
  readonly reassignedTasks: number;
  /** Tarefas concluídas que acompanharam o dono novo (ou foram removidas, se ninguém recebeu). */
  readonly movedDoneTasks: number;
  readonly removedDoneTasks: number;
  readonly rejectedApprovals: number;
}

export interface LifecycleContext {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  workload: WorkloadRepository;
  mapPositions?: MapPositionRepository;
  now: () => Date;
  findAgent: (id: string) => Promise<Agent>;
  record: (
    agentId: AgentId,
    kind: AuditKind,
    summary: string,
    extra?: { reasoning?: string; detail?: AuditDetail; targetId?: AgentId },
  ) => Promise<void>;
}

/** Criar (com modelos de time), editar e excluir agentes. Excluir só com destino para o que está aberto. */
export function makeAgentLifecycle(ctx: LifecycleContext) {
  async function register(input: CreateAgentInput, reasoning?: string): Promise<Agent> {
    const agent = createAgent({ ...input, now: input.now ?? ctx.now() });
    if (await ctx.agents.get(agent.id)) throw new DomainError("Já existe um agente com este id");
    await ctx.agents.save(agent);
    await ctx.workload.save(agent.id, EMPTY_WORKLOAD);
    await ctx.record(agent.id, "agent_created", `Agente ${agent.name} criado`, {
      detail: { model: agent.model },
      ...(reasoning ? { reasoning } : {}),
    });
    return agent;
  }

  return {
    registerAgent: (input: CreateAgentInput) => register(input),

    /** Cria os agentes de um modelo de time. Quem já existe (mesmo id) é mantido: refazer o onboarding só completa o time. */
    async applyTeamTemplate(templateId: string, options: { model?: string } = {}): Promise<TeamTemplateResult> {
      const template = getTeamTemplate(templateId);
      const model = options.model?.trim() || DEFAULT_TEAM_MODEL;
      const created: Agent[] = [];
      const skipped: string[] = [];
      for (const member of template.agents) {
        if (await ctx.agents.get(AgentId(member.id))) {
          skipped.push(member.id);
          continue;
        }
        const { id, name, role, instructions, permissions } = member;
        created.push(await register({ id, name, role, model, instructions, permissions }, `Criado pelo modelo de time ${template.name}`));
      }
      return { template: template.id, created, skipped };
    },

    async updateAgent(id: string, patch: UpdateAgentInput): Promise<Agent> {
      const before = await ctx.findAgent(id);
      const after = updateAgent(before, patch);
      const changed = changedAgentFields(before, after);
      if (changed.length === 0) return before;
      await ctx.agents.save(after);
      await ctx.record(after.id, "agent_updated", `Agente ${after.name} editado: ${changed.join(", ")}`, {
        detail: { model: after.model },
        ...(before.name !== after.name ? { reasoning: `Nome anterior: ${before.name}` } : {}),
      });
      return after;
    },

    /**
     * Exclui um agente. Regra: com tarefas abertas é obrigatório escolher quem recebe; cada tarefa fica
     * registrada como handoff (na tarefa e no audit). Aprovações pendentes dele são rejeitadas.
     * Tarefas concluídas acompanham quem recebe; sem destinatário, são removidas (o audit log guarda o histórico).
     */
    async deleteAgent(id: string, options: { reassignTo?: string } = {}): Promise<AgentDeletion> {
      const agent = await ctx.findAgent(id);
      const owned = await ctx.tasks.byOwner(agent.id);
      const open = owned.filter((t) => t.status !== "done");
      const done = owned.filter((t) => t.status === "done");
      const receiverId = options.reassignTo?.trim() || undefined;

      if (open.length > 0 && !receiverId) {
        throw new DomainError(
          `${agent.name} tem ${open.length} ${open.length === 1 ? "tarefa aberta" : "tarefas abertas"}: escolha um agente para recebê-las`,
        );
      }
      if (receiverId === agent.id) throw new DomainError("O agente que recebe as tarefas precisa ser outro");
      const receiver = receiverId ? await ctx.findAgent(receiverId) : undefined;

      const at = ctx.now();
      if (receiver) {
        const reason = `Reatribuída porque ${agent.name} foi excluído`;
        const moved: Task[] = owned.map((t) => reassignTask(t, agent, receiver, reason, at));
        for (const task of moved) await ctx.tasks.save(task);
        for (const task of open) {
          await ctx.record(agent.id, "handoff", `Handoff para ${receiver.name}: ${task.title}`, { reasoning: reason, targetId: receiver.id });
        }
      } else {
        for (const task of done) await ctx.tasks.remove(task.id);
      }

      const pending = (await ctx.approvals.pending()).filter((a) => a.agentId === agent.id);
      for (const approval of pending) {
        await ctx.approvals.save(decide(approval, "rejected"));
        await ctx.record(agent.id, "approval_decided", `Rejeitado: ${approval.action}`, { reasoning: "O agente foi excluído" });
      }

      await ctx.agents.remove(agent.id);
      await ctx.workload.remove(agent.id);
      await ctx.mapPositions?.remove(agent.id);

      await ctx.record(agent.id, "agent_deleted", `Agente ${agent.name} excluído`, {
        reasoning: receiver
          ? `${open.length} ${open.length === 1 ? "tarefa aberta passou" : "tarefas abertas passaram"} para ${receiver.name}`
          : "Sem tarefas abertas",
        ...(receiver ? { targetId: receiver.id } : {}),
      });

      return {
        agentId: agent.id,
        name: agent.name,
        reassignedTasks: receiver ? open.length : 0,
        movedDoneTasks: receiver ? done.length : 0,
        removedDoneTasks: receiver ? 0 : done.length,
        rejectedApprovals: pending.length,
      };
    },
  };
}
