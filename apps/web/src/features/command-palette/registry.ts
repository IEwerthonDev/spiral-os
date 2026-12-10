import type { Agent, Approval, Task } from "@spiral/domain";
import { statusLabel } from "../../shared/ui/agent.tsx";
import { TASK_STATUS_VIEW } from "../tasks/labels.ts";
import type { Command } from "./types.ts";

export const GOTO_ROUTES = [
  { to: "/", label: "Home" },
  { to: "/agentes", label: "Agentes" },
  { to: "/mapa", label: "Mapa" },
  { to: "/fluxos", label: "Fluxos" },
  { to: "/audit", label: "Audit" },
  { to: "/config", label: "Config" },
] as const;

export interface RegistryContext {
  agents: readonly Agent[];
  tasks: readonly Task[];
  approvals: readonly Approval[];
  navigate: (to: string) => void;
  decide: (approval: Approval, decision: "approved" | "rejected") => void;
  openNewTask: () => void;
}

const deskPath = (agentId: string) => `/agentes/${encodeURIComponent(agentId)}`;

/** Monta todos os comandos disponíveis agora, a partir do estado do workspace. */
export function buildCommands(ctx: RegistryContext): Command[] {
  const { agents, tasks, approvals, navigate } = ctx;
  const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? "agente removido";

  const goto: Command[] = GOTO_ROUTES.map((r) => ({
    id: `goto:${r.to}`,
    group: "goto",
    title: r.label,
    perform: () => navigate(r.to),
  }));

  const agentCommands: Command[] = agents.map((a) => ({
    id: `agent:${a.id}`,
    group: "agents",
    title: a.name,
    keywords: `${statusLabel(a.status)} ${a.role} ${a.model} mesa`,
    agent: a,
    perform: () => navigate(deskPath(a.id)),
  }));

  const taskCommands: Command[] = tasks.map((t) => ({
    id: `task:${t.id}`,
    group: "tasks",
    title: t.title,
    keywords: `${agentName(t.ownerId)} ${TASK_STATUS_VIEW[t.status].label} ${t.stage}`,
    task: t,
    subtitle: agentName(t.ownerId),
    perform: () => navigate(`${deskPath(t.ownerId)}?tarefa=${encodeURIComponent(t.id)}`),
  }));

  const approvalCommands: Command[] = approvals
    .filter((a) => a.state === "pending")
    .flatMap((a): Command[] => [
      {
        id: `approve:${a.id}`,
        group: "approvals",
        title: `Aprovar: ${a.action}`,
        subtitle: agentName(a.agentId),
        keywords: `${a.reasoning} ${a.impact}`,
        remember: false,
        perform: () => ctx.decide(a, "approved"),
      },
      {
        id: `reject:${a.id}`,
        group: "approvals",
        title: `Rejeitar: ${a.action}`,
        subtitle: agentName(a.agentId),
        keywords: `${a.reasoning} ${a.impact}`,
        remember: false,
        perform: () => ctx.decide(a, "rejected"),
      },
    ]);

  const actions: Command[] = [
    { id: "action:new-agent", group: "actions", title: "Novo agente", keywords: "criar adicionar", perform: () => navigate("/agentes/novo") },
    { id: "action:new-task", group: "actions", title: "Nova tarefa", keywords: "criar adicionar", perform: ctx.openNewTask },
    ...agents.map(
      (a): Command => ({
        id: `run:${a.id}`,
        group: "actions",
        title: `Executar com ${a.name}`,
        keywords: "rodar instrução mesa",
        subtitle: "Abre o painel Executar na Mesa",
        perform: () => navigate(`${deskPath(a.id)}#executar`),
      }),
    ),
    { id: "action:onboarding", group: "actions", title: "Refazer onboarding", keywords: "modelo de time começar", perform: () => navigate("/onboarding") },
  ];

  return [...goto, ...agentCommands, ...taskCommands, ...approvalCommands, ...actions];
}
