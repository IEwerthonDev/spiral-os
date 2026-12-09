import type { Agent } from "@spiral/domain";
import { Link } from "react-router";
import type { AgentWorkload } from "../../shared/state/seed.ts";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL, StatusBadge } from "../../shared/ui/agent.tsx";
import { minutesSince } from "../../shared/lib/time.ts";

export function StationCard({ agent, workload }: { agent: Agent; workload?: AgentWorkload }) {
  const color = ROLE_COLOR[agent.role];
  const active = workload?.current;
  const progress = Math.round((workload?.progress ?? 0) * 100);
  return (
    <Link
      to={`/agentes/${agent.id}`}
      className="status-transition flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 hover:bg-elevated"
      style={{ borderTop: `2px solid ${color}` }}
    >
      <div className="flex items-center gap-3">
        <AgentAvatar name={agent.name} role={agent.role} status={agent.status} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-primary">{agent.name}</div>
          <div className="text-xs text-tertiary">{ROLE_LABEL[agent.role]}</div>
        </div>
        <StatusBadge status={agent.status} />
      </div>
      {active ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-secondary">{active}</p>
          <div className="h-1 overflow-hidden rounded-full bg-hover" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progress}%`, background: color }} />
          </div>
          <div className="flex justify-between font-mono text-[11px] text-tertiary">
            <span>{workload?.startedAt ? `há ${minutesSince(workload.startedAt)} min` : ""}</span>
            <span>fila: {workload?.queue ?? 0}</span>
          </div>
        </div>
      ) : (
        <div className="py-2">
          <p className="text-sm text-tertiary">Nenhuma tarefa ativa</p>
          <p className="font-mono text-[11px] text-tertiary">fila: {workload?.queue ?? 0}</p>
        </div>
      )}
    </Link>
  );
}