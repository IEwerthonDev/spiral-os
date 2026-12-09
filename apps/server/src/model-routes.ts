import { AgentId, DomainError, runAgentTask, type AgentRepository, type ModelRegistry } from "@spiral/domain";
import type { Hono } from "hono";

/** Rotas de modelos: listar provedores/modelos e executar uma tarefa com o modelo do agente. */
export function registerModelRoutes(app: Hono, deps: { agents: AgentRepository; models: ModelRegistry }) {
  app.get("/api/models", async (c) => c.json(await deps.models.listAll()));

  app.post("/api/agents/:id/run", async (c) => {
    const body = await c.req.json<unknown>().catch(() => undefined);
    const input = typeof body === "object" && body !== null && "input" in body ? body.input : undefined;
    if (typeof input !== "string") throw new DomainError("Envie { input: string }");

    const agent = await deps.agents.get(AgentId(c.req.param("id")));
    if (!agent) throw new DomainError("Agente não encontrado");
    return c.json(await runAgentTask(agent, input, { models: deps.models, signal: c.req.raw.signal }));
  });
}
