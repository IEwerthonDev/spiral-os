import type { Agent, Task } from "@spiral/domain";

export const COMMAND_GROUPS = ["recent", "goto", "agents", "tasks", "approvals", "actions"] as const;
export type CommandGroup = (typeof COMMAND_GROUPS)[number];

export const GROUP_LABEL: Record<CommandGroup, string> = {
  recent: "Recentes",
  goto: "Ir para",
  agents: "Agentes",
  tasks: "Tarefas",
  approvals: "Aprovações pendentes",
  actions: "Ações",
};

export interface Command {
  /** Estável entre aberturas (vai para os recentes). */
  readonly id: string;
  readonly group: CommandGroup;
  readonly title: string;
  readonly subtitle?: string;
  /** Texto extra que a busca também considera (menos que o título). */
  readonly keywords?: string;
  /** Para linhas de agente (AgentTag + status em texto). */
  readonly agent?: Agent;
  /** Para linhas de tarefa. */
  readonly task?: Task;
  /** Decisões (aprovar/rejeitar) não entram nos recentes. */
  readonly remember?: boolean;
  readonly perform: () => void;
}
