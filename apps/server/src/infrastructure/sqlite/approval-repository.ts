import { AgentId, type Approval, type ApprovalRepository, type ApprovalState } from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, oneOf, text, toIso, type Row } from "./rows.ts";

const APPROVAL_STATES: readonly ApprovalState[] = ["pending", "approved", "rejected"];

function toApproval(row: Row): Approval {
  return {
    id: text(row, "id"),
    agentId: AgentId(text(row, "agent_id")),
    action: text(row, "action"),
    reasoning: text(row, "reasoning"),
    impact: text(row, "impact"),
    requestedAt: fromIso(text(row, "requested_at")),
    state: oneOf(row, "state", APPROVAL_STATES),
  };
}

export class SqliteApprovalRepository implements ApprovalRepository {
  constructor(private readonly db: DatabaseSync) {}

  async pending(): Promise<Approval[]> {
    return this.db.prepare("SELECT * FROM approvals WHERE state = 'pending' ORDER BY requested_at").all().map(toApproval);
  }

  async get(id: string): Promise<Approval | undefined> {
    const row = this.db.prepare("SELECT * FROM approvals WHERE id = ?").get(id);
    return row ? toApproval(row) : undefined;
  }

  async save(approval: Approval): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO approvals (id, agent_id, action, reasoning, impact, requested_at, state) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET agent_id = excluded.agent_id, action = excluded.action,
           reasoning = excluded.reasoning, impact = excluded.impact, requested_at = excluded.requested_at,
           state = excluded.state`,
      )
      .run(
        approval.id,
        approval.agentId,
        approval.action,
        approval.reasoning,
        approval.impact,
        toIso(approval.requestedAt),
        approval.state,
      );
  }
}
