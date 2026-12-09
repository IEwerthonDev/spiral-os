import type { AgentWorkload } from "./activity.ts";
import type { Agent, AgentId, AgentRole, AgentStatus } from "./agent.ts";
import type { AuditEvent } from "./audit.ts";
import { DomainError } from "./errors.ts";
import type { Task } from "./task.ts";

/** Um handoff recente deixa a conexão "ativa" (partículas fluindo) por este tempo. */
export const MAP_ACTIVE_WINDOW_MS = 30 * 60_000;
/** Handoff registrado na tarefa e no audit log quase ao mesmo tempo é o mesmo evento. */
const SAME_EVENT_TOLERANCE_MS = 2_000;
/** Limite das coordenadas do canvas (unidades do mundo, não pixels da tela). */
export const MAP_COORD_LIMIT = 5_000;
export const MAP_INTERACTION_LIMIT = 50;

export interface MapPosition {
  readonly x: number;
  readonly y: number;
}

export interface MapNode {
  readonly agentId: AgentId;
  readonly name: string;
  readonly role: AgentRole;
  readonly status: AgentStatus;
  /** Tarefa em execução agora, se houver. */
  readonly current?: string;
  readonly queue: number;
  /** De 0 a 1. */
  readonly progress: number;
  /** Tarefas do agente que ainda não terminaram. */
  readonly openTasks: number;
  /** Só presente quando o usuário já arrastou o nó; senão a tela escolhe um layout. */
  readonly position?: MapPosition;
}

/** Conexão dirigida: quantos handoffs foram de `from` para `to`. */
export interface MapEdge {
  readonly from: AgentId;
  readonly to: AgentId;
  readonly count: number;
  readonly lastAt: Date;
  readonly active: boolean;
}

/** Um handoff individual: a "conversa" entre dois agentes. */
export interface MapInteraction {
  readonly id: string;
  readonly from: AgentId;
  readonly to: AgentId;
  readonly context: string;
  readonly at: Date;
  readonly taskTitle?: string;
}

export interface AgentMap {
  readonly nodes: MapNode[];
  readonly edges: MapEdge[];
  /** Mais recentes primeiro. */
  readonly interactions: MapInteraction[];
}

export interface MapSources {
  readonly agents: readonly Agent[];
  readonly workload: Readonly<Record<string, AgentWorkload>>;
  readonly tasks: readonly Task[];
  /** Eventos de audit do tipo handoff (os que trazem o destino em `targetId`). */
  readonly auditHandoffs: readonly AuditEvent[];
  readonly positions: Readonly<Record<string, MapPosition>>;
  readonly now: Date;
}

function collectInteractions(tasks: readonly Task[], events: readonly AuditEvent[], known: ReadonlySet<string>): MapInteraction[] {
  const fromTasks: MapInteraction[] = tasks.flatMap((task) =>
    task.handoffs.map((h) => ({
      id: `${task.id}@${h.at.toISOString()}`,
      from: h.from,
      to: h.to,
      context: h.context,
      at: h.at,
      taskTitle: task.title,
    })),
  );
  const fromAudit: MapInteraction[] = events.flatMap((e) => {
    if (e.kind !== "handoff" || !e.targetId) return [];
    const duplicate = fromTasks.some(
      (i) => i.from === e.agentId && i.to === e.targetId && Math.abs(i.at.getTime() - e.at.getTime()) <= SAME_EVENT_TOLERANCE_MS,
    );
    return duplicate ? [] : [{ id: e.id, from: e.agentId, to: e.targetId, context: e.reasoning ?? e.summary, at: e.at }];
  });
  return [...fromTasks, ...fromAudit]
    .filter((i) => known.has(i.from) && known.has(i.to) && i.from !== i.to)
    .sort((a, b) => b.at.getTime() - a.at.getTime() || (a.id < b.id ? 1 : -1));
}

function toEdges(interactions: readonly MapInteraction[], now: Date): MapEdge[] {
  const byPair = new Map<string, { from: AgentId; to: AgentId; count: number; lastAt: Date }>();
  for (const i of interactions) {
    const key = `${i.from}\u0000${i.to}`;
    const current = byPair.get(key);
    if (!current) byPair.set(key, { from: i.from, to: i.to, count: 1, lastAt: i.at });
    else byPair.set(key, { ...current, count: current.count + 1, lastAt: i.at > current.lastAt ? i.at : current.lastAt });
  }
  return [...byPair.values()]
    .map((e) => ({ ...e, active: now.getTime() - e.lastAt.getTime() <= MAP_ACTIVE_WINDOW_MS }))
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
}

/** Monta o mapa a partir do que realmente aconteceu: handoffs das tarefas e do audit log. */
export function buildAgentMap(src: MapSources): AgentMap {
  const known = new Set<string>(src.agents.map((a) => a.id));
  const interactions = collectInteractions(src.tasks, src.auditHandoffs, known);
  const nodes: MapNode[] = src.agents.map((a) => {
    const load = src.workload[a.id];
    const position = src.positions[a.id];
    return {
      agentId: a.id,
      name: a.name,
      role: a.role,
      status: a.status,
      ...(load?.current !== undefined && { current: load.current }),
      queue: load?.queue ?? 0,
      progress: load?.progress ?? 0,
      openTasks: src.tasks.filter((t) => t.ownerId === a.id && t.status !== "done").length,
      ...(position && { position }),
    };
  });
  return { nodes, edges: toEdges(interactions, src.now), interactions: interactions.slice(0, MAP_INTERACTION_LIMIT) };
}

/** Garante que só agentes existentes ganham posição e que as coordenadas são números razoáveis. */
export function validateMapPositions(
  positions: Readonly<Record<string, MapPosition>>,
  knownAgentIds: ReadonlySet<string>,
): Record<string, MapPosition> {
  const entries = Object.entries(positions);
  if (entries.length === 0) throw new DomainError("Informe ao menos uma posição");
  for (const [id, p] of entries) {
    if (!knownAgentIds.has(id)) throw new DomainError(`Agente não encontrado: ${id}`);
    const ok = (n: number) => Number.isFinite(n) && Math.abs(n) <= MAP_COORD_LIMIT;
    if (!ok(p.x) || !ok(p.y)) throw new DomainError(`Posição fora do mapa para ${id}`);
  }
  return Object.fromEntries(entries.map(([id, p]) => [id, { x: p.x, y: p.y }]));
}
