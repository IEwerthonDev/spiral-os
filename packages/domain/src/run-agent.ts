import type { Agent, AgentRole } from "./agent.ts";
import type { AuditDetail } from "./audit.ts";
import { DomainError } from "./errors.ts";
import type { AbortSignalLike, ModelRegistry, TokenUsage } from "./model.ts";

const ROLE_DESCRIPTIONS: Readonly<Record<AgentRole, string>> = {
  vendas: "vendas: qualificar leads, preparar propostas e conduzir negociações",
  atendimento: "atendimento: responder clientes com clareza, resolver problemas e fazer onboarding",
  conteudo: "conteúdo: escrever, revisar e planejar publicações",
  operacoes: "operações: organizar processos, dados e rotinas internas",
};

/** Monta o system prompt a partir do papel e das instruções do agente. */
export function buildSystemPrompt(agent: Agent): string {
  const parts = [
    `Você é ${agent.name}, um agente de IA do Spiral OS com o papel de ${ROLE_DESCRIPTIONS[agent.role]}.`,
    "Responda em português, de forma objetiva. Se uma ação exigir aprovação humana, diga isso em vez de supor que foi feita.",
  ];
  if (agent.instructions) parts.push(`Instruções do responsável:\n${agent.instructions}`);
  return parts.join("\n\n");
}

export interface AgentRunResult {
  readonly agentId: string;
  readonly model: string;
  readonly text: string;
  readonly usage?: TokenUsage;
}

/** Detalhes técnicos de uma execução para o audit log. */
export function runAuditDetail(input: string, result: AgentRunResult, durationMs: number): AuditDetail {
  return {
    model: result.model,
    durationMs,
    ...(result.usage?.inputTokens !== undefined ? { inputTokens: result.usage.inputTokens } : {}),
    ...(result.usage?.outputTokens !== undefined ? { outputTokens: result.usage.outputTokens } : {}),
    input,
    output: result.text,
  };
}

/** Caso de uso: executa uma tarefa pontual com o modelo configurado no agente. */
export async function runAgentTask(
  agent: Agent,
  input: string,
  deps: { models: ModelRegistry; signal?: AbortSignalLike; maxTokens?: number },
): Promise<AgentRunResult> {
  const content = input.trim();
  if (!content) throw new DomainError("Descreva a tarefa para o agente");

  const { provider, model } = deps.models.resolve(agent.model);
  const result = await provider.complete(
    {
      model,
      system: buildSystemPrompt(agent),
      messages: [{ role: "user", content }],
      ...(deps.maxTokens ? { maxTokens: deps.maxTokens } : {}),
    },
    deps.signal,
  );
  return {
    agentId: agent.id,
    model: `${provider.id}/${model}`,
    text: result.text,
    ...(result.usage ? { usage: result.usage } : {}),
  };
}
