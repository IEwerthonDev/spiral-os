import type { Task } from "@spiral/domain";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { HandoffModal } from "../agent-desk/HandoffModal.tsx";
import { AgentPanel } from "./AgentPanel.tsx";
import { MapCanvas } from "./MapCanvas.tsx";
import { MapList } from "./MapList.tsx";
import { useAgentMap } from "./useAgentMap.ts";
import { useNodePositions } from "./useNodePositions.ts";

/** Handoff em preparação: `toId` definido quando veio de arrastar um nó sobre outro. */
interface HandoffRequest {
  fromId: string;
  toId?: string;
}

/** A tarefa "atual" de um agente: a que está em andamento ou, na falta, a primeira aberta. */
const currentTask = (open: readonly Task[]): Task | undefined => open.find((t) => t.status === "in_progress") ?? open[0];

function MapSkeleton() {
  return (
    <div className="flex h-full min-h-[480px] items-center justify-center gap-10 p-6" role="status" aria-live="polite">
      <span className="sr-only">Carregando o mapa...</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton size-14" style={{ borderRadius: "9999px" }} aria-hidden />
      ))}
    </div>
  );
}

export function MapPage() {
  const { map, status, error, reload, retry } = useAgentMap();
  const { tasks, agents, agentById, handoff } = useWorkspace();
  const toast = useToast();
  const navigate = useNavigate();
  const { positions, place } = useNodePositions(map?.nodes ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [request, setRequest] = useState<HandoffRequest | null>(null);

  const selected = map?.nodes.find((n) => n.agentId === selectedId);
  const openTasks = (agentId: string) => tasks.filter((t) => t.ownerId === agentId && t.status !== "done");

  /** Arrastar sobre outro agente: abre a confirmação com contexto, ou avisa se não há o que transferir. */
  function requestDrop(fromId: string, toId: string) {
    if (openTasks(fromId).length > 0) setRequest({ fromId, toId });
    else toast(`${agentById(fromId)?.name ?? "O agente"} não tem tarefa aberta para transferir.`, "info");
  }

  /** Intervir: handoff da tarefa atual; sem tarefa aberta, leva à mesa do agente. */
  function intervene(agentId: string) {
    if (openTasks(agentId).length > 0) setRequest({ fromId: agentId });
    else void navigate(`/agentes/${encodeURIComponent(agentId)}`);
  }

  async function submitHandoff(taskId: string, toId: string, context: string) {
    try {
      await handoff(taskId, toId, context);
      toast(`Handoff enviado${agentById(toId) ? ` para ${agentById(toId)?.name}` : ""}`, "success");
      setRequest(null);
      reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível fazer o handoff", "error");
    }
  }

  const from = request ? agentById(request.fromId) : undefined;
  const requestTasks = request ? openTasks(request.fromId) : [];
  const first = currentTask(requestTasks);
  const destinations = request ? agents.filter((a) => (request.toId ? a.id === request.toId : a.id !== request.fromId)) : [];

  if (status === "loading" && !map) return <MapSkeleton />;

  if (status === "error" || !map) {
    return (
      <div className="flex flex-col items-start gap-3 p-6" role="alert">
        <h1 className="text-lg font-semibold">Mapa de Agentes</h1>
        <p className="text-sm text-secondary">{error ?? "Não foi possível carregar o mapa."}</p>
        <Button onClick={retry}>Tentar de novo</Button>
      </div>
    );
  }

  if (map.nodes.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 p-10 text-center">
        <h1 className="text-lg font-semibold">Mapa de Agentes</h1>
        <p className="text-sm text-secondary">Ainda não há agentes no mapa. Crie o primeiro para ver as conexões e a conversa entre eles.</p>
        <Link to="/agentes/novo" className="btn inline-flex h-8 items-center rounded-[5px] bg-accent px-3 text-sm font-semibold text-on-accent hover:bg-accent/90">
          Criar agente
        </Link>
      </div>
    );
  }

  const connectionLabel = `${map.nodes.length} ${map.nodes.length === 1 ? "agente" : "agentes"} · ${map.edges.length} ${map.edges.length === 1 ? "conexão" : "conexões"}`;

  return (
    <div className="flex flex-col md:h-[calc(100vh-3.5rem)] md:flex-row">
      <div className="relative min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 md:absolute md:top-3 md:left-4 md:z-10 md:p-0">
          <h1 className="text-lg font-semibold">Mapa de Agentes</h1>
          <span className="font-mono text-xs text-tertiary">{connectionLabel}</span>
        </div>

        <div className="hidden h-full md:block">
          <MapCanvas
            map={map}
            positions={positions}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onPlace={place}
            onDrop={requestDrop}
          />
        </div>
        <div className="md:hidden">
          <MapList map={map} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      </div>

      {selected && (
        <AgentPanel
          node={selected}
          nodes={map.nodes}
          interactions={map.interactions}
          version={map}
          onClose={() => setSelectedId(null)}
          onIntervene={() => intervene(selected.agentId)}
        />
      )}

      <AnimatePresence>
        {request && from && first && (
          <HandoffModal
            key="handoff"
            from={from}
            tasks={requestTasks}
            initialTaskId={first.id}
            destinations={destinations}
            onClose={() => setRequest(null)}
            onSubmit={submitHandoff}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
