import type { MapUseCases } from "@spiral/domain";
import type { Context, Hono } from "hono";
import { BadRequest, mapPositionsInput } from "./http/body.ts";

/** Rotas do Mapa de Agentes: grafo agregado (nós, conexões, conversa) e posições dos nós. */
export function registerMapRoutes(app: Hono, deps: { map: MapUseCases }) {
  const readJson = async (c: Context): Promise<unknown> => {
    try {
      return await c.req.json();
    } catch {
      throw new BadRequest("Corpo JSON inválido");
    }
  };

  app.get("/api/map", async (c) => c.json(await deps.map.getMap()));
  app.put("/api/map/positions", async (c) => c.json(await deps.map.savePositions(mapPositionsInput(await readJson(c)))));
}
