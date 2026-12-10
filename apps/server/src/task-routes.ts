import type { UseCases } from "@spiral/domain";
import type { Hono } from "hono";
import { autoRunInput, createTaskInput, readBody } from "./http/body.ts";
import type { Worker } from "./infrastructure/worker.ts";

/**
 * Fila autônoma: criar tarefa, rodar a próxima de um agente agora, ligar/desligar o trabalho sozinho
 * e ver o status do worker. As regras ficam nos casos de uso; aqui só traduz HTTP.
 */
export function registerTaskRoutes(app: Hono, deps: { useCases: UseCases; worker: Worker }) {
  app.post("/api/tasks", async (c) => c.json(await deps.useCases.createTask(createTaskInput(await readBody(c))), 201));

  app.post("/api/agents/:id/process", async (c) => c.json(await deps.worker.runNow(c.req.param("id"))));

  app.put("/api/agents/:id/autorun", async (c) =>
    c.json(await deps.useCases.setAutoRun(c.req.param("id"), autoRunInput(await readBody(c)))),
  );

  app.get("/api/worker", (c) => c.json(deps.worker.status()));
}
