import { AgentId, CAPABILITIES, FLOW_STAGES, type Handoff, type Task, type TaskRepository, type TaskStatus } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, oneOf, optionalText, text, toIso, type Row } from "./rows.ts";

const TASK_STATUSES: readonly TaskStatus[] = ["todo", "in_progress", "awaiting_approval", "done", "error"];

/** Formato do handoff dentro da coluna JSON: datas viram string ISO. */
interface StoredHandoff {
  from: string;
  to: string;
  context: string;
  at: string;
}

const encodeHandoffs = (handoffs: readonly Handoff[]): string =>
  JSON.stringify(handoffs.map((h): StoredHandoff => ({ from: h.from, to: h.to, context: h.context, at: toIso(h.at) })));

const decodeHandoffs = (json: string): Handoff[] =>
  (JSON.parse(json) as StoredHandoff[]).map((h) => ({
    from: AgentId(h.from),
    to: AgentId(h.to),
    context: h.context,
    at: fromIso(h.at),
  }));

function toTask(row: Row): Task {
  const description = optionalText(row, "description");
  const action = optionalText(row, "action");
  const nextAgentId = optionalText(row, "next_agent_id");
  const result = optionalText(row, "result");
  const error = optionalText(row, "error");
  return {
    id: text(row, "id"),
    title: text(row, "title"),
    ownerId: AgentId(text(row, "owner_id")),
    stage: oneOf(row, "stage", FLOW_STAGES),
    status: oneOf(row, "status", TASK_STATUSES),
    handoffs: decodeHandoffs(text(row, "handoffs")),
    ...(description !== undefined && { description }),
    ...(action !== undefined && { action: oneOf(row, "action", CAPABILITIES) }),
    ...(nextAgentId !== undefined && { nextAgentId: AgentId(nextAgentId) }),
    ...(result !== undefined && { result }),
    ...(error !== undefined && { error }),
  };
}

export class SqliteTaskRepository implements TaskRepository {
  constructor(private readonly db: DatabaseSync) {}

  async list(): Promise<Task[]> {
    return this.db.prepare("SELECT * FROM tasks ORDER BY rowid").all().map(toTask);
  }

  async byOwner(ownerId: AgentId): Promise<Task[]> {
    return this.db.prepare("SELECT * FROM tasks WHERE owner_id = ? ORDER BY rowid").all(ownerId).map(toTask);
  }

  async get(id: string): Promise<Task | undefined> {
    const row = this.db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    return row ? toTask(row) : undefined;
  }

  async save(task: Task): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO tasks (id, title, owner_id, stage, status, handoffs, description, action, next_agent_id, result, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, owner_id = excluded.owner_id,
           stage = excluded.stage, status = excluded.status, handoffs = excluded.handoffs,
           description = excluded.description, action = excluded.action, next_agent_id = excluded.next_agent_id,
           result = excluded.result, error = excluded.error`,
      )
      .run(
        task.id,
        task.title,
        task.ownerId,
        task.stage,
        task.status,
        encodeHandoffs(task.handoffs),
        task.description ?? null,
        task.action ?? null,
        task.nextAgentId ?? null,
        task.result ?? null,
        task.error ?? null,
      );
  }

  async remove(id: string): Promise<void> {
    this.db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  }
}
