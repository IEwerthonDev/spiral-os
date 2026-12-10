import type { AgentId } from "./agent.ts";
import { DomainError } from "./errors.ts";

export const AUDIT_KINDS = [
  "run",
  "handoff",
  "approval_requested",
  "approval_decided",
  "agent_created",
  "agent_updated",
  "agent_deleted",
  "stage_moved",
  "task_created",
  "error",
] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];

export function isAuditKind(value: unknown): value is AuditKind {
  return AUDIT_KINDS.some((k) => k === value);
}

/** Detalhes técnicos opcionais de um evento (execução de modelo, por exemplo). */
export interface AuditDetail {
  readonly model?: string;
  readonly durationMs?: number;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly input?: string;
  readonly output?: string;
}

/** Linha da timeline de auditoria: o que um agente fez e por quê. Só se acrescenta, nunca se altera. */
export interface AuditEvent {
  readonly id: string;
  readonly agentId: AgentId;
  readonly kind: AuditKind;
  readonly summary: string;
  readonly reasoning?: string;
  readonly detail?: AuditDetail;
  /** Agente de destino, nos eventos que envolvem outro agente (handoff). Alimenta o Mapa de Agentes. */
  readonly targetId?: AgentId;
  readonly at: Date;
}

export interface AuditQuery {
  readonly agentId?: AgentId;
  readonly kind?: AuditKind;
  /** Intervalo: `from` inclusivo, `to` exclusivo. */
  readonly from?: Date;
  readonly to?: Date;
  /** Cursor opaco devolvido por `nextCursor`. */
  readonly cursor?: string;
  readonly limit?: number;
}

export interface AuditPage {
  readonly items: AuditEvent[];
  /** Presente quando há mais eventos além desta página. */
  readonly nextCursor?: string;
}

export const AUDIT_DEFAULT_LIMIT = 30;
export const AUDIT_MAX_LIMIT = 100;

export function clampAuditLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return AUDIT_DEFAULT_LIMIT;
  return Math.min(AUDIT_MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

/** Posição de um evento na ordem (mais recente primeiro; empate decidido pelo id, decrescente). */
export interface AuditPosition {
  readonly at: string;
  readonly id: string;
}

export function encodeAuditCursor(event: Pick<AuditEvent, "at" | "id">): string {
  return btoa(JSON.stringify({ at: event.at.toISOString(), id: event.id }));
}

export function decodeAuditCursor(cursor: string): AuditPosition {
  try {
    const value: unknown = JSON.parse(atob(cursor));
    if (typeof value === "object" && value !== null && "at" in value && "id" in value) {
      const { at, id } = value;
      if (typeof at === "string" && typeof id === "string" && !Number.isNaN(Date.parse(at))) return { at, id };
    }
  } catch {
    // cai no erro de domínio abaixo
  }
  throw new DomainError("Cursor inválido");
}
