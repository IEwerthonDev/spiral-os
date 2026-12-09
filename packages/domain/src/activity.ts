import type { Agent, AgentId } from "./agent.ts";

/** Item do feed de atividade (ex: handoffs recentes). Read model: só registra o que aconteceu. */
export interface ActivityItem {
  readonly id: string;
  readonly agentId: AgentId;
  readonly text: string;
  readonly at: Date;
}

/** Carga de trabalho atual de um agente, exibida nas estações e no roster. */
export interface AgentWorkload {
  readonly current?: string;
  readonly startedAt?: Date;
  readonly queue: number;
  /** Progresso da tarefa atual, de 0 a 1. */
  readonly progress: number;
}

export const EMPTY_WORKLOAD: AgentWorkload = { queue: 0, progress: 0 };

/** Texto padrão do feed para um handoff: "contexto → destino". */
export function handoffActivity(id: string, from: Agent, to: Agent, context: string, at: Date): ActivityItem {
  return { id, agentId: from.id, text: `${context.trim()} → ${to.name}`, at };
}
