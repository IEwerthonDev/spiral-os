import { CAPABILITIES, type AgentRole, type CreateAgentInput, type MapPosition, type NewTaskInput, type PermissionLevel, type Permissions, type ProviderPatch, type UpdateAgentInput } from "@spiral/domain";
import type { Context } from "hono";

/** Corpo de requisição malformado (tipos errados, campo faltando). Vira 400; regra de negócio continua no domínio (422). */
export class BadRequest extends Error {
  override readonly name = "BadRequest";
}

type Body = Record<string, unknown>;

export async function readBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new BadRequest("Corpo JSON inválido");
  }
}

export function asBody(value: unknown): Body {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new BadRequest("Corpo JSON inválido");
  return value as Body;
}

export function str(body: Body, key: string): string {
  const value = body[key];
  if (typeof value !== "string") throw new BadRequest(`Campo "${key}" deve ser texto`);
  return value;
}

function optionalStr(body: Body, key: string): string | undefined {
  return body[key] === undefined ? undefined : str(body, key);
}

function optionalBool(body: Body, key: string): boolean | undefined {
  const value = body[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new BadRequest(`Campo "${key}" deve ser verdadeiro ou falso`);
  return value;
}

/** Corpo de PUT /api/agents/:id/autorun: `{ enabled: boolean }`. */
export function autoRunInput(raw: unknown): boolean {
  const enabled = optionalBool(asBody(raw), "enabled");
  if (enabled === undefined) throw new BadRequest('Campo "enabled" deve ser verdadeiro ou falso');
  return enabled;
}

/** Corpo de POST /api/tasks. Etapa, ação e agentes inválidos passam adiante: o domínio recusa (422). */
export function createTaskInput(raw: unknown): NewTaskInput {
  const body = asBody(raw);
  const description = optionalStr(body, "description");
  const action = body.action === null ? undefined : optionalStr(body, "action");
  const nextAgentId = body.nextAgentId === null ? undefined : optionalStr(body, "nextAgentId");
  return {
    title: str(body, "title"),
    ownerId: str(body, "ownerId"),
    stage: str(body, "stage"),
    ...(description !== undefined && { description }),
    ...(action !== undefined && { action }),
    ...(nextAgentId !== undefined && { nextAgentId }),
  };
}

const LEVELS: readonly PermissionLevel[] = ["autonomous", "approval", "blocked"];

function permissions(value: unknown): Partial<Permissions> | undefined {
  if (value === undefined) return undefined;
  const out: Partial<Record<keyof Permissions, PermissionLevel>> = {};
  for (const [key, level] of Object.entries(asBody(value))) {
    const cap = CAPABILITIES.find((c) => c === key);
    const lvl = LEVELS.find((l) => l === level);
    if (!cap || !lvl) throw new BadRequest(`Permissão inválida: ${key}`);
    out[cap] = lvl;
  }
  return out;
}

export function createAgentInput(raw: unknown): CreateAgentInput {
  const body = asBody(raw);
  const role = str(body, "role");
  const instructions = optionalStr(body, "instructions");
  const perms = permissions(body.permissions);
  const autoRun = optionalBool(body, "autoRun");
  return {
    id: str(body, "id"),
    name: str(body, "name"),
    // Papel desconhecido passa adiante: o domínio é quem recusa (422).
    role: role as AgentRole,
    model: str(body, "model"),
    ...(instructions !== undefined && { instructions }),
    ...(perms !== undefined && { permissions: perms }),
    ...(autoRun !== undefined && { autoRun }),
  };
}

/** Corpo de PUT /api/agents/:id: só os campos enviados mudam; papel inválido passa adiante e o domínio recusa (422). */
export function updateAgentInput(raw: unknown): UpdateAgentInput {
  const body = asBody(raw);
  const name = optionalStr(body, "name");
  const role = optionalStr(body, "role");
  const model = optionalStr(body, "model");
  const instructions = optionalStr(body, "instructions");
  const perms = permissions(body.permissions);
  const autoRun = optionalBool(body, "autoRun");
  return {
    ...(name !== undefined && { name }),
    ...(role !== undefined && { role: role as AgentRole }),
    ...(model !== undefined && { model }),
    ...(instructions !== undefined && { instructions }),
    ...(perms !== undefined && { permissions: perms }),
    ...(autoRun !== undefined && { autoRun }),
  };
}

/** Corpo de POST /api/onboarding/template: `{ template, model? }`. */
export function teamTemplateInput(raw: unknown): { template: string; model?: string } {
  const body = asBody(raw);
  const model = optionalStr(body, "model");
  return { template: str(body, "template"), ...(model !== undefined && { model }) };
}

/** Corpo de PUT /api/map/positions: `{ positions: { [agentId]: { x, y } } }`. Limites e existência dos agentes ficam no domínio. */
export function mapPositionsInput(raw: unknown): Record<string, MapPosition> {
  const out: Record<string, MapPosition> = {};
  for (const [id, value] of Object.entries(asBody(asBody(raw).positions))) {
    const p = asBody(value);
    if (typeof p.x !== "number" || typeof p.y !== "number") throw new BadRequest(`Posição de "${id}" deve ter x e y numéricos`);
    out[id] = { x: p.x, y: p.y };
  }
  return out;
}

/** Texto, `null` (remover) ou ausente (manter). */
function nullableStr(body: Body, key: string): string | null | undefined {
  return body[key] === null ? null : optionalStr(body, key);
}

export function providerPatch(raw: unknown): ProviderPatch {
  const body = asBody(raw);
  if (body.enabled !== undefined && typeof body.enabled !== "boolean") throw new BadRequest('Campo "enabled" deve ser verdadeiro ou falso');
  const baseUrl = nullableStr(body, "baseUrl");
  const apiKey = nullableStr(body, "apiKey");
  return {
    ...(body.enabled !== undefined && { enabled: body.enabled }),
    ...(baseUrl !== undefined && { baseUrl }),
    ...(apiKey !== undefined && { apiKey }),
  };
}
