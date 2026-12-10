import type { Task } from "@spiral/domain";
import { useId, useState } from "react";

/** Resultado, erro e instrução de uma tarefa, recolhidos até o usuário pedir. */
export function TaskOutput({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!task.result && !task.error && !task.description) return null;

  const label = task.error ? "erro" : task.result ? "resultado" : "instrução";
  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="font-mono text-[11px] text-secondary underline-offset-2 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
      >
        {open ? `Ocultar ${label}` : `Ver ${label}`}
      </button>
      {open && (
        <div id={panelId} className="mt-2 flex flex-col gap-2 rounded-[5px] border border-border-subtle bg-surface p-3 text-sm">
          {task.description && <Block title="INSTRUÇÃO" text={task.description} />}
          {task.result && <Block title="RESULTADO" text={task.result} />}
          {task.error && <Block title="ERRO" text={task.error} tone="error" />}
        </div>
      )}
    </div>
  );
}

function Block({ title, text, tone }: { title: string; text: string; tone?: "error" }) {
  return (
    <div>
      <p className={`font-mono text-[11px] ${tone === "error" ? "text-error" : "text-tertiary"}`}>{title}</p>
      <p className="mt-0.5 max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-secondary" style={{ colorScheme: "dark" }}>
        {text}
      </p>
    </div>
  );
}
