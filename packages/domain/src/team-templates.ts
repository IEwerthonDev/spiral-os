import type { AgentRole, Permissions } from "./agent.ts";
import { DomainError } from "./errors.ts";

/** Modelo usado quando o chamador não escolhe outro (o servidor local de modelos do projeto). */
export const DEFAULT_TEAM_MODEL = "ollama/llama3.2";

export interface TeamTemplateAgent {
  readonly id: string;
  readonly name: string;
  readonly role: AgentRole;
  readonly instructions: string;
  readonly permissions: Permissions;
}

export interface TeamTemplate {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly agents: readonly TeamTemplateAgent[];
}

/**
 * Um agente padrão por papel. Regra geral: ações que saem da empresa (e-mail, publicação, gasto) pedem
 * aprovação ou ficam bloqueadas; trabalho interno (CRM, arquivos, handoff) é autônomo.
 */
const ROLE_PRESETS: Readonly<Record<AgentRole, TeamTemplateAgent>> = {
  vendas: {
    id: "vendas",
    name: "Vendas",
    role: "vendas",
    instructions:
      "Qualifique leads, envie propostas e acompanhe cada negociação até o fechamento. Registre tudo no CRM. Peça aprovação antes de enviar e-mails a clientes.",
    permissions: { send_email: "approval", edit_crm: "autonomous", publish_content: "blocked", spend_money: "blocked", access_files: "autonomous", handoff: "autonomous" },
  },
  atendimento: {
    id: "atendimento",
    name: "Atendimento",
    role: "atendimento",
    instructions:
      "Responda tickets em até 1 hora com tom cordial e objetivo. Passe para Operações o que exigir ajuste de contrato ou fatura. Nunca prometa o que não puder cumprir.",
    permissions: { send_email: "approval", edit_crm: "autonomous", publish_content: "blocked", spend_money: "blocked", access_files: "autonomous", handoff: "autonomous" },
  },
  conteudo: {
    id: "conteudo",
    name: "Conteúdo",
    role: "conteudo",
    instructions:
      "Produza posts, newsletters e cases a partir de briefings aprovados. Mantenha a voz da marca e peça revisão antes de publicar.",
    permissions: { send_email: "blocked", edit_crm: "blocked", publish_content: "approval", spend_money: "blocked", access_files: "autonomous", handoff: "autonomous" },
  },
  operacoes: {
    id: "operacoes",
    name: "Operações",
    role: "operacoes",
    instructions:
      "Cuide de contratos, faturas e onboarding de clientes. Confirme prazos e valores antes de qualquer cobrança e peça aprovação para gastos.",
    permissions: { send_email: "approval", edit_crm: "autonomous", publish_content: "blocked", spend_money: "approval", access_files: "autonomous", handoff: "autonomous" },
  },
};

const team = (...roles: AgentRole[]): TeamTemplateAgent[] => roles.map((r) => ROLE_PRESETS[r]);

export const TEAM_TEMPLATES: readonly TeamTemplate[] = [
  {
    id: "agencia",
    name: "Agência",
    description: "Vendas, Atendimento, Conteúdo e Operações trabalhando juntos",
    agents: team("vendas", "atendimento", "conteudo", "operacoes"),
  },
  {
    id: "freelancer",
    name: "Freelancer",
    description: "Um agente de vendas e um de conteúdo para começar leve",
    agents: team("vendas", "conteudo"),
  },
  {
    id: "ecommerce",
    name: "E-commerce",
    description: "Atendimento, Operações e Conteúdo para loja online",
    agents: team("atendimento", "operacoes", "conteudo"),
  },
  {
    id: "zero",
    name: "Começar do zero",
    description: "Comece em branco e monte o time como quiser",
    agents: [],
  },
];

export function getTeamTemplate(id: string): TeamTemplate {
  const template = TEAM_TEMPLATES.find((t) => t.id === id);
  if (!template) throw new DomainError(`Modelo de time desconhecido: ${id}`);
  return template;
}
