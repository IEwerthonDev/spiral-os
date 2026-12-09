import type {
  ActivityRepository,
  AgentRepository,
  ApprovalRepository,
  AuditRepository,
  SettingsRepository,
  TaskRepository,
  WorkloadRepository,
} from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { SqliteActivityRepository } from "./activity-repository.ts";
import { SqliteAgentRepository } from "./agent-repository.ts";
import { SqliteApprovalRepository } from "./approval-repository.ts";
import { SqliteAuditRepository } from "./audit-repository.ts";
import { SqliteSettingsRepository } from "./settings-repository.ts";
import { SqliteTaskRepository } from "./task-repository.ts";
import { SqliteWorkloadRepository } from "./workload-repository.ts";

export { IN_MEMORY, openDatabase, resolveDbPath } from "./database.ts";

export interface Repositories {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  activity: ActivityRepository;
  audit: AuditRepository;
  workload: WorkloadRepository;
  settings: SettingsRepository;
}

export function createSqliteRepositories(db: DatabaseSync): Repositories {
  return {
    agents: new SqliteAgentRepository(db),
    tasks: new SqliteTaskRepository(db),
    approvals: new SqliteApprovalRepository(db),
    activity: new SqliteActivityRepository(db),
    audit: new SqliteAuditRepository(db),
    workload: new SqliteWorkloadRepository(db),
    settings: new SqliteSettingsRepository(db),
  };
}
