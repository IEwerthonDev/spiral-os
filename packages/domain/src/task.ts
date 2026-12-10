import { AgentId, can, CAPABILITIES, type Agent, type Capability } from "./agent.ts";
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
  /** Instrução detalhada para o agente (o título sozinho é o mínimo). */
  readonly description?: string;
  /** Ação da tarefa: a permissão do agente para ela decide se executa, pede aprovação ou recusa. */
  readonly action?: Capability;
  /** Quem recebe a tarefa quando o agente terminar (handoff automático). */
  readonly nextAgentId?: AgentId;
  /** Saída do agente na última execução. */
  readonly result?: string;
  /** Motivo da falha (erro do modelo, ação bloqueada, aprovação rejeitada). */
  readonly error?: string;
}

export interface CreateTaskInput {
  id: string;
  title: string;
  ownerId: string;
  stage: string;
  description?: string;
  action?: string;
  nextAgentId?: string;
}

/** Factory: única porta de entrada para uma Task nova válida (sempre começa em "todo"). */
export function createTask(input: CreateTaskInput): Task {
  const title = input.title.trim();
  if (title.length < 2) throw new DomainError("O título da tarefa precisa de ao menos 2 caracteres");
  if (!isFlowStage(input.stage)) throw new DomainError(`Etapa inválida: ${input.stage}`);
  const ownerId = AgentId(input.ownerId);
  const description = input.description?.trim();
  const rawAction = input.action?.trim();
  const action = rawAction ? CAPABILITIES.find((c) => c === rawAction) : undefined;
  if (rawAction && !action) throw new DomainError(`Ação inválida: ${rawAction}`);
  const nextAgentId = input.nextAgentId?.trim() ? AgentId(input.nextAgentId) : undefined;
  if (nextAgentId === ownerId) throw new DomainError("O próximo agente precisa ser outro");

  return {
    id: input.id,
    title,
    ownerId,
    stage: input.stage,
    status: "todo",
    handoffs: [],
    ...(description ? { description } : {}),
    ...(action ? { action } : {}),
    ...(nextAgentId ? { nextAgentId } : {}),
  };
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

/**
 * Reatribui uma tarefa porque o dono vai ser excluído. Fica registrada como handoff na tarefa, mas não
 * exige a permissão de handoff (a decisão é do humano). Tarefa aberta volta para a fila do novo dono;
 * tarefa concluída continua concluída.
 */
export function reassignTask(task: Task, from: Agent, to: Agent, reason: string, now = new Date()): Task {
  if (task.ownerId !== from.id) throw new DomainError("Só o agente dono pode ter a tarefa reatribuída");
  if (from.id === to.id) throw new DomainError("O agente que recebe precisa ser outro");
  return {
    ...task,
    ownerId: to.id,
    status: task.status === "done" ? "done" : "todo",
    handoffs: [...task.handoffs, { from: from.id, to: to.id, context: reason.trim(), at: now }],
  };
}

export function moveToStage(task: Task, stage: FlowStage): Task {
  const current = FLOW_STAGES.indexOf(task.stage);
  const next = FLOW_STAGES.indexOf(stage);
  if (Math.abs(next - current) > 1) throw new DomainError("Uma tarefa avança ou volta uma etapa por vez");
  return { ...task, stage };
}

/** Etapa seguinte do fluxo (undefined na última). */
export function nextStageOf(stage: FlowStage): FlowStage | undefined {
  return FLOW_STAGES[FLOW_STAGES.indexOf(stage) + 1];
}

/** Dono padrão de uma etapa: o agente que tem mais tarefas nela (empate: o primeiro a aparecer). */
export function stageOwner(tasks: readonly Task[], stage: FlowStage): AgentId | undefined {
  const counts = new Map<AgentId, number>();
  for (const t of tasks) if (t.stage === stage) counts.set(t.ownerId, (counts.get(t.ownerId) ?? 0) + 1);
  let best: AgentId | undefined;
  let max = 0;
  for (const [id, n] of counts) {
    if (n > max) {
      best = id;
      max = n;
    }
  }
  return best;
}
