import {
  AgentId,
  CAPABILITIES,
  type AgentRunResult,
  type Approval,
  type ApprovalRepository,
  type ApprovalRun,
  type ApprovalState,
} from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { fromIso, oneOf, optionalText, text, toIso, type Row } from "./rows.ts";

const APPROVAL_STATES: readonly ApprovalState[] = ["pending", "approved", "rejected"];

function toRun(row: Row): ApprovalRun | undefined {
  const input = optionalText(row, "run_input");
  if (input === undefined) return undefined;
  const result = optionalText(row, "run_result");
  const error = optionalText(row, "run_error");
  return {
    input,
    capability: oneOf(row, "run_capability", CAPABILITIES),
    // O resultado é gravado só por este repositório, então o JSON tem o formato de AgentRunResult.
    ...(result !== undefined && { result: JSON.parse(result) as AgentRunResult }),
    ...(error !== undefined && { error }),
  };
}

function toApproval(row: Row): Approval {
  const run = toRun(row);
  const taskId = optionalText(row, "task_id");
  return {
    id: text(row, "id"),
    agentId: AgentId(text(row, "agent_id")),
    action: text(row, "action"),
    reasoning: text(row, "reasoning"),
    impact: text(row, "impact"),
    requestedAt: fromIso(text(row, "requested_at")),
    state: oneOf(row, "state", APPROVAL_STATES),
    ...(run && { run }),
    ...(taskId !== undefined && { taskId }),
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
    const run = approval.run;
    this.db
      .prepare(
        `INSERT INTO approvals (id, agent_id, action, reasoning, impact, requested_at, state,
           run_input, run_capability, run_result, run_error, task_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET agent_id = excluded.agent_id, action = excluded.action,
           reasoning = excluded.reasoning, impact = excluded.impact, requested_at = excluded.requested_at,
           state = excluded.state, run_input = excluded.run_input, run_capability = excluded.run_capability,
           run_result = excluded.run_result, run_error = excluded.run_error, task_id = excluded.task_id`,
      )
      .run(
        approval.id,
        approval.agentId,
        approval.action,
        approval.reasoning,
        approval.impact,
        toIso(approval.requestedAt),
        approval.state,
        run?.input ?? null,
        run?.capability ?? null,
        run?.result ? JSON.stringify(run.result) : null,
        run?.error ?? null,
        approval.taskId ?? null,
      );
  }
}
