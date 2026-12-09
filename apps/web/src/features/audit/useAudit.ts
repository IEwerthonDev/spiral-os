import type { AuditEvent } from "@spiral/domain";
import { useCallback, useEffect, useState } from "react";
import { fetchAudit, type AuditFilters } from "../../shared/api/audit-api.ts";

export type AuditStatus = "loading" | "ready" | "error";

/** Carrega o audit log com filtros; trocar o filtro reinicia a lista, `loadMore` segue o cursor. */
export function useAudit(filters: AuditFilters) {
  const { agentId, kind } = filters;
  const [items, setItems] = useState<AuditEvent[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [status, setStatus] = useState<AuditStatus>("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    fetchAudit({ agentId, kind }, undefined, controller.signal).then(
      (page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
        setError(null);
        setStatus("ready");
      },
      (e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Falha ao carregar o audit log");
        setStatus("error");
      },
    );
    return () => controller.abort();
  }, [agentId, kind, attempt]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchAudit({ agentId, kind }, cursor);
      setItems((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar mais eventos");
    } finally {
      setLoadingMore(false);
    }
  }, [agentId, kind, cursor, loadingMore]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { items, status, error, hasMore: cursor !== undefined, loadingMore, loadMore, retry };
}
