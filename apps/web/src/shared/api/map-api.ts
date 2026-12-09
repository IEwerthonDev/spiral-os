import type { AgentMap, MapPosition } from "@spiral/domain";
import { request } from "./client.ts";
import type { Wire } from "./revive.ts";

export async function fetchMap(signal?: AbortSignal): Promise<AgentMap> {
  const map = await request<Wire<AgentMap>>("/map", { signal });
  return {
    nodes: map.nodes,
    edges: map.edges.map((e) => ({ ...e, lastAt: new Date(e.lastAt) })),
    interactions: map.interactions.map((i) => ({ ...i, at: new Date(i.at) })),
  };
}

export async function saveMapPositions(positions: Record<string, MapPosition>): Promise<void> {
  await request<Record<string, MapPosition>>("/map/positions", { method: "PUT", body: { positions } });
}
