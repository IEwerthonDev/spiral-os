import type { AgentRunResult, Approval, Capability, ProviderModels } from "@spiral/domain";
import { request } from "./client.ts";
import { reviveApproval, type Wire } from "./revive.ts";

export const fetchModels = (): Promise<ProviderModels[]> => request<ProviderModels[]>("/models");

/** Execução imediata (200) ou pedido guardado numa aprovação pendente (202). */
export type RunOutcome =
  | { kind: "completed"; result: AgentRunResult }
  | { kind: "approval"; approval: Approval };

/**
 * Executa uma tarefa com o modelo do agente. Com `action`, a permissão do agente decide:
 * o servidor devolve o resultado, ou uma aprovação pendente. `signal` permite cancelar no cliente.
 */
export async function runAgent(agentId: string, input: string, action?: Capability, signal?: AbortSignal): Promise<RunOutcome> {
  const body = await request<AgentRunResult | Wire<Approval>>(`/agents/${encodeURIComponent(agentId)}/run`, {
    method: "POST",
    body: action ? { input, action } : { input },
    signal,
  });
  // Só a aprovação tem `state`; o resultado de execução não.
  return "state" in body ? { kind: "approval", approval: reviveApproval(body) } : { kind: "completed", result: body };
}

export const fetchApproval = async (id: string): Promise<Approval> =>
  reviveApproval(await request<Wire<Approval>>(`/approvals/${encodeURIComponent(id)}`));