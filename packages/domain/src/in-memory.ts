import type { Agent, AgentId } from "./agent.ts";
import type { Approval } from "./approval.ts";
import type { AgentRepository, ApprovalRepository, TaskRepository } from "./ports.ts";
import type { Task } from "./task.ts";

/** Adaptadores em memória: usados em testes, no seed da UI e como referência para novos adaptadores. */
export class InMemoryAgentRepository implements AgentRepository {
  private readonly items = new Map<string, Agent>();
  constructor(seed: Agent[] = []) { seed.forEach((a) => this.items.set(a.id, a)); }
  async list() { return [...this.items.values()]; }
  async get(id: AgentId) { return this.items.get(id); }
  async save(agent: Agent) { this.items.set(agent.id, agent); }
  async remove(id: AgentId) { this.items.delete(id); }
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly items = new Map<string, Task>();
  constructor(seed: Task[] = []) { seed.forEach((t) => this.items.set(t.id, t)); }
  async list() { return [...this.items.values()]; }
  async byOwner(ownerId: AgentId) { return [...this.items.values()].filter((t) => t.ownerId === ownerId); }
  async get(id: string) { return this.items.get(id); }
  async save(task: Task) { this.items.set(task.id, task); }
}

export class InMemoryApprovalRepository implements ApprovalRepository {
  private readonly items = new Map<string, Approval>();
  constructor(seed: Approval[] = []) { seed.forEach((a) => this.items.set(a.id, a)); }
  async pending() { return [...this.items.values()].filter((a) => a.state === "pending"); }
  async get(id: string) { return this.items.get(id); }
  async save(approval: Approval) { this.items.set(approval.id, approval); }
}
