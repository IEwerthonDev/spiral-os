import {
  AgentId,
  AUDIT_KINDS,
  clampAuditLimit,
  decodeAuditCursor,
  encodeAuditCursor,
  type AuditDetail,
  type AuditEvent,
  type AuditPage,
  type AuditQuery,
  type AuditRepository,
} from "@spiral/domain";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { fromIso, oneOf, optionalText, text, toIso, type Row } from "./rows.ts";

function toEvent(row: Row): AuditEvent {
  const reasoning = optionalText(row, "reasoning");
  const detail = optionalText(row, "detail");
  const targetId = optionalText(row, "target_id");
  return {
    id: text(row, "id"),
    agentId: AgentId(text(row, "agent_id")),
    kind: oneOf(row, "kind", AUDIT_KINDS),
    summary: text(row, "summary"),
    ...(reasoning !== undefined && { reasoning }),
    // O detalhe é gravado só por este repositório, então o JSON tem o formato de AuditDetail.
    ...(detail !== undefined && { detail: JSON.parse(detail) as AuditDetail }),
    ...(targetId !== undefined && { targetId: AgentId(targetId) }),
    at: fromIso(text(row, "at")),
  };
}

export class SqliteAuditRepository implements AuditRepository {
  constructor(private readonly db: DatabaseSync) {}

  async append(event: AuditEvent): Promise<void> {
    this.db
      .prepare("INSERT INTO audit_events (id, agent_id, kind, summary, reasoning, detail, target_id, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(
        event.id,
        event.agentId,
        event.kind,
        event.summary,
        event.reasoning ?? null,
        event.detail ? JSON.stringify(event.detail) : null,
        event.targetId ?? null,
        toIso(event.at),
      );
  }

  async list(query: AuditQuery = {}): Promise<AuditPage> {
    const limit = clampAuditLimit(query.limit);
    const where: string[] = [];
    const args: SQLInputValue[] = [];
    if (query.agentId !== undefined) {
      where.push("agent_id = ?");
      args.push(query.agentId);
    }
    if (query.kind !== undefined) {
      where.push("kind = ?");
      args.push(query.kind);
    }
    if (query.from) {
      where.push("at >= ?");
      args.push(toIso(query.from));
    }
    if (query.to) {
      where.push("at < ?");
      args.push(toIso(query.to));
    }
    if (query.cursor) {
      const after = decodeAuditCursor(query.cursor);
      where.push("(at < ? OR (at = ? AND id < ?))");
      args.push(after.at, after.at, after.id);
    }
    const clause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    // Busca um a mais para saber se existe próxima página.
    const rows = this.db
      .prepare(`SELECT * FROM audit_events ${clause} ORDER BY at DESC, id DESC LIMIT ?`)
      .all(...args, limit + 1)
      .map(toEvent);
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    return rows.length > limit && last ? { items, nextCursor: encodeAuditCursor(last) } : { items };
  }
}
