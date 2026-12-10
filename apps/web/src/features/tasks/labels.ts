import type { FlowStage, TaskStatus } from "@spiral/domain";

export const STAGE_LABEL: Record<FlowStage, string> = {
  lead: "Lead",
  qualificacao: "Qualificação",
  proposta: "Proposta",
  contrato: "Contrato",
  cliente: "Cliente",
};

/** Texto e cor do status de uma tarefa (o texto sempre aparece; a cor só reforça). */
export const TASK_STATUS_VIEW: Record<TaskStatus, { label: string; color: string }> = {
  todo: { label: "na fila", color: "var(--color-tertiary)" },
  in_progress: { label: "em andamento", color: "var(--color-working)" },
  awaiting_approval: { label: "aguardando aprovação", color: "var(--color-approval)" },
  done: { label: "concluída", color: "var(--color-secondary)" },
  error: { label: "erro", color: "var(--color-error)" },
};
