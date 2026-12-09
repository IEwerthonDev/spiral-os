import type { Agent, Task } from "@spiral/domain";
import { motion } from "motion/react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AgentTag } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";

interface Props {
  from: Agent;
  /** Tarefas elegíveis (do agente de origem). */
  tasks: Task[];
  initialTaskId: string;
  destinations: Agent[];
  onClose: () => void;
  /** Deve lançar em caso de erro; o modal só fecha quando resolve. */
  onSubmit: (taskId: string, toId: string, context: string) => void;
}

export function HandoffModal({ from, tasks, initialTaskId, destinations, onClose, onSubmit }: Props) {
  const [taskId, setTaskId] = useState(initialTaskId);
  const [toId, setToId] = useState<string>(destinations[0]?.id ?? "");
  const [context, setContext] = useState("");
  const firstRef = useRef<HTMLSelectElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const task = tasks.find((t) => t.id === taskId);

  useEffect(() => {
    firstRef.current?.focus();
    const previous = document.activeElement;
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = panelRef.current.querySelectorAll<HTMLElement>("button, select, textarea, input, [href]");
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(taskId, toId, context);
  }

  const fieldClass = "w-full rounded-[5px] border border-border bg-elevated px-3 py-2 text-sm text-primary placeholder:text-tertiary";

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-end justify-center bg-root/90 p-0 sm:items-start sm:p-4 sm:pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.form
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={submit}
        className="flex max-h-full w-full flex-col overflow-y-auto rounded-t-[10px] border border-border bg-surface shadow-2xl sm:max-w-[560px] sm:rounded-[10px]"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h2 id={titleId} className="text-[15px] font-semibold">Fazer handoff</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="btn flex size-7 items-center justify-center rounded-[4px] bg-elevated text-secondary hover:bg-hover hover:text-primary">
            ×
          </button>
        </div>

        <div className="flex flex-col gap-4 px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ho-task" className="font-mono text-[11px] text-tertiary">ITEM TRANSFERIDO</label>
            {tasks.length > 1 ? (
              <select id="ho-task" ref={firstRef} value={taskId} onChange={(e) => setTaskId(e.target.value)} className={fieldClass}>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            ) : (
              <div className="rounded-[5px] border border-border-subtle bg-elevated px-3 py-2 text-sm">{task?.title}</div>
            )}
            <div className="flex items-center gap-2 text-xs text-secondary">
              <span>de</span>
              <AgentTag name={from.name} role={from.role} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ho-to" className="font-mono text-[11px] text-tertiary">AGENTE DE DESTINO</label>
            <select
              id="ho-to"
              ref={tasks.length > 1 ? undefined : firstRef}
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className={fieldClass}
            >
              {destinations.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ho-context" className="font-mono text-[11px] text-tertiary">CONTEXTO (OBRIGATÓRIO)</label>
            <textarea
              id="ho-context"
              required
              rows={4}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="O que o próximo agente precisa saber para continuar?"
              className={`${fieldClass} resize-none`}
            />
            <span className="text-xs text-tertiary">Mínimo de 10 caracteres.</span>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-3">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={!toId || !task}>Transferir</Button>
        </div>
      </motion.form>
    </motion.div>
  );
}
