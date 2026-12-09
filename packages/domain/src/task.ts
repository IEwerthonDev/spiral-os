import { can, type Agent, type AgentId } from "./agent.ts";
import { DomainError } from "./errors.ts";

export const FLOW_STAGES = ["lead", "qualificacao", "proposta", "contrato", "cliente"] as const;
export type FlowStage = (typeof FLOW_STAGES)[number];
export const isFlowStage = (value: string): value is FlowStage => (FLOW_STAGES as readonly string[]).includes(value);

export type TaskStatus = "todo" | "in_progress" | "awaiting_approval" | "done" | "error";

export interface Handoff {
  readonly from: AgentId;
  readonly to: AgentId;
  readonly context: string;
  readonly at: Date;
}

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly ownerId: AgentId;
  readonly stage: FlowStage;
  readonly status: TaskStatus;
  readonly handoffs: readonly Handoff[];
}

/**
 * Transfere a responsabilidade de uma tarefa entre agentes.
 * Regras: o dono atual precisa ter permissão de handoff, o destino precisa ser outro agente
 * e o contexto é obrigatório (o próximo agente nunca começa no escuro).
 */
export function handoffTask(task: Task, from: Agent, to: Agent, context: string, now = new Date()): Task {
  if (task.ownerId !== from.id) throw new DomainError("Só o agente dono pode fazer handoff");
  if (from.id === to.id) throw new DomainError("Destino do handoff deve ser outro agente");
  if (can(from, "handoff") === "blocked") throw new DomainError(`${from.name} não tem permissão de handoff`);
  if (context.trim().length < 10) throw new DomainError("Escreva um contexto de ao menos 10 caracteres");

  return {
    ...task,
    ownerId: to.id,
    status: "todo",
    handoffs: [...task.handoffs, { from: from.id, to: to.id, context: context.trim(), at: now }],
  };
}

export function moveToStage(task: Task, stage: FlowStage): Task {
  const current = FLOW_STAGES.indexOf(task.stage);
  const next = FLOW_STAGES.indexOf(stage);
  if (Math.abs(next - current) > 1) throw new DomainError("Uma tarefa avança ou volta uma etapa por vez");
  return { ...task, stage };
}
