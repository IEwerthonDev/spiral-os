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
  /** Política: quando ligada, o worker do servidor pega e executa sozinho as tarefas "todo" deste agente. */
  readonly autoRun: boolean;
  readonly lastActivityAt: Date;
}

export interface CreateAgentInput {
  id: string;
  name: string;
  role: AgentRole;
  model: string;
  instructions?: string;
  permissions?: Partial<Permissions>;
  autoRun?: boolean;
  now?: Date;
}

function validateProfile(name: string, role: AgentRole, model: string): void {
  if (name.length < 2) throw new DomainError("Nome do agente precisa de ao menos 2 caracteres");
  if (!AGENT_ROLES.includes(role)) throw new DomainError(`Papel inválido: ${role}`);
  if (!model) throw new DomainError("Modelo é obrigatório");
}

/** Campos que a edição pode mudar; o que não vier fica como está. O id e o status nunca mudam por aqui. */
export interface UpdateAgentInput {
  name?: string;
  role?: AgentRole;
  model?: string;
  instructions?: string;
  permissions?: Partial<Permissions>;
  autoRun?: boolean;
}

/** Aplica uma edição validando com as mesmas regras da criação. */
export function updateAgent(agent: Agent, patch: UpdateAgentInput): Agent {
  const name = patch.name === undefined ? agent.name : patch.name.trim();
  const role = patch.role ?? agent.role;
  const model = patch.model === undefined ? agent.model : patch.model.trim();
  validateProfile(name, role, model);
  return {
    ...agent,
    name,
    role,
    model,
    instructions: patch.instructions === undefined ? agent.instructions : patch.instructions.trim(),
    permissions: { ...agent.permissions, ...patch.permissions },
    autoRun: patch.autoRun ?? agent.autoRun,
  };
}

/** Nomes (em português) dos campos que diferem entre duas versões do agente. */
export function changedAgentFields(before: Agent, after: Agent): string[] {
  const samePermissions = CAPABILITIES.every((c) => before.permissions[c] === after.permissions[c]);
  return [
    before.name !== after.name && "nome",
    before.role !== after.role && "papel",
    before.model !== after.model && "modelo",
    before.instructions !== after.instructions && "instruções",
    !samePermissions && "permissões",
    before.autoRun !== after.autoRun && "trabalho autônomo",
  ].filter((field): field is string => field !== false);
}

/** Factory: única porta de entrada para um Agent válido. */
export function createAgent(input: CreateAgentInput): Agent {
  const name = input.name.trim();
  validateProfile(name, input.role, input.model.trim());

  return {
    id: AgentId(input.id),
    name,
    role: input.role,
    model: input.model.trim(),
    instructions: input.instructions?.trim() ?? "",
    status: "idle",
    permissions: { ...DEFAULT_PERMISSIONS, ...input.permissions },
    autoRun: input.autoRun ?? false,
    lastActivityAt: input.now ?? new Date(),
  };
}

export function changeStatus(agent: Agent, status: AgentStatus, now = new Date()): Agent {
  return { ...agent, status, lastActivityAt: now };
}

export function can(agent: Agent, capability: Capability): PermissionLevel {
  return agent.permissions[capability];
}
