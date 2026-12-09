import type { AgentMap, MapPosition } from "@spiral/domain";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ROLE_COLOR } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { dropTarget } from "./geometry.ts";
import { MapEdges } from "./MapEdges.tsx";
import { MapNodeView } from "./MapNodeView.tsx";
import { useCanvasView } from "./useCanvasView.ts";

/** Quanto o ponteiro precisa andar (px) para um clique virar arraste. */
const DRAG_THRESHOLD = 4;
const KEY_STEP = 24;
const ARROWS: Record<string, MapPosition> = {
  ArrowLeft: { x: -KEY_STEP, y: 0 },
  ArrowRight: { x: KEY_STEP, y: 0 },
  ArrowUp: { x: 0, y: -KEY_STEP },
  ArrowDown: { x: 0, y: KEY_STEP },
};

interface DragState {
  readonly id: string;
  readonly origin: MapPosition;
  readonly pos: MapPosition;
  readonly targetId: string | null;
}

interface Props {
  map: AgentMap;
  positions: Readonly<Record<string, MapPosition>>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Nó solto em lugar vazio: guarda a nova posição. */
  onPlace: (id: string, position: MapPosition) => void;
  /** Nó solto sobre outro: pede um handoff de `fromId` para `toId`. */
  onDrop: (fromId: string, toId: string) => void;
}

/** Canvas espacial: SVG para as conexões + HTML para os nós, com pan, zoom e arraste. */
export function MapCanvas({ map, positions, selectedId, onSelect, onPlace, onDrop }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { view, panning, backgroundHandlers, zoomBy, reset } = useCanvasView(containerRef);
  const [drag, setDrag] = useState<DragState | null>(null);
  /** Gesto em curso no nó; `last` fica null até o ponteiro passar do limite (senão é só um clique). */
  const gesture = useRef<{ id: string; pointerId: number; startX: number; startY: number; origin: MapPosition; last: DragState | null } | null>(null);

  const livePositions = drag ? { ...positions, [drag.id]: drag.pos } : positions;
  const dragging = drag && (drag.pos.x !== drag.origin.x || drag.pos.y !== drag.origin.y) ? drag : null;
  const draggedNode = dragging ? map.nodes.find((n) => n.agentId === dragging.id) : undefined;

  const nodeHandlers = (id: string) => ({
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      const origin = positions[id];
      if (origin) gesture.current = { id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin, last: null };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const g = gesture.current;
      if (!g || g.pointerId !== e.pointerId) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (!g.last && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      const pos = { x: g.origin.x + dx / view.k, y: g.origin.y + dy / view.k };
      g.last = { id: g.id, origin: g.origin, pos, targetId: dropTarget(g.id, pos, positions) };
      setDrag(g.last);
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      const g = gesture.current;
      if (!g || g.pointerId !== e.pointerId) return;
      gesture.current = null;
      const current = g.last;
      setDrag(null);
      if (!current) onSelect(g.id);
      else if (current.targetId) onDrop(g.id, current.targetId);
      else onPlace(g.id, current.pos);
    },
    onPointerCancel: () => {
      gesture.current = null;
      setDrag(null);
    },
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(id);
        return;
      }
      const step = ARROWS[e.key];
      const at = positions[id];
      if (!step || !at) return;
      e.preventDefault();
      onPlace(id, { x: at.x + step.x, y: at.y + step.y });
    },
  });

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[480px] touch-none overflow-hidden bg-root"
      style={{
        backgroundImage: "radial-gradient(circle, var(--color-border) 1px, transparent 1px)",
        backgroundSize: `${24 * view.k}px ${24 * view.k}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
        cursor: panning ? "grabbing" : "default",
      }}
      {...backgroundHandlers}
    >
      <div className="absolute top-0 left-0" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformOrigin: "0 0" }}>
        <MapEdges edges={map.edges} nodes={map.nodes} positions={livePositions} focusId={selectedId} />
        {dragging && draggedNode && (
          <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width="1" height="1" aria-hidden>
            <line
              className="drag-line"
              x1={dragging.origin.x}
              y1={dragging.origin.y}
              x2={dragging.pos.x}
              y2={dragging.pos.y}
              style={{ ["--agent-color" as string]: ROLE_COLOR[draggedNode.role] }}
            />
          </svg>
        )}
        {map.nodes.map((node) => (
          <MapNodeView
            key={node.agentId}
            node={node}
            position={livePositions[node.agentId] ?? { x: 0, y: 0 }}
            selected={selectedId === node.agentId}
            dragging={dragging?.id === node.agentId}
            dropTarget={dragging?.targetId === node.agentId}
            {...nodeHandlers(node.agentId)}
          />
        ))}
      </div>

      <div className="absolute top-3 right-3 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
        <Button variant="secondary" className="size-8 px-0" aria-label="Aproximar" onClick={() => zoomBy(1.25)}>+</Button>
        <Button variant="secondary" className="size-8 px-0" aria-label="Afastar" onClick={() => zoomBy(0.8)}>−</Button>
        <Button variant="secondary" className="size-8 px-0 text-xs" aria-label="Centralizar o mapa" onClick={reset}>⌖</Button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 flex max-w-xs flex-col gap-1 rounded-md border border-border-subtle bg-surface/90 px-3 py-2 text-[11px] text-tertiary">
        <span>Espessura da linha = volume de handoffs</span>
        <span>Linha tracejada animada = handoff nos últimos 30 min</span>
        <span>Arraste um agente sobre outro para transferir a tarefa atual</span>
      </div>

      {map.edges.length === 0 && (
        <p className="pointer-events-none absolute bottom-3 left-1/2 w-72 -translate-x-1/2 rounded-md border border-border bg-elevated px-3 py-2 text-center text-xs text-secondary md:bottom-16">
          Ainda não houve handoffs entre agentes. As conexões aparecem aqui depois do primeiro.
        </p>
      )}
    </div>
  );
}
