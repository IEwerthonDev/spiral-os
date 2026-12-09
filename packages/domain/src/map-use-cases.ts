import { AUDIT_MAX_LIMIT, type AuditEvent } from "./audit.ts";
import { buildAgentMap, validateMapPositions, type AgentMap, type MapPosition } from "./map.ts";
import type { AgentRepository, AuditRepository, MapPositionRepository, TaskRepository, WorkloadRepository } from "./ports.ts";

export interface MapDeps {
  agents: AgentRepository;
  tasks: TaskRepository;
  audit: AuditRepository;
  workload: WorkloadRepository;
  mapPositions: MapPositionRepository;
  now?: () => Date;
}

/** Quantas páginas de handoffs do audit entram no mapa (limita o custo da agregação). */
const AUDIT_PAGES = 5;

async function auditHandoffs(audit: AuditRepository): Promise<AuditEvent[]> {
  const events: AuditEvent[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < AUDIT_PAGES; page++) {
    const result = await audit.list({ kind: "handoff", limit: AUDIT_MAX_LIMIT, ...(cursor ? { cursor } : {}) });
    events.push(...result.items);
    cursor = result.nextCursor;
    if (!cursor) break;
  }
  return events;
}

/** Casos de uso do Mapa de Agentes: agregação de conexões e posições dos nós. */
export function makeMapUseCases(deps: MapDeps) {
  const now = deps.now ?? (() => new Date());

  return {
    async getMap(): Promise<AgentMap> {
      const [agents, tasks, handoffs, workload, positions] = await Promise.all([
        deps.agents.list(),
        deps.tasks.list(),
        auditHandoffs(deps.audit),
        deps.workload.all(),
        deps.mapPositions.all(),
      ]);
      return buildAgentMap({ agents, tasks, auditHandoffs: handoffs, workload, positions, now: now() });
    },

    async savePositions(positions: Readonly<Record<string, MapPosition>>): Promise<Record<string, MapPosition>> {
      const agents = await deps.agents.list();
      const valid = validateMapPositions(positions, new Set(agents.map((a) => a.id)));
      await deps.mapPositions.save(valid);
      return deps.mapPositions.all();
    },
  };
}

export type MapUseCases = ReturnType<typeof makeMapUseCases>;
