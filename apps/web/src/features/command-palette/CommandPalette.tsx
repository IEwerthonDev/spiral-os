import type { Approval, NewTaskInput } from "@spiral/domain";
import { AnimatePresence } from "motion/react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { NewTaskModal } from "../tasks/NewTaskModal.tsx";
import { PaletteDialog } from "./PaletteDialog.tsx";
import { buildCommands } from "./registry.ts";

/** Paleta de comandos: lista agentes, tarefas, aprovações e ações, e executa a escolhida. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { agents, tasks, approvals, decideApproval, addTask } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  const commands = useMemo(() => {
    const decide = async (a: Approval, decision: "approved" | "rejected") => {
      try {
        const decided = await decideApproval(a.id, decision);
        if (decided.run?.error) {
          toast(`Aprovada, mas a execução falhou: ${decided.run.error}`, "error");
          return;
        }
        toast(decision === "approved" ? "Ação aprovada" : "Ação rejeitada", decision === "approved" ? "success" : "info");
      } catch (e) {
        toast(e instanceof Error ? e.message : "Não foi possível decidir", "error");
      }
    };
    return buildCommands({
      agents,
      tasks,
      approvals,
      navigate: (to) => void navigate(to),
      decide: (a, decision) => void decide(a, decision),
      // Sem agentes não há dono para a tarefa: o Fluxo explica o que fazer.
      openNewTask: () => (agents.length > 0 ? setNewTaskOpen(true) : void navigate("/fluxos")),
    });
  }, [agents, tasks, approvals, decideApproval, navigate, toast]);

  async function createTask(input: NewTaskInput) {
    const task = await addTask(input);
    toast(`Tarefa "${task.title}" criada`, "success");
    setNewTaskOpen(false);
  }

  return (
    <>
      <AnimatePresence>{open && <PaletteDialog key="palette" commands={commands} onClose={onClose} />}</AnimatePresence>
      <AnimatePresence>
        {newTaskOpen && <NewTaskModal key="new-task" agents={agents} onClose={() => setNewTaskOpen(false)} onSubmit={createTask} />}
      </AnimatePresence>
    </>
  );
}
