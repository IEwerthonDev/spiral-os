import type { Agent } from "@spiral/domain";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { DeleteAgentModal } from "./DeleteAgentModal.tsx";

/** Zona de perigo da Mesa: excluir o agente, com o modal de confirmação. */
export function DangerZone({ agent }: { agent: Agent }) {
  const { agents, tasks, approvals, removeAgent } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const mine = tasks.filter((t) => t.ownerId === agent.id);
  const openTasks = mine.filter((t) => t.status !== "done").length;
  const pendingApprovals = approvals.filter((a) => a.agentId === agent.id && a.state === "pending").length;

  async function confirm(reassignTo?: string) {
    const result = await removeAgent(agent.id, reassignTo);
    toast(
      result.reassignedTasks > 0
        ? `Agente ${result.name} excluído. ${result.reassignedTasks} ${result.reassignedTasks === 1 ? "tarefa reatribuída" : "tarefas reatribuídas"}.`
        : `Agente ${result.name} excluído`,
      "success",
    );
    setOpen(false);
    void navigate("/agentes");
  }

  return (
    <section aria-labelledby="danger-title" className="rounded-lg border border-error/40 p-4">
      <h2 id="danger-title" className="mb-1 font-mono text-[11px] text-error">
        ZONA DE PERIGO
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-secondary">
          Excluir remove {agent.name} do time. Com tarefas abertas, você escolhe quem as recebe.
        </p>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Excluir agente
        </Button>
      </div>
      <AnimatePresence>
        {open && (
          <DeleteAgentModal
            key="delete"
            agent={agent}
            destinations={agents.filter((a) => a.id !== agent.id)}
            openTasks={openTasks}
            doneTasks={mine.length - openTasks}
            pendingApprovals={pendingApprovals}
            onClose={() => setOpen(false)}
            onConfirm={confirm}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
