import type { AgentStatus, MapNode, MapPosition } from "@spiral/domain";
import type { KeyboardEvent, PointerEvent } from "react";
import { AgentAvatar, StatusBadge } from "../../shared/ui/agent.tsx";

const STATUS_TEXT: Record<AgentStatus, string> = {
  working: "trabalhando",
  idle: "ocioso",
  approval: "aguardando aprovação",
  error: "com erro",
};

interface Props {
  node: MapNode;
  position: MapPosition;
  selected: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
}

/** Um agente no canvas: avatar com glow, nome, status em texto e a tarefa atual. */
export function MapNodeView({ node, position, selected, dragging, dropTarget, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onKeyDown }: Props) {
  const queue = node.queue > 0 ? ` · ${node.queue} na fila` : "";
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${node.name}, ${STATUS_TEXT[node.status]}. Enter abre a conversa, setas movem o nó.`}
      // A posição do nó é o centro do avatar (64px de altura), não do bloco com os textos: as conexões ancoram nele.
      className="absolute w-44 -translate-x-1/2 -translate-y-8 touch-none select-none"
      style={{ left: position.x, top: position.y, zIndex: dragging ? 20 : selected ? 10 : 1, cursor: dragging ? "grabbing" : "grab" }}
      data-node-id={node.agentId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      <div
        className="agent-node status-transition flex flex-col items-center gap-1.5 text-center"
        data-dragging={dragging ? "" : undefined}
        data-drop-target={dropTarget ? "" : undefined}
      >
        <span className={`rounded-full p-1 ${selected ? "ring-2 ring-accent" : ""}`}>
          <AgentAvatar name={node.name} role={node.role} status={node.status} size={56} />
        </span>
        <span className="text-sm font-semibold">{node.name}</span>
        <StatusBadge status={node.status} />
        <span className="line-clamp-2 max-w-full text-[11px] leading-snug text-tertiary">
          {node.current ?? "Sem tarefa em execução"}
          {queue}
        </span>
      </div>
    </div>
  );
}
