import type { AgentRole, Capability, PermissionLevel } from "@spiral/domain";

export const CAPABILITY_LABEL: Record<Capability, string> = {
  send_email: "Enviar e-mails",
  edit_crm: "Editar CRM",
  publish_content: "Publicar conteúdo",
  spend_money: "Gastar dinheiro",
  access_files: "Acessar arquivos",
  handoff: "Fazer handoff",
};

export const LEVELS: { value: PermissionLevel; label: string }[] = [
  { value: "autonomous", label: "Autônomo" },
  { value: "approval", label: "Aprovação" },
  { value: "blocked", label: "Bloqueado" },
];

export const ROLE_HINT: Record<AgentRole, string> = {
  vendas: "Prospecta, qualifica e fecha",
  atendimento: "Responde e resolve clientes",
  conteudo: "Cria e publica conteúdo",
  operacoes: "Rotinas internas e processos",
};

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const fieldClass =
  "w-full rounded-[5px] border border-border bg-elevated px-3 text-sm text-primary placeholder:text-tertiary focus:border-accent focus:outline-none focus-visible:ring-1 focus-visible:ring-accent";
