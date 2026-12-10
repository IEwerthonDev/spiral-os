import { CAPABILITIES, FLOW_STAGES, type Agent, type FlowStage, type NewTaskInput } from "@spiral/domain";
import { motion } from "motion/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useModalA11y } from "../../shared/ui/useModalA11y.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { CAPABILITY_LABEL, fieldClass } from "../create-agent/agentFormData.ts";
import { STAGE_LABEL } from "./labels.ts";

interface Props {
  agents: readonly Agent[];
  initialOwnerId?: string;
  initialStage?: FlowStage;
  onClose: () => void;
  /** Deve lançar em caso de erro (a mensagem aparece no modal); o modal fecha quem chama quando resolve. */
  onSubmit: (input: NewTaskInput) => Promise<void>;
}

/** Modal simples de "Nova tarefa": título, instrução, agente dono, etapa, ação e próximo agente. */
export function NewTaskModal({ agents, initialOwnerId, initialStage, onClose, onSubmit }: Props) {
  const uid = useId();
  const panelRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  useModalA11y(panelRef, titleRef, onClose);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState(initialOwnerId ?? agents[0]?.id ?? "");
  const [stage, setStage] = useState<FlowStage>(initialStage ?? "lead");
  const [action, setAction] = useState("");
  const [nextAgentId, setNextAgentId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        title,
        ownerId,
        stage,
        ...(description.trim() ? { description } : {}),
        ...(action ? { action } : {}),
        ...(nextAgentId ? { nextAgentId } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a tarefa");
      setSaving(false);
    }
  }

  const label = "mb-1.5 block font-mono text-[11px] text-tertiary";
  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-end justify-center bg-root/90 p-0 sm:items-start sm:p-4 sm:pt-[8vh]"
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
        aria-labelledby={`${uid}-title`}
        onSubmit={(e) => void submit(e)}
        noValidate
        className="flex max-h-full w-full flex-col overflow-y-auto rounded-t-[10px] border border-border bg-surface shadow-2xl sm:max-w-[560px] sm:rounded-[10px]"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h2 id={`${uid}-title`} className="text-[15px] font-semibold">Nova tarefa</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="btn flex size-7 items-center justify-center rounded-[4px] bg-elevated text-secondary hover:bg-hover hover:text-primary">
            ×
          </button>
        </div>

        <div className="flex flex-col gap-4 px-5 py-4">
          <div>
            <label htmlFor={`${uid}-name`} className={label}>TÍTULO</label>
            <input id={`${uid}-name`} ref={titleRef} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Proposta para a Acme" autoComplete="off" className={`${fieldClass} h-9`} />
          </div>

          <div>
            <label htmlFor={`${uid}-desc`} className={label}>INSTRUÇÃO PARA O AGENTE (OPCIONAL)</label>
            <textarea id={`${uid}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="O que deve ser feito e como entregar?" className={`${fieldClass} resize-y py-2`} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-owner`} className={label}>AGENTE DONO</label>
              <select id={`${uid}-owner`} value={ownerId} onChange={(e) => { setOwnerId(e.target.value); if (e.target.value === nextAgentId) setNextAgentId(""); }} className={`${fieldClass} h-9`}>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-stage`} className={label}>ETAPA DO FLUXO</label>
              <select id={`${uid}-stage`} value={stage} onChange={(e) => setStage(e.target.value as FlowStage)} className={`${fieldClass} h-9`}>
                {FLOW_STAGES.map((s) => (
                  <option key={s} value={s}>{STAGE_LABEL[s]}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-action`} className={label}>AÇÃO (OPCIONAL)</label>
              <select id={`${uid}-action`} value={action} onChange={(e) => setAction(e.target.value)} className={`${fieldClass} h-9`}>
                <option value="">Só gerar texto</option>
                {CAPABILITIES.map((c) => (
                  <option key={c} value={c}>{CAPABILITY_LABEL[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${uid}-next`} className={label}>ENTREGAR PARA (OPCIONAL)</label>
              <select id={`${uid}-next`} value={nextAgentId} onChange={(e) => setNextAgentId(e.target.value)} className={`${fieldClass} h-9`}>
                <option value="">Dono da próxima etapa</option>
                {agents.filter((a) => a.id !== ownerId).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-tertiary">
            A permissão do agente para a ação decide se ele executa sozinho, pede sua aprovação ou recusa. Ao concluir, a tarefa
            segue para o agente escolhido, com o resultado como contexto.
          </p>

          {error && (
            <p role="alert" className="rounded-md border border-error px-3 py-2 text-sm text-error">{error}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-3">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving || !ownerId}>{saving ? "Criando…" : "Criar tarefa"}</Button>
        </div>
      </motion.form>
    </motion.div>
  );
}
