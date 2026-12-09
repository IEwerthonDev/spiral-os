import { changeStatus, createAgent, type Agent, type AuditEvent, type Task } from "@spiral/domain";
import type { Repositories } from "./infrastructure/sqlite/index.ts";

/** Dados de exemplo do primeiro uso. Só entram quando o banco está vazio. */
function sampleData(now: Date) {
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
  const agent = (id: string, name: string, role: Agent["role"], model: string, instructions: string) =>
    createAgent({ id, name, role, model, instructions, now });

  const vendas = changeStatus(agent("vendas", "Vendas", "vendas", "ollama/llama3.2", "Qualifique leads, envie propostas e acompanhe até o fechamento."), "working", now);
  const atendimento = changeStatus(agent("atendimento", "Atendimento", "atendimento", "ollama/llama3.2", "Responda tickets em até 1h com tom cordial."), "working", now);
  const conteudo = changeStatus(agent("conteudo", "Conteúdo", "conteudo", "ollama/llama3.2", "Produza posts e cases a partir de briefings aprovados."), "working", now);
  const operacoes = agent("operacoes", "Operações", "operacoes", "ollama/llama3.2", "Cuide de contratos, faturas e onboarding.");

  const t = (
    id: string, title: string, owner: Agent, stage: Task["stage"], status: Task["status"] = "in_progress", handoffs: Task["handoffs"] = [],
  ): Task => ({ id, title, ownerId: owner.id, stage, status, handoffs });
  const passed = (from: Agent, to: Agent, context: string, at: Date) => ({ from: from.id, to: to.id, context, at });

  return {
    agents: [vendas, atendimento, conteudo, operacoes],
    tasks: [
      t("t1", "Acme Corp", vendas, "lead"),
      t("t2", "Globex", vendas, "lead", "todo"),
      t("t3", "Initech", vendas, "qualificacao", "in_progress", [
        passed(conteudo, vendas, "Case study pronto para enviar ao lead", minutesAgo(51)),
      ]),
      t("t4", "Betaworks", operacoes, "proposta", "awaiting_approval", [
        passed(vendas, operacoes, "Lead qualificado, iniciar proposta comercial", minutesAgo(4)),
      ]),
      t("t5", "Umbrella", operacoes, "contrato", "todo", [
        passed(atendimento, operacoes, "Ticket requer ajuste na fatura de Março", minutesAgo(28)),
      ]),
      t("t6", "Stark Ind.", atendimento, "cliente", "done"),
      t("t7", "Ticket #847: fatura de Março", atendimento, "cliente"),
      t("t8", "Post Instagram: case Acme", conteudo, "qualificacao"),
    ],
    approvals: [
      { id: "ap1", agentId: vendas.id, action: "Enviar follow-up para 12 leads inativos", reasoning: "3 leads não responderam há 7 dias, 2 abriram a proposta sem retorno", impact: "12 e-mails", requestedAt: minutesAgo(12), state: "pending" as const },
      { id: "ap2", agentId: conteudo.id, action: "Publicar post no Instagram sem revisão", reasoning: "Post sobre case Acme, gerado a partir do briefing aprovado ontem", impact: "público", requestedAt: minutesAgo(3), state: "pending" as const },
    ],
    activity: [
      { id: "h1", agentId: vendas.id, text: "Lead qualificado, iniciar proposta comercial → Operações", at: minutesAgo(4) },
      { id: "h2", agentId: atendimento.id, text: "Ticket requer ajuste na fatura de Março → Operações", at: minutesAgo(28) },
      { id: "h3", agentId: conteudo.id, text: "Case study pronto para enviar ao lead → Vendas", at: minutesAgo(51) },
    ],
    audit: [
      { id: "au1", agentId: conteudo.id, kind: "handoff", summary: "Handoff para Vendas: case study Acme", reasoning: "Case study concluído a partir do briefing aprovado. Material pronto para uso comercial.", targetId: vendas.id, at: minutesAgo(51) },
      { id: "au2", agentId: atendimento.id, kind: "error", summary: "Erro de memória ao processar o ticket #847", reasoning: "O modelo excedeu o limite de contexto ao processar um histórico de 47 mensagens.", detail: { model: "ollama/llama3.2", durationMs: 8400 }, at: minutesAgo(35) },
      { id: "au3", agentId: vendas.id, kind: "approval_requested", summary: "Pediu aprovação: enviar follow-up para 12 leads inativos", reasoning: "3 leads não responderam há 7 dias, 2 abriram a proposta sem retorno.", at: minutesAgo(12) },
      { id: "au4", agentId: vendas.id, kind: "handoff", summary: "Handoff para Operações: lead qualificado", reasoning: "Lead passou todos os critérios: budget confirmado, decisor identificado, prazo menor que 30 dias.", targetId: operacoes.id, at: minutesAgo(4) },
    ] satisfies AuditEvent[],
    workload: [
      [vendas, { current: "Qualificando lead da Acme Corp", startedAt: minutesAgo(12), queue: 3, progress: 0.4 }],
      [atendimento, { current: "Ticket #847: dúvida sobre fatura de Março", startedAt: minutesAgo(5), queue: 1, progress: 0.2 }],
      [conteudo, { current: "Redigindo post para Instagram: case Acme Corp", startedAt: minutesAgo(18), queue: 2, progress: 0.55 }],
      [operacoes, { queue: 0, progress: 0 }],
    ] as const,
  };
}

/** Popula o banco com o exemplo se ainda não houver nenhum agente. Retorna true se semeou. */
export async function seedIfEmpty(repos: Repositories, now = new Date()): Promise<boolean> {
  if ((await repos.agents.list()).length > 0) return false;
  const data = sampleData(now);
  for (const a of data.agents) await repos.agents.save(a);
  for (const t of data.tasks) await repos.tasks.save(t);
  for (const a of data.approvals) await repos.approvals.save(a);
  for (const item of data.activity) await repos.activity.add(item);
  for (const e of data.audit) await repos.audit.append(e);
  for (const [a, w] of data.workload) await repos.workload.save(a.id, w);
  return true;
}
