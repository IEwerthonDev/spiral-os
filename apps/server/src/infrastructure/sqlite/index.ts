import type {
  ActivityRepository,
  AgentRepository,
  ApprovalRepository,
  TaskRepository,
  WorkloadRepository,
} from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { SqliteActivityRepository } from "./activity-repository.ts";
import { SqliteAgentRepository } from "./agent-repository.ts";
import { SqliteApprovalRepository } from "./approval-repository.ts";
import { SqliteTaskRepository } from "./task-repository.ts";
import { SqliteWorkloadRepository } from "./workload-repository.ts";

export { IN_MEMORY, openDatabase, resolveDbPath } from "./database.ts";

export interface Repositories {
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  activity: ActivityRepository;
  workload: WorkloadRepository;
}

export function createSqliteRepositories(db: DatabaseSync): Repositories {
  return {
    agents: new SqliteAgentRepository(db),
    tasks: new SqliteTaskRepository(db),
    approvals: new SqliteApprovalRepository(db),
    activity: new SqliteActivityRepository(db),
    workload: new SqliteWorkloadRepository(db),
  };
}
