import type { MapEdge, MapNode, MapPosition } from "@spiral/domain";
import { relativeTime as ago } from "../../shared/lib/time.ts";
import { ROLE_COLOR } from "../../shared/ui/agent.tsx";
import { edgeGeometry, edgeKey, edgeWidth } from "./geometry.ts";

const PARTICLE_DELAYS = ["0s", "-1s", "-2s"];

interface Props {
  edges: readonly MapEdge[];
  nodes: readonly MapNode[];
  positions: Readonly<Record<string, MapPosition>>;
  /** Realça as conexões do agente selecionado e apaga as demais. */
  focusId: string | null;
}

/** Conexões entre agentes. Espessura = volume; tracejado animado + partículas = handoff recente. */
export function MapEdges({ edges, nodes, positions, focusId }: Props) {
  const byId = new Map(nodes.map((n) => [n.agentId, n]));
  return (
    <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width="1" height="1" aria-hidden>
      <defs>
        <marker id="map-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
        </marker>
      </defs>
      {edges.map((edge) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        const a = positions[edge.from];
        const b = positions[edge.to];
        const geometry = a && b ? edgeGeometry(a, b) : null;
        if (!from || !to || !geometry) return null;
        const color = ROLE_COLOR[from.role];
        const dimmed = focusId !== null && edge.from !== focusId && edge.to !== focusId;
        const width = edgeWidth(edge.count);
        const label = `${from.name} → ${to.name}: ${edge.count} ${edge.count === 1 ? "handoff" : "handoffs"}, último ${ago(edge.lastAt)}`;
        return (
          <g
            key={edgeKey(edge)}
            className={edge.active ? "connection-flow" : undefined}
            style={{ color, opacity: dimmed ? 0.15 : 1, transition: "opacity 300ms ease-out" }}
            data-active={edge.active ? "" : undefined}
          >
            <title>{label}</title>
            <path
              d={geometry.path}
              fill="none"
              stroke="currentColor"
              strokeWidth={width}
              strokeLinecap="round"
              opacity={edge.active ? 0.9 : 0.35}
              markerEnd="url(#map-arrow)"
              className={edge.active ? "connection-active" : undefined}
              style={edge.active ? { filter: `drop-shadow(0 0 4px ${color})` } : undefined}
            />
            {edge.active &&
              PARTICLE_DELAYS.map((delay) => (
                <circle key={delay} r={3} fill="currentColor" className="flow-particle" style={{ offsetPath: `path('${geometry.path}')`, animationDelay: delay }} />
              ))}
            <g transform={`translate(${geometry.label.x} ${geometry.label.y})`}>
              <rect x={-11} y={-9} width={22} height={18} rx={9} fill="var(--color-surface)" stroke="currentColor" strokeOpacity={0.5} />
              <text textAnchor="middle" dy="0.34em" fontSize={11} fill="var(--color-secondary)" fontFamily="var(--font-mono)">
                {edge.count}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
