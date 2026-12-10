import { FLOW_STAGES, stageOwner, type FlowStage, type NewTaskInput, type Task, type TaskStatus } from "@spiral/domain";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type DragEvent } from "react";
import { AgentTag } from "../../shared/ui/agent.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { STAGE_LABEL } from "../tasks/labels.ts";
import { NewTaskModal } from "../tasks/NewTaskModal.tsx";
import { TaskOutput } from "../tasks/TaskOutput.tsx";

const STATUS_VIEW: Record<TaskStatus, { label: string; color: string }> = {
  todo: { label: "a fazer", color: "var(--color-tertiary)" },
  in_progress: { label: "em andamento", color: "var(--color-working)" },
  awaiting_approval: { label: "aguardando aprovação", color: "var(--color-approval)" },
  done: { label: "concluída", color: "var(--color-secondary)" },
  error: { label: "erro", color: "var(--color-error)" },
};

const DRAG_TYPE = "text/x-task-id";

export function FlowPage() {
  const { tasks, agents, agentById, moveTask, addTask } = useWorkspace();
  const toast = useToast();
  const [dragging, setDragging] = useState<Task | null>(null);
  const [over, setOver] = useState<FlowStage | null>(null);
  /** Etapa para a qual o modal "Nova tarefa" está aberto. */
  const [newTaskStage, setNewTaskStage] = useState<FlowStage | null>(null);

  const createNewTask = async (input: NewTaskInput) => {
    const task = await addTask(input);
    toast(`Tarefa "${task.title}" criada`, "success");
    setNewTaskStage(null);
  };

  const byStage = useMemo(() => {
    const map = new Map<FlowStage, Task[]>(FLOW_STAGES.map((s) => [s, []]));
    for (const t of tasks) map.get(t.stage)?.push(t);
    return map;
  }, [tasks]);

  const move = async (task: Task, stage: FlowStage) => {
    try {
      await moveTask(task.id, stage);
      toast(`"${task.title}" movida para ${STAGE_LABEL[stage]}`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível mover a tarefa", "error");
    }
  };

  const canDrop = (stage: FlowStage) =>
    dragging !== null && Math.abs(FLOW_STAGES.indexOf(stage) - FLOW_STAGES.indexOf(dragging.stage)) === 1;

  const onDrop = (e: DragEvent, stage: FlowStage) => {
    e.preventDefault();
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const task = tasks.find((t) => t.id === id);
    setOver(null);
    setDragging(null);
    if (task && task.stage !== stage) void move(task, stage);
  };

  return (
    <div className="flex h-full flex-col p-4 md:p-6">
      <h1 className="mb-4 text-lg font-semibold">Fluxo: Lead → Cliente</h1>
      <div className="-mx-4 flex flex-1 snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
        {FLOW_STAGES.map((stage, idx) => {
          const items = byStage.get(stage) ?? [];
          const ownerId = stageOwner(items, stage);
          const owner = ownerId ? agentById(ownerId) : undefined;
          const droppable = canDrop(stage);
          const highlight = over === stage && droppable;
          const prev = FLOW_STAGES[idx - 1];
          const next = FLOW_STAGES[idx + 1];
          return (
            <section
              key={stage}
              aria-label={STAGE_LABEL[stage]}
              onDragOver={(e) => {
                if (droppable) {
                  e.preventDefault();
                  setOver(stage);
                }
              }}
              onDragLeave={() => setOver((o) => (o === stage ? null : o))}
              onDrop={(e) => onDrop(e, stage)}
              className={`status-transition flex min-h-64 w-72 shrink-0 snap-start flex-col rounded-lg border bg-surface md:w-auto md:min-w-52 md:flex-1 ${
                highlight ? "border-accent bg-accent-muted" : droppable ? "border-accent/40" : "border-border-subtle"
              }`}
            >
              <header className="border-b border-border-subtle p-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{STAGE_LABEL[stage]}</h2>
                  <span className="rounded-full bg-elevated px-2 font-mono text-xs text-secondary">{items.length}</span>
                </div>
                <div className="mt-1 flex min-h-5 items-center justify-between gap-2 text-secondary">
                  {owner ? <AgentTag name={owner.name} role={owner.role} /> : <span className="text-sm text-tertiary">sem responsável</span>}
                  <button
                    type="button"
                    disabled={agents.length === 0}
                    onClick={() => setNewTaskStage(stage)}
                    aria-label={`Nova tarefa em ${STAGE_LABEL[stage]}`}
                    className="btn shrink-0 rounded-[5px] border border-border px-2 py-0.5 text-xs text-secondary hover:bg-hover hover:text-primary disabled:opacity-50"
                  >
                    + Nova tarefa
                  </button>
                </div>
              </header>
              <div className="flex flex-1 flex-col gap-2 p-2">
                {items.length === 0 && <p className="m-auto py-8 text-sm text-tertiary">Nada aqui</p>}
                {items.map((task) => {
                  const taskOwner = agentById(task.ownerId);
                  const status = STATUS_VIEW[task.status];
                  return (
                    <motion.article
                      key={task.id}
                      layout
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      draggable
                      onDragStart={(e) => {
                        const ev = e as unknown as DragEvent;
                        ev.dataTransfer.setData(DRAG_TYPE, task.id);
                        ev.dataTransfer.effectAllowed = "move";
                        setDragging(task);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                      className={`cursor-grab rounded-md border border-border bg-elevated p-3 active:cursor-grabbing ${
                        dragging?.id === task.id ? "opacity-50" : ""
                      }`}
                    >
                      <p className="text-sm font-medium">{task.title}</p>
                      <div className="mt-1.5">{taskOwner && <AgentTag name={taskOwner.name} role={taskOwner.role} />}</div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="status-transition font-mono text-[11px]" style={{ color: status.color }}>
                          {status.label}
                        </span>
                        <span className="flex gap-1">
                          <button
                            type="button"
                            className="btn flex size-7 items-center justify-center rounded-[5px] border border-border text-secondary hover:bg-hover hover:text-primary"
                            disabled={!prev}
                            aria-label={prev ? `Voltar para ${STAGE_LABEL[prev]}` : "Sem etapa anterior"}
                            onClick={() => prev && move(task, prev)}
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            className="btn flex size-7 items-center justify-center rounded-[5px] border border-border text-secondary hover:bg-hover hover:text-primary"
                            disabled={!next}
                            aria-label={next ? `Avançar para ${STAGE_LABEL[next]}` : "Sem próxima etapa"}
                            onClick={() => next && move(task, next)}
                          >
                            →
                          </button>
                        </span>
                      </div>
                      <div className="mt-2 empty:hidden">
                        <TaskOutput task={task} />
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <AnimatePresence>
        {newTaskStage && (
          <NewTaskModal
            key="new-task"
            agents={agents}
            initialStage={newTaskStage}
            initialOwnerId={stageOwner(byStage.get(newTaskStage) ?? [], newTaskStage)}
            onClose={() => setNewTaskStage(null)}
            onSubmit={createNewTask}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
