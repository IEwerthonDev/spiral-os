import type { MapEdge, MapPosition } from "@spiral/domain";

/** Raio do nó (avatar + respiro) nas unidades do mundo; as arestas começam na borda dele. */
export const NODE_RADIUS = 34;
/** Distância (mundo) abaixo da qual um nó arrastado "cai" sobre outro. */
export const DROP_DISTANCE = 64;

const BEND = 30;

/** Layout inicial em círculo, para nós que o usuário ainda não arrastou. */
export function defaultPosition(index: number, total: number): MapPosition {
  const radius = Math.max(170, total * 48);
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(1, total);
  return { x: Math.round(radius * Math.cos(angle)), y: Math.round(radius * Math.sin(angle)) };
}

export interface EdgeGeometry {
  /** Atributo `d` da curva, já começando e terminando na borda dos nós. */
  readonly path: string;
  readonly label: MapPosition;
}

const unit = (dx: number, dy: number) => {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};

/**
 * Curva quadrática de `a` para `b`. O arco sempre fica do mesmo lado de quem vai, então
 * as conexões A→B e B→A saem por lados opostos e não se sobrepõem.
 */
export function edgeGeometry(a: MapPosition, b: MapPosition): EdgeGeometry | null {
  if (Math.hypot(b.x - a.x, b.y - a.y) < NODE_RADIUS * 2) return null;
  const dir = unit(b.x - a.x, b.y - a.y);
  const control = { x: (a.x + b.x) / 2 - dir.y * BEND * 2, y: (a.y + b.y) / 2 + dir.x * BEND * 2 };
  const fromA = unit(control.x - a.x, control.y - a.y);
  const fromB = unit(control.x - b.x, control.y - b.y);
  const start = { x: a.x + fromA.x * NODE_RADIUS, y: a.y + fromA.y * NODE_RADIUS };
  const end = { x: b.x + fromB.x * (NODE_RADIUS + 8), y: b.y + fromB.y * (NODE_RADIUS + 8) };
  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    label: { x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x, y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y },
  };
}

/** Espessura pelo volume de handoffs. */
export const edgeWidth = (count: number): number => 1.5 + Math.min(count, 12) * 0.5;

export const edgeKey = (e: Pick<MapEdge, "from" | "to">): string => `${e.from}>${e.to}`;

/** Nó mais próximo de `pos` (exceto `selfId`) dentro do alcance de drop. */
export function dropTarget(selfId: string, pos: MapPosition, positions: Readonly<Record<string, MapPosition>>): string | null {
  let best: { id: string; dist: number } | null = null;
  for (const [id, p] of Object.entries(positions)) {
    if (id === selfId) continue;
    const dist = Math.hypot(p.x - pos.x, p.y - pos.y);
    if (dist <= DROP_DISTANCE && (!best || dist < best.dist)) best = { id, dist };
  }
  return best?.id ?? null;
}
