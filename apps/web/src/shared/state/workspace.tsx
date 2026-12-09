import {
  createAgent,
  decide,
  handoffTask,
  moveToStage,
  type Agent,
  type CreateAgentInput,
  type FlowStage,
} from "@spiral/domain";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { seed, type WorkspaceData } from "./seed.ts";

/**
 * Estado da aplicação no cliente. Toda mutação passa por uma função do domínio,
 * então as regras (ex: handoff exige contexto) valem igual na UI e no servidor.
 * Erros de domínio sobem como exceção para a tela mostrar no toast.
 */
function useWorkspaceState() {
  const [data, setData] = useState<WorkspaceData>(seed);

  const agentById = useCallback((id: string) => data.agents.find((a) => a.id === id), [data.agents]);

  const decideApproval = useCallback((id: string, decision: "approved" | "rejected") => {
    setData((d) => ({ ...d, approvals: d.approvals.map((a) => (a.id === id ? decide(a, decision) : a)) }));
  }, []);

  const addAgent = useCallback((input: CreateAgentInput): Agent => {
    const agent = createAgent(input);
    if (data.agents.some((a) => a.id === agent.id)) throw new Error("Já existe um agente com este nome");
    setData((d) => ({ ...d, agents: [...d.agents, agent], workload: { ...d.workload, [agent.id]: { queue: 0, progress: 0 } } }));
    return agent;
  }, [data.agents]);

  const handoff = useCallback((taskId: string, toId: string, context: string) => {
    const task = data.tasks.find((t) => t.id === taskId);
    const from = task && agentById(task.ownerId);
    const to = agentById(toId);
    if (!task || !from || !to) throw new Error("Tarefa ou agente não encontrado");
    const updated = handoffTask(task, from, to, context);
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === taskId ? updated : t)),
      activity: [{ id: crypto.randomUUID(), agentId: from.id, text: `${context} → ${to.name}`, at: new Date() }, ...d.activity],
    }));
  }, [data.tasks, agentById]);

  const moveTask = useCallback((taskId: string, stage: FlowStage) => {
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === taskId ? moveToStage(t, stage) : t)) }));
  }, []);

  return useMemo(
    () => ({ ...data, agentById, decideApproval, addAgent, handoff, moveTask }),
    [data, agentById, decideApproval, addAgent, handoff, moveTask],
  );
}

type Workspace = ReturnType<typeof useWorkspaceState>;
const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  return <WorkspaceContext.Provider value={useWorkspaceState()}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): Workspace {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace precisa de <WorkspaceProvider>");
  return ctx;
}
