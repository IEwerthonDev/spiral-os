import type { Agent } from "@spiral/domain";
import { motion } from "motion/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../../shared/ui/Button.tsx";
import { useModalA11y } from "../../shared/ui/useModalA11y.ts";

interface Props {
  agent: Agent;
  /** Agentes que podem receber as tarefas. */
  destinations: Agent[];
  openTasks: number;
  doneTasks: number;
  pendingApprovals: number;
  onClose: () => void;
  /** Deve lançar em caso de erro; a mensagem aparece no modal. */
  onConfirm: (reassignTo?: string) => Promise<void>;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const fieldClass = "w-full rounded-[4px] border border-border bg-elevated px-3 py-2 text-sm text-primary placeholder:text-tertiary";

/** Confirmação destrutiva: mostra o impacto, pede destino para as tarefas abertas e o nome do agente digitado. */
export function DeleteAgentModal({ agent, destinations, openTasks, doneTasks, pendingApprovals, onClose, onConfirm }: Props) {
  const [reassignTo, setReassignTo] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const firstRef = useRef<HTMLSelectElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descId = useId();
  const receiver = destinations.find((a) => a.id === reassignTo);
  const needsReceiver = openTasks > 0;
  const blocked = needsReceiver && destinations.length === 0;

  useModalA11y(panelRef, destinations.length > 0 ? firstRef : inputRef, onClose);

  const canDelete = !busy && !blocked && typed.trim() === agent.name && (!needsReceiver || receiver !== undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canDelete) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(receiver?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir o agente");
      setBusy(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-end justify-center bg-root/90 p-0 sm:items-start sm:p-4 sm:pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <motion.form
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onSubmit={submit}
        className="flex max-h-full w-full flex-col overflow-y-auto rounded-t-[10px] border border-border bg-surface shadow-2xl sm:max-w-[440px] sm:rounded-[10px]"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-error bg-error/10 text-error" aria-hidden>
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 4.5h11M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4 4.5l.6 8.1a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8.1M6.7 7v4M9.3 7v4" />
            </svg>
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="text-[15px] font-semibold text-primary">
              Excluir agente {agent.name}?
            </h2>
            <p id={descId} className="text-xs leading-[18px] text-secondary">
              Esta ação não pode ser desfeita. As tarefas abertas vão para o agente que você escolher e o histórico continua no audit log.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-y border-border-subtle bg-elevated px-5 py-3">
          <p className="font-mono text-[10px] tracking-wider text-tertiary">O QUE VAI ACONTECER</p>

          {needsReceiver ? (
            <p className="text-xs text-approval">
              {plural(openTasks, "tarefa aberta será reatribuída", "tarefas abertas serão reatribuídas")}
              {receiver ? ` para ${receiver.name}` : ""}
            </p>
          ) : (
            <p className="text-xs text-secondary">Nenhuma tarefa aberta para reatribuir.</p>
          )}

          {destinations.length > 0 ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${descId}-to`} className="text-xs text-secondary">
                {needsReceiver ? "Quem recebe as tarefas (obrigatório)" : "Quem recebe as tarefas concluídas (opcional)"}
              </label>
              <select
                id={`${descId}-to`}
                ref={firstRef}
                value={reassignTo}
                onChange={(e) => setReassignTo(e.target.value)}
                className={fieldClass}
                aria-required={needsReceiver}
              >
                <option value="">{needsReceiver ? "Escolha um agente" : "Ninguém"}</option>
                {destinations.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-tertiary">Cada tarefa fica registrada como handoff, com o motivo, na tarefa e no audit log.</span>
            </div>
          ) : (
            needsReceiver && (
              <p role="alert" className="text-xs text-error">
                Não há outro agente para receber as tarefas. Crie um agente antes de excluir este.
              </p>
            )
          )}

          <p className="text-xs text-secondary">
            {receiver
              ? `${plural(doneTasks, "tarefa concluída acompanha", "tarefas concluídas acompanham")} ${receiver.name}.`
              : `${plural(doneTasks, "tarefa concluída será removida", "tarefas concluídas serão removidas")} (o audit log mantém o histórico).`}
          </p>
          {pendingApprovals > 0 && (
            <p className="text-xs text-approval">{plural(pendingApprovals, "aprovação pendente será rejeitada", "aprovações pendentes serão rejeitadas")}.</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5 px-5 py-3.5">
          <label htmlFor={`${descId}-confirm`} className="text-xs text-secondary">
            Digite "{agent.name}" para confirmar:
          </label>
          <input
            id={`${descId}-confirm`}
            ref={inputRef}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder={agent.name}
            className={fieldClass}
          />
          {error && (
            <p role="alert" className="text-xs text-error">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" disabled={!canDelete}>
            {busy ? "Excluindo..." : "Excluir agente"}
          </Button>
        </div>
      </motion.form>
    </motion.div>
  );
}
