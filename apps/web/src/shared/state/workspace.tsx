import {
  EMPTY_WORKLOAD,
  type Agent,
  type AgentDeletion,
  type CreateAgentInput,
  type FlowStage,
  type NewTaskInput,
  type Task,
  type UpdateAgentInput,
} from "@spiral/domain";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as api from "../api/workspace-api.ts";
import type { WorkspaceData } from "../api/workspace-api.ts";

export type LoadStatus = "loading" | "ready" | "error";

const POLL_MS = 5_000;

const EMPTY: WorkspaceData = { agents: [], tasks: [], approvals: [], activity: [], workload: {} };

const withTask = (task: Task) => (d: WorkspaceData): WorkspaceData => ({
  ...d,
  tasks: d.tasks.map((t) => (t.id === task.id ? task : t)),
});

/**
 * Estado da aplicação no cliente, carregado da API local (SQLite no servidor).
 * Mutações chamam a API (que aplica as regras do domínio) e só então atualizam o estado.
 * Erros sobem como exceção com mensagem em português para a tela mostrar no toast.
 */
function useWorkspaceState() {
  const [data, setData] = useState<WorkspaceData>(EMPTY);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);
  /** Agentes com "Processar próxima" em andamento (a chamada espera o modelo terminar). */
  const [processing, setProcessing] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    api.fetchWorkspace().then(
      (loaded) => {
        if (!active) return;
        setData(loaded);
        setError(null);
        setStatus("ready");
      },
      (e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Falha ao carregar os dados");
        setStatus("error");
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const agentById = useCallback((id: string) => data.agents.find((a) => a.id === id), [data.agents]);

  const decideApproval = useCallback(async (id: string, decision: "approved" | "rejected") => {
    const updated = await api.decideApproval(id, decision);
    setData((d) => ({ ...d, approvals: d.approvals.map((a) => (a.id === id ? updated : a)) }));
    return updated;
  }, []);

  /** Recarrega só as aprovações pendentes (novas podem ter sido criadas pela execução de um agente). */
  const refreshApprovals = useCallback(async () => {
    try {
      const approvals = await api.fetchApprovals();
      setData((d) => ({ ...d, approvals }));
    } catch {
      // Falha silenciosa: a lista atual continua válida e a próxima atualização tenta de novo.
    }
  }, []);

  const addAgent = useCallback(async (input: Omit<CreateAgentInput, "now">): Promise<Agent> => {
    const agent = await api.createAgent(input);
    setData((d) => ({ ...d, agents: [...d.agents, agent], workload: { ...d.workload, [agent.id]: EMPTY_WORKLOAD } }));
    return agent;
  }, []);

  /** Recarrega tudo sem voltar ao skeleton (depois de mudanças que mexem em tarefas, aprovações e carga). */
  const refresh = useCallback(async () => {
    try {
      setData(await api.fetchWorkspace());
    } catch {
      // A mudança já foi salva; a próxima carga corrige a tela.
    }
  }, []);

  const updateAgent = useCallback(async (id: string, patch: UpdateAgentInput): Promise<Agent> => {
    const agent = await api.updateAgent(id, patch);
    setData((d) => ({ ...d, agents: d.agents.map((a) => (a.id === agent.id ? agent : a)) }));
    return agent;
  }, []);

  const removeAgent = useCallback(
    async (id: string, reassignTo?: string): Promise<AgentDeletion> => {
      const result = await api.deleteAgent(id, reassignTo);
      await refresh();
      return result;
    },
    [refresh],
  );

  const applyTemplate = useCallback(
    async (template: string, model?: string) => {
      const result = await api.applyTeamTemplate(template, model);
      await refresh();
      return result;
    },
    [refresh],
  );

  const handoff = useCallback(async (taskId: string, toId: string, context: string) => {
    setData(withTask(await api.handoff(taskId, toId, context)));
    try {
      const activity = await api.fetchActivity();
      setData((d) => ({ ...d, activity }));
    } catch {
      // O handoff já foi salvo; o feed se atualiza no próximo carregamento.
    }
  }, []);

  const moveTask = useCallback(async (taskId: string, stage: FlowStage) => {
    setData(withTask(await api.moveTask(taskId, stage)));
  }, []);

  const addTask = useCallback(
    async (input: NewTaskInput): Promise<Task> => {
      const task = await api.createTask(input);
      await refresh(); // a carga (fila) do agente também mudou
      return task;
    },
    [refresh],
  );

  const setAutoRun = useCallback(async (id: string, enabled: boolean): Promise<Agent> => {
    const agent = await api.setAutoRun(id, enabled);
    setData((d) => ({ ...d, agents: d.agents.map((a) => (a.id === agent.id ? agent : a)) }));
    return agent;
  }, []);

  /** "Processar próxima": roda a tarefa agora. Enquanto espera o modelo, a tela se atualiza sozinha. */
  const processNext = useCallback(
    async (id: string) => {
      setProcessing((p) => (p.includes(id) ? p : [...p, id]));
      const early = setTimeout(() => void refresh(), 600); // já mostra a tarefa como "em andamento"
      try {
        return await api.processNextTask(id);
      } finally {
        clearTimeout(early);
        setProcessing((p) => p.filter((x) => x !== id));
        await refresh();
      }
    },
    [refresh],
  );

  // Polling leve (5 s) enquanto há trabalho acontecendo: tarefa em andamento, execução manual ou fila de quem trabalha sozinho.
  const autoRunning = new Set(data.agents.filter((a) => a.autoRun).map((a) => a.id));
  const busy =
    processing.length > 0 || data.tasks.some((t) => t.status === "in_progress" || (t.status === "todo" && autoRunning.has(t.ownerId)));
  useEffect(() => {
    if (!busy || status !== "ready") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [busy, status, refresh]);

  return useMemo(
    () => ({
      ...data,
      status,
      error,
      processing,
      reload,
      agentById,
      decideApproval,
      refreshApprovals,
      addAgent,
      updateAgent,
      removeAgent,
      applyTemplate,
      handoff,
      moveTask,
      addTask,
      setAutoRun,
      processNext,
    }),
    [data, status, error, processing, reload, agentById, decideApproval, refreshApprovals, addAgent, updateAgent, removeAgent, applyTemplate, handoff, moveTask, addTask, setAutoRun, processNext],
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
