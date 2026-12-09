import type { ActivityItem, AgentWorkload } from "./activity.ts";
import type { Agent, AgentId } from "./agent.ts";
import type { Approval } from "./approval.ts";
import type { AuditEvent, AuditPage, AuditQuery } from "./audit.ts";
import type { MapPosition } from "./map.ts";
import type { NotificationPreferences, ProviderConfig, ProviderId } from "./settings.ts";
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
  remove(id: string): Promise<void>;
}

export interface ApprovalRepository {
  pending(): Promise<Approval[]>;
  get(id: string): Promise<Approval | undefined>;
  save(approval: Approval): Promise<void>;
}

export interface ActivityRepository {
  /** Mais recentes primeiro. */
  recent(limit?: number): Promise<ActivityItem[]>;
  add(item: ActivityItem): Promise<void>;
}

export interface WorkloadRepository {
  /** Carga por id de agente. */
  all(): Promise<Record<string, AgentWorkload>>;
  save(agentId: AgentId, workload: AgentWorkload): Promise<void>;
  remove(agentId: AgentId): Promise<void>;
}

export interface AuditRepository {
  append(event: AuditEvent): Promise<void>;
  /** Mais recentes primeiro, com filtros e paginação por cursor. */
  list(query?: AuditQuery): Promise<AuditPage>;
}

export interface MapPositionRepository {
  /** Posição salva de cada nó do mapa, por id de agente. */
  all(): Promise<Record<string, MapPosition>>;
  /** Grava (ou atualiza) só as posições informadas. */
  save(positions: Readonly<Record<string, MapPosition>>): Promise<void>;
  remove(agentId: AgentId): Promise<void>;
}

export interface SettingsRepository {
  /** Só os provedores que o usuário salvou pela interface (o ambiente não entra aqui). */
  listProviders(): Promise<ProviderConfig[]>;
  getProvider(id: ProviderId): Promise<ProviderConfig | undefined>;
  saveProvider(config: ProviderConfig): Promise<void>;
  /** Preferências de notificação; padrão quando nunca salvas. */
  getNotifications(): Promise<NotificationPreferences>;
  saveNotifications(prefs: NotificationPreferences): Promise<void>;
}
