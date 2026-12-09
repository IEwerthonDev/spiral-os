import type { Agent } from "@spiral/domain";
import { motion } from "motion/react";
import { Link } from "react-router";
import { minutesSince } from "../../shared/lib/time.ts";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL, StatusBadge } from "../../shared/ui/agent.tsx";

function relativeTime(date: Date): string {
  const m = minutesSince(date);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.floor(h / 24)} d`;
}

interface AgentCardProps {
  agent: Agent;
  taskCount: number;
  /** Tarefa em andamento, revelada ao passar o mouse. */
  current?: string;
}

export function AgentCard({ agent, taskCount, current }: AgentCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="status-transition group relative flex flex-col overflow-hidden rounded-lg border border-border bg-surface hover:border-accent/40 hover:bg-elevated"
    >
      <Link to={`/agentes/${agent.id}`} className="block p-4 pb-3">
        <span className="absolute inset-y-0 left-0 w-0.5" style={{ background: ROLE_COLOR[agent.role] }} aria-hidden />
        <div className="flex items-start gap-3">
          <AgentAvatar name={agent.name} role={agent.role} status={agent.status} size={40} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-sm font-semibold text-primary">{agent.name}</h2>
              <StatusBadge status={agent.status} />
            </div>
            <p className="text-xs text-secondary">{ROLE_LABEL[agent.role]}</p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-tertiary">{agent.model}</p>
          </div>
        </div>

        <dl className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
          <div>
            <dt className="text-tertiary">Tarefas</dt>
            <dd className="font-mono text-primary">{taskCount}</dd>
          </div>
          <div className="text-right">
            <dt className="text-tertiary">Última atividade</dt>
            <dd className="font-mono text-secondary">{relativeTime(agent.lastActivityAt)}</dd>
          </div>
        </dl>
      </Link>
      <div className="flex justify-end border-t border-border-subtle px-4 py-2">
        <Link
          to={`/agentes/${encodeURIComponent(agent.id)}/editar`}
          aria-label={`Editar ${agent.name}`}
          className="rounded-[4px] px-2 py-1 text-xs text-secondary hover:bg-hover hover:text-primary"
        >
          Editar
        </Link>
      </div>

      {/* Abaixo do Editar, para a revelação ao passar o mouse não mover o botão. */}
      <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out group-focus-within:grid-rows-[1fr] group-hover:grid-rows-[1fr]">
        <p className="overflow-hidden px-4 text-xs text-secondary">
          <span className="block border-t border-border-subtle py-3">{current ?? "Sem tarefa em andamento"}</span>
        </p>
      </div>
    </motion.div>
  );
}
