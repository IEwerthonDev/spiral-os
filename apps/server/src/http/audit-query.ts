import { AgentId, isAuditKind, type AuditQuery } from "@spiral/domain";
import { BadRequest } from "./body.ts";

function parseDate(name: string, value: string | undefined): Date | undefined {
  if (value === undefined || value === "") return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new BadRequest(`Parâmetro "${name}" deve ser uma data ISO`);
  return date;
}

/** Converte a query string de GET /api/audit em AuditQuery; valores malformados viram 400. */
export function auditQuery(get: (name: string) => string | undefined): AuditQuery {
  const agent = get("agent");
  const kind = get("kind");
  const cursor = get("cursor");
  const limit = get("limit");
  const from = parseDate("from", get("from"));
  const to = parseDate("to", get("to"));
  if (kind && !isAuditKind(kind)) throw new BadRequest(`Tipo inválido: ${kind}`);
  if (limit && !/^\d+$/.test(limit)) throw new BadRequest('Parâmetro "limit" deve ser um número inteiro');
  return {
    ...(agent ? { agentId: AgentId(agent) } : {}),
    ...(kind && isAuditKind(kind) ? { kind } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(cursor ? { cursor } : {}),
    ...(limit ? { limit: Number(limit) } : {}),
  };
}
