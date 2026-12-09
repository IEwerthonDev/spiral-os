import type { AuditKind } from "@spiral/domain";
import { useMemo, useState } from "react";
import { Button } from "../../shared/ui/Button.tsx";
import { AuditFilters } from "./AuditFilters.tsx";
import { AuditItem } from "./AuditItem.tsx";
import { groupByDay } from "./labels.ts";
import { useAudit } from "./useAudit.ts";

function TimelineSkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <span className="sr-only">Carregando o audit log...</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="skeleton h-12 w-full" aria-hidden />
      ))}
    </div>
  );
}

export function AuditPage() {
  const [agentId, setAgentId] = useState<string | undefined>();
  const [kind, setKind] = useState<AuditKind | undefined>();
  const { items, status, error, hasMore, loadingMore, loadMore, retry } = useAudit({ agentId, kind });
  const groups = useMemo(() => groupByDay(items), [items]);
  const filtered = agentId !== undefined || kind !== undefined;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <AuditFilters agentId={agentId} kind={kind} onAgent={setAgentId} onKind={setKind} />
      <div className="flex flex-col gap-6 p-4 md:p-6">
        {status === "loading" && <TimelineSkeleton />}

        {status === "error" && items.length === 0 && (
          <div className="flex flex-col items-start gap-3" role="alert">
            <p className="text-sm text-secondary">{error}</p>
            <Button onClick={retry}>Tentar de novo</Button>
          </div>
        )}

        {status === "ready" && items.length === 0 && (
          <p className="rounded-lg border border-border-subtle bg-surface px-4 py-10 text-center text-sm text-tertiary">
            {filtered ? "Nenhum evento com estes filtros." : "Nada registrado ainda. Execuções, handoffs e aprovações dos agentes aparecem aqui."}
          </p>
        )}

        {status === "ready" &&
          groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h2 className="mb-2 font-mono text-[11px] uppercase text-tertiary">{group.label}</h2>
              <ul className="overflow-hidden rounded-lg border border-border-subtle bg-surface">
                {group.events.map((event) => (
                  <AuditItem key={event.id} event={event} />
                ))}
              </ul>
            </section>
          ))}

        {status === "ready" && error && (
          <p className="text-sm text-error" role="alert">
            {error}
          </p>
        )}

        {status === "ready" && hasMore && (
          <div className="flex justify-center">
            <Button variant="secondary" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? "Carregando..." : "Carregar mais"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
