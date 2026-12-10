import { can, type Agent, type Capability } from "./agent.ts";
import type { Approval } from "./approval.ts";
import { DomainError } from "./errors.ts";
import type { AbortSignalLike, ModelRegistry } from "./model.ts";
import type { ApprovalRepository } from "./ports.ts";
import { runAgentTask, type AgentRunResult } from "./run-agent.ts";

export const CAPABILITY_LABELS: Readonly<Record<Capability, string>> = {
  send_email: "Enviar e-mail",
  edit_crm: "Editar CRM",
  publish_content: "Publicar conteúdo",
  spend_money: "Gastar dinheiro",
  access_files: "Acessar arquivos",
  handoff: "Fazer handoff",
};

/** Resultado de pedir uma execução: rodou agora, ou ficou esperando o humano. */
export type RunRequestOutcome =
  | { readonly status: "completed"; readonly result: AgentRunResult }
  | { readonly status: "approval_required"; readonly approval: Approval };

export interface RunRequestDeps {
  models: ModelRegistry;
  approvals: ApprovalRepository;
  newId: () => string;
  now: () => Date;
  signal?: AbortSignalLike;
  /** Pedido que vem de uma tarefa da fila: a aprovação guarda o vínculo e usa o título no texto. */
  task?: { id: string; title: string };
}

function summarize(text: string, max: number): string {
  const flat = text.trim().replace(/\s+/g, " ");
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * Aplica a permissão do agente à ação pedida:
 * sem ação (só gerar texto) ou "autonomous" executa; "approval" guarda o pedido numa Approval
 * pendente; "blocked" recusa.
 */
export async function requestAgentRun(
  agent: Agent,
  input: string,
  action: Capability | undefined,
  deps: RunRequestDeps,
): Promise<RunRequestOutcome> {
  const content = input.trim();
  if (!content) throw new DomainError("Descreva a tarefa para o agente");

  const level = action === undefined ? "autonomous" : can(agent, action);
  if (action !== undefined && level === "blocked") {
    throw new DomainError(`${agent.name} não tem permissão para "${CAPABILITY_LABELS[action]}" (bloqueado)`);
  }
  if (action !== undefined && level === "approval") {
    const approval: Approval = {
      id: deps.newId(),
      agentId: agent.id,
      action: `${CAPABILITY_LABELS[action]}: ${deps.task ? summarize(deps.task.title, 80) : summarize(content, 80)}`,
      reasoning: summarize(content, 240),
      impact: CAPABILITY_LABELS[action],
      requestedAt: deps.now(),
      state: "pending",
      run: { input: content, capability: action },
      ...(deps.task ? { taskId: deps.task.id } : {}),
    };
    await deps.approvals.save(approval);
    return { status: "approval_required", approval };
  }

  const result = await runAgentTask(agent, content, {
    models: deps.models,
    ...(deps.signal ? { signal: deps.signal } : {}),
  });
  return { status: "completed", result };
}
