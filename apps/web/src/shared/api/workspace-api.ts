import type {
  ActivityItem,
  Agent,
  AgentDeletion,
  AgentWorkload,
  Approval,
  CreateAgentInput,
  FlowStage,
  NewTaskInput,
  ProcessResult,
  Task,
  UpdateAgentInput,
} from "@spiral/domain";
import { request } from "./client.ts";
import { reviveActivity, reviveAgent, reviveApproval, reviveTask, reviveWorkload, type Wire } from "./revive.ts";

/** Tudo que as telas leem, já com datas revividas. */
export interface WorkspaceData {
  agents: Agent[];
  tasks: Task[];
  approvals: Approval[];
  activity: ActivityItem[];
  workload: Record<string, AgentWorkload>;
}

export async function fetchWorkspace(): Promise<WorkspaceData> {
  const [agents, tasks, approvals, activity, workload] = await Promise.all([
    request<Wire<Agent>[]>("/agents"),
    request<Wire<Task>[]>("/tasks"),
    request<Wire<Approval>[]>("/approvals"),
    request<Wire<ActivityItem>[]>("/activity"),
    request<Record<string, Wire<AgentWorkload>>>("/workload"),
  ]);
  return {
    agents: agents.map(reviveAgent),
    tasks: tasks.map(reviveTask),
    approvals: approvals.map(reviveApproval),
    activity: activity.map(reviveActivity),
    workload: Object.fromEntries(Object.entries(workload).map(([id, w]) => [id, reviveWorkload(w)])),
  };
}

export const fetchActivity = async (): Promise<ActivityItem[]> =>
  (await request<Wire<ActivityItem>[]>("/activity")).map(reviveActivity);

export const createAgent = async (input: Omit<CreateAgentInput, "now">): Promise<Agent> =>
  reviveAgent(await request<Wire<Agent>>("/agents", { method: "POST", body: input }));

export const updateAgent = async (id: string, patch: UpdateAgentInput): Promise<Agent> =>
  reviveAgent(await request<Wire<Agent>>(`/agents/${encodeURIComponent(id)}`, { method: "PUT", body: patch }));

export const deleteAgent = (id: string, reassignTo?: string): Promise<AgentDeletion> =>
  request<AgentDeletion>(`/agents/${encodeURIComponent(id)}${reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : ""}`, {
    method: "DELETE",
  });

export const applyTeamTemplate = async (template: string, model?: string): Promise<{ created: Agent[]; skipped: string[] }> => {
  const out = await request<{ created: Wire<Agent>[]; skipped: string[] }>("/onboarding/template", {
    method: "POST",
    body: model ? { template, model } : { template },
  });
  return { created: out.created.map(reviveAgent), skipped: out.skipped };
};

export const createTask = async (input: NewTaskInput): Promise<Task> =>
  reviveTask(await request<Wire<Task>>("/tasks", { method: "POST", body: input }));

/** Roda a próxima tarefa do agente agora; só devolve o resumo (a tela recarrega o resto). */
export const processNextTask = (agentId: string): Promise<{ outcome: ProcessResult["outcome"]; handedOffTo?: string; task?: { title: string } }> =>
  request(`/agents/${encodeURIComponent(agentId)}/process`, { method: "POST" });

export const setAutoRun = async (agentId: string, enabled: boolean): Promise<Agent> =>
  reviveAgent(await request<Wire<Agent>>(`/agents/${encodeURIComponent(agentId)}/autorun`, { method: "PUT", body: { enabled } }));

export const handoff = async (taskId: string, to: string, context: string): Promise<Task> =>
  reviveTask(await request<Wire<Task>>(`/tasks/${encodeURIComponent(taskId)}/handoff`, { method: "POST", body: { to, context } }));

export const moveTask = async (taskId: string, stage: FlowStage): Promise<Task> =>
  reviveTask(await request<Wire<Task>>(`/tasks/${encodeURIComponent(taskId)}/stage`, { method: "POST", body: { stage } }));

export const decideApproval = async (id: string, decision: "approved" | "rejected"): Promise<Approval> =>
  reviveApproval(await request<Wire<Approval>>(`/approvals/${encodeURIComponent(id)}/${decision}`, { method: "POST" }));

export const fetchApprovals = async (): Promise<Approval[]> =>
  (await request<Wire<Approval>[]>("/approvals")).map(reviveApproval);
