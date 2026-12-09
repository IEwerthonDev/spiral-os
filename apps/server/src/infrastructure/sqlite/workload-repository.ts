import type { AgentId, AgentWorkload, WorkloadRepository } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, num, optionalText, text, toIso, type Row } from "./rows.ts";

function toWorkload(row: Row): AgentWorkload {
  const current = optionalText(row, "current");
  const startedAt = optionalText(row, "started_at");
  return {
    ...(current !== undefined && { current }),
    ...(startedAt !== undefined && { startedAt: fromIso(startedAt) }),
    queue: num(row, "queue"),
    progress: num(row, "progress"),
  };
}

export class SqliteWorkloadRepository implements WorkloadRepository {
  constructor(private readonly db: DatabaseSync) {}

  async all(): Promise<Record<string, AgentWorkload>> {
    const rows = this.db.prepare("SELECT * FROM workload").all();
    return Object.fromEntries(rows.map((row) => [text(row, "agent_id"), toWorkload(row)]));
  }

  async save(agentId: AgentId, workload: AgentWorkload): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO workload (agent_id, current, started_at, queue, progress) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(agent_id) DO UPDATE SET current = excluded.current, started_at = excluded.started_at,
           queue = excluded.queue, progress = excluded.progress`,
      )
      .run(
        agentId,
        workload.current ?? null,
        workload.startedAt ? toIso(workload.startedAt) : null,
        workload.queue,
        workload.progress,
      );
  }

  async remove(agentId: AgentId): Promise<void> {
    this.db.prepare("DELETE FROM workload WHERE agent_id = ?").run(agentId);
  }
}
