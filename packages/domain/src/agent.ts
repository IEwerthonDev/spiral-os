import { DomainError } from "./errors.ts";

export type AgentId = string & { readonly __brand: "AgentId" };
export const AgentId = (value: string): AgentId => {
  if (!value.trim()) throw new DomainError("AgentId não pode ser vazio");
  return value as AgentId;
};

export const AGENT_ROLES = ["vendas", "atendimento", "conteudo", "operacoes"] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

export const AGENT_STATUSES = ["working", "idle", "approval", "error"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

/** Nível de autonomia de uma capacidade do agente. */
export type PermissionLevel = "autonomous" | "approval" | "blocked";

export const CAPABILITIES = [
  "send_email",
  "edit_crm",
  "publish_content",
  "spend_money",
  "access_files",
  "handoff",
] as const;
export type Capability = (typeof CAPABILITIES)[number];
export type Permissions = Readonly<Record<Capability, PermissionLevel>>;

export const DEFAULT_PERMISSIONS: Permissions = {
  send_email: "approval",
  edit_crm: "autonomous",
  publish_content: "approval",
  spend_money: "blocked",
  access_files: "autonomous",
  handoff: "autonomous",
};

export interface Agent {
  readonly id: AgentId;
  readonly name: string;
  readonly role: AgentRole;
  readonly model: string;
  readonly instructions: string;
  readonly status: AgentStatus;
  readonly permissions: Permissions;
  readonly lastActivityAt: Date;
}

export interface CreateAgentInput {
  id: string;
  name: string;
  role: AgentRole;
  model: string;
  instructions?: string;
  permissions?: Partial<Permissions>;
  now?: Date;
}

/** Factory: única porta de entrada para um Agent válido. */
export function createAgent(input: CreateAgentInput): Agent {
  const name = input.name.trim();
  if (name.length < 2) throw new DomainError("Nome do agente precisa de ao menos 2 caracteres");
  if (!AGENT_ROLES.includes(input.role)) throw new DomainError(`Papel inválido: ${input.role}`);
  if (!input.model.trim()) throw new DomainError("Modelo é obrigatório");

  return {
    id: AgentId(input.id),
    name,
    role: input.role,
    model: input.model.trim(),
    instructions: input.instructions?.trim() ?? "",
    status: "idle",
    permissions: { ...DEFAULT_PERMISSIONS, ...input.permissions },
    lastActivityAt: input.now ?? new Date(),
  };
}

export function changeStatus(agent: Agent, status: AgentStatus, now = new Date()): Agent {
  return { ...agent, status, lastActivityAt: now };
}

export function can(agent: Agent, capability: Capability): PermissionLevel {
  return agent.permissions[capability];
}
