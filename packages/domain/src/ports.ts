import type { Agent, AgentId } from "./agent.ts";
import type { Approval } from "./approval.ts";
import type { Task } from "./task.ts";

/** Portas (interfaces) que a infraestrutura implementa. O domínio não conhece banco nem HTTP. */
export interface AgentRepository {
  list(): Promise<Agent[]>;
  get(id: AgentId): Promise<Agent | undefined>;
  save(agent: Agent): Promise<void>;
  remove(id: AgentId): Promise<void>;
}

export interface TaskRepository {
  list(): Promise<Task[]>;
  byOwner(ownerId: AgentId): Promise<Task[]>;
  get(id: string): Promise<Task | undefined>;
  save(task: Task): Promise<void>;
}

export interface ApprovalRepository {
  pending(): Promise<Approval[]>;
  get(id: string): Promise<Approval | undefined>;
  save(approval: Approval): Promise<void>;
}
