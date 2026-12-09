import { CAPABILITIES, DomainError, type Capability, type ModelRegistry, type UseCases } from "@spiral/domain";
import type { Hono } from "hono";

function parseAction(value: unknown): Capability | undefined {
  if (value === undefined || value === null) return undefined;
  const action = CAPABILITIES.find((c) => c === value);
  if (!action) throw new DomainError(`Ação inválida: ${String(value)}`);
  return action;
}

/**
 * Rotas de modelos: listar provedores/modelos e executar uma tarefa com o modelo do agente.
 * Com `action`, a permissão do agente decide: 200 executa, 202 aguarda aprovação, 422 bloqueado.
 */
export function registerModelRoutes(app: Hono, deps: { useCases: UseCases; models: ModelRegistry }) {
  app.get("/api/models", async (c) => c.json(await deps.models.listAll()));

  app.post("/api/agents/:id/run", async (c) => {
    const body = await c.req.json<unknown>().catch(() => undefined);
    const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    if (typeof fields.input !== "string") throw new DomainError("Envie { input: string }");

    const outcome = await deps.useCases.runAgent(
      c.req.param("id"),
      fields.input,
      parseAction(fields.action),
      c.req.raw.signal,
    );
    return outcome.status === "approval_required" ? c.json(outcome.approval, 202) : c.json(outcome.result);
  });
}
