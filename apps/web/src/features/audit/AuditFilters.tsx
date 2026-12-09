import { AUDIT_KINDS, type AuditKind } from "@spiral/domain";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { KIND_FILTER_LABEL } from "./labels.ts";

interface Props {
  agentId: string | undefined;
  kind: AuditKind | undefined;
  onAgent: (id: string | undefined) => void;
  onKind: (kind: AuditKind | undefined) => void;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-sm px-2.5 py-1 text-[11px] outline outline-1 -outline-offset-1 transition-colors ${
        active ? "bg-accent-muted text-accent outline-accent" : "text-tertiary outline-border hover:text-secondary"
      }`}
    >
      {children}
    </button>
  );
}

export function AuditFilters({ agentId, kind, onAgent, onKind }: Props) {
  const { agents } = useWorkspace();
  return (
    <div className="flex flex-col gap-3 border-b border-border-subtle px-4 py-3 md:flex-row md:items-center md:px-6">
      <h1 className="text-sm font-semibold text-primary">Audit Log</h1>
      <div className="flex flex-1 flex-wrap items-center gap-2 md:justify-end" role="group" aria-label="Filtrar por tipo">
        <Chip active={kind === undefined} onClick={() => onKind(undefined)}>
          Todos
        </Chip>
        {AUDIT_KINDS.map((k) => (
          <Chip key={k} active={kind === k} onClick={() => onKind(k)}>
            {KIND_FILTER_LABEL[k]}
          </Chip>
        ))}
      </div>
      <label className="flex items-center gap-2 text-[11px] text-tertiary">
        Agente
        <select
          value={agentId ?? ""}
          onChange={(e) => onAgent(e.target.value || undefined)}
          className="h-7 rounded-sm border border-border bg-surface px-2 text-xs text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          <option value="">Todos</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
