import { createAgent, changeStatus, type Agent, type Approval, type Task, AgentId } from "@spiral/domain";

/** Dados de exemplo para o primeiro uso. Substituídos pela API local quando o servidor estiver no ar. */
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

export interface ActivityItem {
  id: string;
  agentId: AgentId;
  text: string;
  at: Date;
}

export interface AgentWorkload {
  current?: string;
  startedAt?: Date;
  queue: number;
  progress: number;
}

export interface WorkspaceData {
  agents: Agent[];
  tasks: Task[];
  approvals: Approval[];
  activity: ActivityItem[];
  workload: Record<string, AgentWorkload>;
}

export function seed(): WorkspaceData {
  const vendas = changeStatus(
    createAgent({ id: "vendas", name: "Vendas", role: "vendas", model: "claude-sonnet", instructions: "Qualifique leads, envie propostas e acompanhe até o fechamento." }),
    "working",
  );
  const atendimento = changeStatus(
    createAgent({ id: "atendimento", name: "Atendimento", role: "atendimento", model: "openbot-local", instructions: "Responda tickets em até 1h com tom cordial." }),
    "working",
  );
  const conteudo = changeStatus(
    createAgent({ id: "conteudo", name: "Conteúdo", role: "conteudo", model: "claude-sonnet", instructions: "Produza posts e cases a partir de briefings aprovados." }),
    "working",
  );
  const operacoes = createAgent({ id: "operacoes", name: "Operações", role: "operacoes", model: "openbot-local", instructions: "Cuide de contratos, faturas e onboarding." });

  const t = (id: string, title: string, owner: Agent, stage: Task["stage"], status: Task["status"] = "in_progress"): Task => ({
    id, title, ownerId: owner.id, stage, status, handoffs: [],
  });

  return {
    agents: [vendas, atendimento, conteudo, operacoes],
    tasks: [
      t("t1", "Acme Corp", vendas, "lead"),
      t("t2", "Globex", vendas, "lead", "todo"),
      t("t3", "Initech", vendas, "qualificacao"),
      t("t4", "Betaworks", operacoes, "proposta", "awaiting_approval"),
      t("t5", "Umbrella", operacoes, "contrato", "todo"),
      t("t6", "Stark Ind.", atendimento, "cliente", "done"),
      t("t7", "Ticket #847: fatura de Março", atendimento, "cliente"),
      t("t8", "Post Instagram: case Acme", conteudo, "qualificacao"),
    ],
    approvals: [
      { id: "ap1", agentId: vendas.id, action: "Enviar follow-up para 12 leads inativos", reasoning: "3 leads não responderam há 7 dias, 2 abriram a proposta sem retorno", impact: "12 e-mails", requestedAt: minutesAgo(12), state: "pending" },
      { id: "ap2", agentId: conteudo.id, action: "Publicar post no Instagram sem revisão", reasoning: "Post sobre case Acme, gerado a partir do briefing aprovado ontem", impact: "público", requestedAt: minutesAgo(3), state: "pending" },
    ],
    activity: [
      { id: "h1", agentId: vendas.id, text: "Lead qualificado, iniciar proposta comercial → Operações", at: minutesAgo(4) },
      { id: "h2", agentId: atendimento.id, text: "Ticket requer ajuste na fatura de Março → Operações", at: minutesAgo(28) },
      { id: "h3", agentId: conteudo.id, text: "Case study pronto para enviar ao lead → Vendas", at: minutesAgo(51) },
    ],
    workload: {
      vendas: { current: "Qualificando lead da Acme Corp", startedAt: minutesAgo(12), queue: 3, progress: 0.4 },
      atendimento: { current: "Ticket #847: dúvida sobre fatura de Março", startedAt: minutesAgo(5), queue: 1, progress: 0.2 },
      conteudo: { current: "Redigindo post para Instagram: case Acme Corp", startedAt: minutesAgo(18), queue: 2, progress: 0.55 },
      operacoes: { queue: 0, progress: 0 },
    },
  };
}
