import type { AgentId, Capability } from "./agent.ts";
import { DomainError } from "./errors.ts";
import type { AgentRunResult } from "./run-agent.ts";

export type ApprovalState = "pending" | "approved" | "rejected";

/** Execução de agente guardada até o humano decidir; ao aprovar, recebe `result` ou `error`. */
export interface ApprovalRun {
  readonly input: string;
  readonly capability: Capability;
  readonly result?: AgentRunResult;
  readonly error?: string;
}

/** Ação de um agente que precisa do humano antes de acontecer. */
export interface Approval {
  readonly id: string;
  readonly agentId: AgentId;
  readonly action: string;
  readonly reasoning: string;
  readonly impact: string;
  readonly requestedAt: Date;
  readonly state: ApprovalState;
  /** Presente quando a aprovação nasceu de um pedido de execução (POST /api/agents/:id/run). */
  readonly run?: ApprovalRun;
  /** Tarefa da fila que está esperando esta decisão (nasceu de processNextTask). */
  readonly taskId?: string;
}

export function decide(approval: Approval, decision: "approved" | "rejected"): Approval {
  if (approval.state !== "pending") throw new DomainError("Esta aprovação já foi decidida");
  return { ...approval, state: decision };
}

/** Faixa de urgência usada pela UI (approval pulse). */
export function urgency(approval: Approval, now = new Date()): "low" | "medium" | "high" {
  const minutes = (now.getTime() - approval.requestedAt.getTime()) / 60_000;
  if (minutes >= 15) return "high";
  if (minutes >= 5) return "medium";
  return "low";
}
