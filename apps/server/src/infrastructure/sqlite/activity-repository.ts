import { AgentId, type ActivityItem, type ActivityRepository } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, text, toIso, type Row } from "./rows.ts";

const toItem = (row: Row): ActivityItem => ({
  id: text(row, "id"),
  agentId: AgentId(text(row, "agent_id")),
  text: text(row, "text"),
  at: fromIso(text(row, "at")),
});

export class SqliteActivityRepository implements ActivityRepository {
  constructor(private readonly db: DatabaseSync) {}

  async recent(limit = 50): Promise<ActivityItem[]> {
    return this.db.prepare("SELECT * FROM activity ORDER BY at DESC, rowid DESC LIMIT ?").all(limit).map(toItem);
  }

  async add(item: ActivityItem): Promise<void> {
    this.db
      .prepare("INSERT INTO activity (id, agent_id, text, at) VALUES (?, ?, ?, ?)")
      .run(item.id, item.agentId, item.text, toIso(item.at));
  }
}
