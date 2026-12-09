import { DomainError, ModelProviderError, ModelRegistry, type UseCases, type AgentRepository, type TaskRepository, type ApprovalRepository } from "@spiral/domain";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { registerModelRoutes } from "./model-routes.ts";

/** Camada HTTP fina: traduz request → caso de uso → JSON. Nenhuma regra de negócio aqui. */
export function createApp(deps: {
  useCases: UseCases;
  agents: AgentRepository;
  tasks: TaskRepository;
  approvals: ApprovalRepository;
  models?: ModelRegistry;
}) {
  const app = new Hono();
  app.use("/api/*", cors({ origin: (o) => (o?.startsWith("http://localhost") ? o : null) }));

  app.onError((err, c) => {
    if (err instanceof DomainError) return c.json({ error: err.message }, 422);
    if (err instanceof ModelProviderError) return c.json({ error: err.message }, 502);
    console.error(err);
    return c.json({ error: "Erro interno" }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.get("/api/agents", async (c) => c.json(await deps.agents.list()));
  app.post("/api/agents", async (c) => c.json(await deps.useCases.registerAgent(await c.req.json()), 201));
  app.get("/api/tasks", async (c) => c.json(await deps.tasks.list()));
  app.post("/api/tasks/:id/handoff", async (c) => {
    const { to, context } = await c.req.json<{ to: string; context: string }>();
    return c.json(await deps.useCases.handoff(c.req.param("id"), to, context));
  });
  app.get("/api/approvals", async (c) => c.json(await deps.approvals.pending()));
  app.post("/api/approvals/:id/:decision{approved|rejected}", async (c) =>
    c.json(await deps.useCases.decideApproval(c.req.param("id"), c.req.param("decision") as "approved" | "rejected")),
  );
  registerModelRoutes(app, { agents: deps.agents, models: deps.models ?? new ModelRegistry() });

  return app;
}
