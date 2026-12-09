import type { ActivityItem, AgentWorkload } from "./activity.ts";
import type { Agent, AgentId } from "./agent.ts";
import type { Approval } from "./approval.ts";
import type { MapPosition } from "./map.ts";
import { clampAuditLimit, decodeAuditCursor, encodeAuditCursor, type AuditEvent, type AuditPage, type AuditQuery } from "./audit.ts";
import type {
  ActivityRepository,
  AgentRepository,
  ApprovalRepository,
  AuditRepository,
  MapPositionRepository,
  SettingsRepository,
  TaskRepository,
  WorkloadRepository,
} from "./ports.ts";
import { DEFAULT_NOTIFICATIONS, type NotificationPreferences, type ProviderConfig, type ProviderId } from "./settings.ts";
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
  async remove(id: string) { this.items.delete(id); }
}

export class InMemoryApprovalRepository implements ApprovalRepository {
  private readonly items = new Map<string, Approval>();
  constructor(seed: Approval[] = []) { seed.forEach((a) => this.items.set(a.id, a)); }
  async pending() { return [...this.items.values()].filter((a) => a.state === "pending"); }
  async get(id: string) { return this.items.get(id); }
  async save(approval: Approval) { this.items.set(approval.id, approval); }
}

export class InMemoryActivityRepository implements ActivityRepository {
  private items: ActivityItem[];
  constructor(seed: ActivityItem[] = []) { this.items = [...seed]; }
  async recent(limit = 50) { return [...this.items].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit); }
  async add(item: ActivityItem) { this.items = [...this.items, item]; }
}

export class InMemoryWorkloadRepository implements WorkloadRepository {
  private readonly items = new Map<string, AgentWorkload>();
  constructor(seed: Record<string, AgentWorkload> = {}) { Object.entries(seed).forEach(([id, w]) => this.items.set(id, w)); }
  async all() { return Object.fromEntries(this.items); }
  async save(agentId: AgentId, workload: AgentWorkload) { this.items.set(agentId, workload); }
  async remove(agentId: AgentId) { this.items.delete(agentId); }
}

export class InMemoryAuditRepository implements AuditRepository {
  private items: AuditEvent[] = [];
  async append(event: AuditEvent) { this.items = [...this.items, event]; }
  async list(query: AuditQuery = {}): Promise<AuditPage> {
    const limit = clampAuditLimit(query.limit);
    const after = query.cursor ? decodeAuditCursor(query.cursor) : undefined;
    const ordered = this.items
      .filter((e) => query.agentId === undefined || e.agentId === query.agentId)
      .filter((e) => query.kind === undefined || e.kind === query.kind)
      .filter((e) => query.from === undefined || e.at >= query.from)
      .filter((e) => query.to === undefined || e.at < query.to)
      .sort((a, b) => b.at.getTime() - a.at.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
      .filter((e) => {
        if (!after) return true;
        const iso = e.at.toISOString();
        return iso < after.at || (iso === after.at && e.id < after.id);
      });
    const items = ordered.slice(0, limit);
    const last = items[items.length - 1];
    return ordered.length > limit && last ? { items, nextCursor: encodeAuditCursor(last) } : { items };
  }
}

export class InMemoryMapPositionRepository implements MapPositionRepository {
  private items: Record<string, MapPosition> = {};
  async all() { return { ...this.items }; }
  async save(positions: Readonly<Record<string, MapPosition>>) { this.items = { ...this.items, ...positions }; }
  async remove(agentId: AgentId) { this.items = Object.fromEntries(Object.entries(this.items).filter(([id]) => id !== agentId)); }
}

export class InMemorySettingsRepository implements SettingsRepository {
  private readonly providers = new Map<ProviderId, ProviderConfig>();
  private notifications: NotificationPreferences = DEFAULT_NOTIFICATIONS;
  async listProviders() { return [...this.providers.values()]; }
  async getProvider(id: ProviderId) { return this.providers.get(id); }
  async saveProvider(config: ProviderConfig) { this.providers.set(config.providerId, config); }
  async getNotifications() { return this.notifications; }
  async saveNotifications(prefs: NotificationPreferences) { this.notifications = prefs; }
}
