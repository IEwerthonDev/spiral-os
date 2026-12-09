import type { AgentId, MapPosition, MapPositionRepository } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { num, text } from "./rows.ts";

export class SqliteMapPositionRepository implements MapPositionRepository {
  constructor(private readonly db: DatabaseSync) {}

  async all(): Promise<Record<string, MapPosition>> {
    const rows = this.db.prepare("SELECT agent_id, x, y FROM map_positions").all();
    return Object.fromEntries(rows.map((row) => [text(row, "agent_id"), { x: num(row, "x"), y: num(row, "y") }]));
  }

  async save(positions: Readonly<Record<string, MapPosition>>): Promise<void> {
    const upsert = this.db.prepare(
      "INSERT INTO map_positions (agent_id, x, y) VALUES (?, ?, ?) ON CONFLICT(agent_id) DO UPDATE SET x = excluded.x, y = excluded.y",
    );
    this.db.exec("BEGIN");
    try {
      for (const [agentId, p] of Object.entries(positions)) upsert.run(agentId, p.x, p.y);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  async remove(agentId: AgentId): Promise<void> {
    this.db.prepare("DELETE FROM map_positions WHERE agent_id = ?").run(agentId);
  }
}
