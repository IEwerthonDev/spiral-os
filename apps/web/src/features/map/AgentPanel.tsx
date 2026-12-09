import type { AuditEvent, MapInteraction, MapNode } from "@spiral/domain";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { fetchAudit } from "../../shared/api/audit-api.ts";
import { relativeTime as ago } from "../../shared/lib/time.ts";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL, StatusBadge } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { KIND_LABEL } from "../audit/labels.ts";

interface Props {
  node: MapNode;
  nodes: readonly MapNode[];
  interactions: readonly MapInteraction[];
  /** Muda quando o mapa recarrega, para renovar os eventos. */
  version: unknown;
  onClose: () => void;
  onIntervene: () => void;
}

function Conversation({ node, nodes, interactions }: Pick<Props, "node" | "nodes" | "interactions">) {
  const name = (id: string) => nodes.find((n) => n.agentId === id)?.name ?? id;
  const mine = interactions.filter((i) => i.from === node.agentId || i.to === node.agentId);
  if (mine.length === 0) {
    return <p className="text-sm text-tertiary">{node.name} ainda não trocou handoffs com outros agentes.</p>;
  }
  return (
    <ol className="flex flex-col gap-3">
      {mine.slice(0, 12).map((i) => {
        const sent = i.from === node.agentId;
        const other = nodes.find((n) => n.agentId === (sent ? i.to : i.from));
        return (
          <li key={i.id} className="flex gap-2.5">
            {other ? <AgentAvatar name={other.name} role={other.role} status="idle" size={28} /> : <span className="size-7" />}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-semibold">
                  {sent ? `${node.name} → ${name(i.to)}` : `${name(i.from)} → ${node.name}`}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-tertiary">{ago(i.at)}</span>
              </div>
              <p className="rounded-md bg-elevated px-2.5 py-1.5 text-sm text-secondary">{i.context}</p>
              {i.taskTitle && <span className="text-[11px] text-tertiary">Tarefa: {i.taskTitle}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function RecentEvents({ agentId, version }: { agentId: string; version: unknown }) {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAudit({ agentId }, undefined, controller.signal).then(
      (page) => {
        setEvents(page.items.slice(0, 5));
        setFailed(false);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [agentId, version]);

  if (failed && !events) return <p className="text-sm text-tertiary">Não foi possível carregar os eventos.</p>;
  if (!events) return <div className="skeleton h-10 w-full" role="status" aria-label="Carregando eventos" />;
  if (events.length === 0) return <p className="text-sm text-tertiary">Sem eventos registrados.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col gap-0.5 border-l border-border pl-3">
          <span className="text-sm">{e.summary}</span>
          <span className="font-mono text-[11px] text-tertiary">
            {KIND_LABEL[e.kind]} · {ago(e.at)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Painel lateral (bottom sheet no celular) com a conversa do agente: handoffs trocados e eventos recentes. */
export function AgentPanel({ node, nodes, interactions, version, onClose, onIntervene }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      aria-label={`Conversa de ${node.name}`}
      className="fixed inset-x-0 bottom-14 z-20 flex max-h-[75vh] flex-col overflow-hidden rounded-t-[10px] border-t border-border bg-surface shadow-2xl md:static md:max-h-none md:w-[340px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none"
    >
      <header className="flex items-center gap-3 border-b border-border-subtle p-4">
        <AgentAvatar name={node.name} role={node.role} status={node.status} size={40} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-[15px] font-semibold">{node.name}</h2>
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: ROLE_COLOR[node.role] }}>{ROLE_LABEL[node.role]}</span>
            <StatusBadge status={node.status} />
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar painel" className="btn flex size-7 items-center justify-center rounded-[4px] bg-elevated text-secondary hover:bg-hover hover:text-primary">
          ×
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        <p className="text-sm text-secondary">
          {node.current ?? "Nenhuma tarefa em execução agora."}
          <span className="block font-mono text-[11px] text-tertiary">
            {node.queue} na fila · {node.openTasks} {node.openTasks === 1 ? "tarefa aberta" : "tarefas abertas"}
          </span>
        </p>

        <section>
          <h3 className="mb-2 font-mono text-[11px] text-tertiary">CONVERSA</h3>
          <Conversation node={node} nodes={nodes} interactions={interactions} />
        </section>

        <section>
          <h3 className="mb-2 font-mono text-[11px] text-tertiary">EVENTOS RECENTES</h3>
          <RecentEvents agentId={node.agentId} version={version} />
        </section>
      </div>

      <footer className="flex gap-2 border-t border-border-subtle p-3">
        <Link
          to={`/agentes/${encodeURIComponent(node.agentId)}`}
          className="btn inline-flex h-8 flex-1 items-center justify-center rounded-[5px] border border-border bg-elevated text-sm hover:bg-hover"
        >
          Abrir mesa
        </Link>
        <Button className="flex-1" onClick={onIntervene}>
          Intervir
        </Button>
      </footer>
    </aside>
  );
}
