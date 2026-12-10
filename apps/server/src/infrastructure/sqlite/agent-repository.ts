import { AGENT_ROLES, AGENT_STATUSES, AgentId, type Agent, type AgentRepository, type Permissions } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, num, oneOf, text, toIso, type Row } from "./rows.ts";

function toAgent(row: Row): Agent {
  return {
    id: AgentId(text(row, "id")),
    name: text(row, "name"),
    role: oneOf(row, "role", AGENT_ROLES),
    model: text(row, "model"),
    instructions: text(row, "instructions"),
    status: oneOf(row, "status", AGENT_STATUSES),
    permissions: JSON.parse(text(row, "permissions")) as Permissions,
    autoRun: num(row, "auto_run") === 1,
    lastActivityAt: fromIso(text(row, "last_activity_at")),
  };
}

export class SqliteAgentRepository implements AgentRepository {
  constructor(private readonly db: DatabaseSync) {}

  async list(): Promise<Agent[]> {
    return this.db.prepare("SELECT * FROM agents ORDER BY rowid").all().map(toAgent);
  }

  async get(id: AgentId): Promise<Agent | undefined> {
    const row = this.db.prepare("SELECT * FROM agents WHERE id = ?").get(id);
    return row ? toAgent(row) : undefined;
  }

  async save(agent: Agent): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO agents (id, name, role, model, instructions, status, permissions, auto_run, last_activity_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role, model = excluded.model,
           instructions = excluded.instructions, status = excluded.status, permissions = excluded.permissions,
           auto_run = excluded.auto_run, last_activity_at = excluded.last_activity_at`,
      )
      .run(
        agent.id,
        agent.name,
        agent.role,
        agent.model,
        agent.instructions,
        agent.status,
        JSON.stringify(agent.permissions),
        agent.autoRun ? 1 : 0,
        toIso(agent.lastActivityAt),
      );
  }

  async remove(id: AgentId): Promise<void> {
    this.db.prepare("DELETE FROM agents WHERE id = ?").run(id);
  }
}
