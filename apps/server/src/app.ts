import {
  DomainError,
  makeMapUseCases,
  makeSettingsUseCases,
  ModelProviderError,
  ModelRegistry,
  type MapUseCases,
  type SettingsUseCases,
  type UseCases,
} from "@spiral/domain";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { auditQuery } from "./http/audit-query.ts";
import { asBody, BadRequest, createAgentInput, readBody, str, teamTemplateInput, updateAgentInput } from "./http/body.ts";
import { envProviderConfigs } from "./infrastructure/models/registry.ts";
import type { Repositories } from "./infrastructure/sqlite/index.ts";
import { createWorker, type Worker } from "./infrastructure/worker.ts";
import { registerMapRoutes } from "./map-routes.ts";
import { registerModelRoutes } from "./model-routes.ts";
import { registerSettingsRoutes } from "./settings-routes.ts";
import { registerTaskRoutes } from "./task-routes.ts";

/** Camada HTTP fina: traduz request → caso de uso → JSON. Nenhuma regra de negócio aqui. */
export function createApp(
  deps: Repositories & {
    useCases: UseCases;
    models?: ModelRegistry;
    settingsUseCases?: SettingsUseCases;
    mapUseCases?: MapUseCases;
    /** Worker de tarefas; sem ele, um worker parado atende só o "processar agora". */
    worker?: Worker;
  },
) {
  const app = new Hono();
  app.use("/api/*", cors({ origin: (o) => (o?.startsWith("http://localhost") ? o : null) }));

  app.onError((err, c) => {
    if (err instanceof DomainError) return c.json({ error: err.message }, 422);
    if (err instanceof BadRequest) return c.json({ error: err.message }, 400);
    if (err instanceof ModelProviderError) return c.json({ error: err.message }, 502);
    console.error(err);
    return c.json({ error: "Erro interno" }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.get("/api/agents", async (c) => c.json(await deps.agents.list()));
  app.post("/api/agents", async (c) => c.json(await deps.useCases.registerAgent(createAgentInput(await readBody(c))), 201));
  app.put("/api/agents/:id", async (c) => c.json(await deps.useCases.updateAgent(c.req.param("id"), updateAgentInput(await readBody(c)))));
  app.delete("/api/agents/:id", async (c) =>
    c.json(await deps.useCases.deleteAgent(c.req.param("id"), { reassignTo: c.req.query("reassignTo") ?? "" })),
  );

  app.post("/api/onboarding/template", async (c) => {
    const { template, model } = teamTemplateInput(await readBody(c));
    return c.json(await deps.useCases.applyTeamTemplate(template, model !== undefined ? { model } : {}), 201);
  });

  app.get("/api/tasks", async (c) => c.json(await deps.tasks.list()));
  app.post("/api/tasks/:id/handoff", async (c) => {
    const body = asBody(await readBody(c));
    return c.json(await deps.useCases.handoff(c.req.param("id"), str(body, "to"), str(body, "context")));
  });
  app.post("/api/tasks/:id/stage", async (c) => {
    const body = asBody(await readBody(c));
    return c.json(await deps.useCases.moveTask(c.req.param("id"), str(body, "stage")));
  });

  registerTaskRoutes(app, {
    useCases: deps.useCases,
    worker: deps.worker ?? createWorker({ agents: deps.agents, useCases: deps.useCases, enabled: false }),
  });

  app.get("/api/approvals", async (c) => c.json(await deps.approvals.pending()));
  app.get("/api/approvals/:id", async (c) => c.json(await deps.useCases.getApproval(c.req.param("id"))));
  app.post("/api/approvals/:id/:decision{approved|rejected}", async (c) => {
    const decision = c.req.param("decision") === "approved" ? "approved" : "rejected";
    return c.json(await deps.useCases.decideApproval(c.req.param("id"), decision));
  });

  app.get("/api/activity", async (c) => c.json(await deps.activity.recent()));
  app.get("/api/audit", async (c) => c.json(await deps.audit.list(auditQuery((name) => c.req.query(name)))));
  app.get("/api/workload", async (c) => c.json(await deps.workload.all()));

  registerMapRoutes(app, { map: deps.mapUseCases ?? makeMapUseCases(deps) });

  const models = deps.models ?? new ModelRegistry();
  registerModelRoutes(app, { useCases: deps.useCases, models });
  registerSettingsRoutes(app, {
    models,
    settings: deps.settingsUseCases ?? makeSettingsUseCases({ settings: deps.settings, envProviders: () => envProviderConfigs({}) }),
  });

  return app;
}
