import type { AgentRunResult, ProviderModels } from "@spiral/domain";
import { request } from "./client.ts";

export const fetchModels = (): Promise<ProviderModels[]> => request<ProviderModels[]>("/models");

/** Executa uma tarefa com o modelo do agente. `signal` permite cancelar no cliente. */
export const runAgent = (agentId: string, input: string, signal?: AbortSignal): Promise<AgentRunResult> =>
  request<AgentRunResult>(`/agents/${encodeURIComponent(agentId)}/run`, { method: "POST", body: { input }, signal });