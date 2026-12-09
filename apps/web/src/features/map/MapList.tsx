import type { AgentMap } from "@spiral/domain";
import { AgentAvatar, StatusBadge } from "../../shared/ui/agent.tsx";

interface Props {
  map: AgentMap;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Versão do mapa para telas pequenas: lista de agentes com suas conexões, sem canvas. */
export function MapList({ map, selectedId, onSelect }: Props) {
  const name = (id: string) => map.nodes.find((n) => n.agentId === id)?.name ?? id;
  return (
    <ul className="flex flex-col gap-3 p-4 pb-6">
      {map.nodes.map((node) => {
        const sends = map.edges.filter((e) => e.from === node.agentId);
        const receives = map.edges.filter((e) => e.to === node.agentId);
        return (
          <li key={node.agentId}>
            <button
              type="button"
              onClick={() => onSelect(node.agentId)}
              aria-pressed={selectedId === node.agentId}
              className={`status-transition flex w-full items-start gap-3 rounded-lg border bg-surface p-3 text-left ${selectedId === node.agentId ? "border-accent" : "border-border"}`}
            >
              <AgentAvatar name={node.name} role={node.role} status={node.status} size={40} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{node.name}</span>
                  <StatusBadge status={node.status} />
                </span>
                <span className="text-xs text-tertiary">{node.current ?? "Sem tarefa em execução"}</span>
                <span className="flex flex-col gap-0.5 text-xs text-secondary">
                  {sends.length === 0 && receives.length === 0 && <span className="text-tertiary">Sem conexões ainda</span>}
                  {sends.map((e) => (
                    <span key={`s-${e.to}`}>
                      → {name(e.to)} · {e.count} {e.count === 1 ? "handoff" : "handoffs"}
                      {e.active ? " · recente" : ""}
                    </span>
                  ))}
                  {receives.map((e) => (
                    <span key={`r-${e.from}`}>
                      ← {name(e.from)} · {e.count} {e.count === 1 ? "handoff" : "handoffs"}
                      {e.active ? " · recente" : ""}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
