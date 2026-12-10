import type { Agent, Task } from "@spiral/domain";
import { Button } from "../../shared/ui/Button.tsx";
import { TASK_STATUS_VIEW } from "../tasks/labels.ts";
import { TaskOutput } from "../tasks/TaskOutput.tsx";

interface Props {
  agent: Agent;
  tasks: readonly Task[];
  canHandoff: boolean;
  onHandoff: (taskId: string) => void;
  onNew: () => void;
}

/** Tarefas da Mesa: status em texto, resultado/erro expansível, handoff e "Nova tarefa". */
export function TaskList({ agent, tasks, canHandoff, onHandoff, onNew }: Props) {
  return (
    <section aria-label="Tarefas">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] text-tertiary">TAREFAS ({tasks.length})</h2>
        <Button variant="secondary" className="h-7 text-xs" onClick={onNew}>
          Nova tarefa
        </Button>
      </div>
      {tasks.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-tertiary">
          {agent.name} não tem tarefas no momento.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {tasks.map((t) => {
            const s = TASK_STATUS_VIEW[t.status];
            return (
              <li
                key={t.id}
                className="task-row status-transition flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-border-subtle bg-elevated px-3 py-2.5"
                data-error={t.status === "error" ? "" : undefined}
              >
                <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                <span className="font-mono text-[11px]" style={{ color: s.color }}>{s.label}</span>
                <Button variant="ghost" className="h-7 text-xs" disabled={t.status === "done" || !canHandoff} onClick={() => onHandoff(t.id)}>
                  Fazer handoff
                </Button>
                <TaskOutput task={t} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
