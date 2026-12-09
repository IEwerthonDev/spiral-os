import type { AuditEvent, AuditKind } from "@spiral/domain";
import { request } from "./client.ts";
import type { Wire } from "./revive.ts";

export interface AuditFilters {
  agentId?: string;
  kind?: AuditKind;
}

export interface AuditPageData {
  items: AuditEvent[];
  nextCursor?: string;
}

const PAGE_SIZE = 30;

export async function fetchAudit(filters: AuditFilters, cursor?: string, signal?: AbortSignal): Promise<AuditPageData> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (filters.agentId) params.set("agent", filters.agentId);
  if (filters.kind) params.set("kind", filters.kind);
  if (cursor) params.set("cursor", cursor);
  const page = await request<{ items: Wire<AuditEvent>[]; nextCursor?: string }>(`/audit?${params}`, { signal });
  return {
    items: page.items.map((e) => ({ ...e, at: new Date(e.at) })),
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
  };
}
