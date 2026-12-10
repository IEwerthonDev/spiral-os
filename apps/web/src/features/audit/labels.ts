import type { AuditEvent, AuditKind } from "@spiral/domain";

export const KIND_LABEL: Record<AuditKind, string> = {
  run: "execução",
  handoff: "handoff",
  approval_requested: "aprovação pedida",
  approval_decided: "decisão",
  agent_created: "agente criado",
  agent_updated: "agente editado",
  agent_deleted: "agente excluído",
  stage_moved: "etapa movida",
  task_created: "tarefa criada",
  error: "erro",
};

/** Rótulo plural dos filtros. */
export const KIND_FILTER_LABEL: Record<AuditKind, string> = {
  run: "Execuções",
  handoff: "Handoffs",
  approval_requested: "Aprovações",
  approval_decided: "Decisões",
  agent_created: "Agentes",
  agent_updated: "Edições",
  agent_deleted: "Exclusões",
  stage_moved: "Etapas",
  task_created: "Tarefas criadas",
  error: "Erros",
};

export interface DayGroup {
  key: string;
  label: string;
  events: AuditEvent[];
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function dayLabel(date: Date, now = new Date()): string {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(now)) return "Hoje";
  if (dayKey(date) === dayKey(yesterday)) return "Ontem";
  return date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

/** Agrupa eventos (já ordenados) por dia local, preservando a ordem. */
export function groupByDay(events: readonly AuditEvent[], now = new Date()): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const event of events) {
    const key = dayKey(event.at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.events.push(event);
    else groups.push({ key, label: dayLabel(event.at, now), events: [event] });
  }
  return groups;
}
