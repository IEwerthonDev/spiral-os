import type { Agent } from "@spiral/domain";
import { useState } from "react";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { Switch } from "../../shared/ui/Switch.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";

const OUTCOME_TEXT = {
  idle: "Nenhuma tarefa na fila",
  done: "Tarefa concluída",
  awaiting_approval: "A tarefa aguarda sua aprovação",
  error: "A tarefa terminou com erro (veja o motivo na lista)",
} as const;

/** Trabalho autônomo da Mesa: liga/desliga "Trabalhar sozinho" e roda a próxima tarefa agora. */
export function AutoWorkPanel({ agent, queued }: { agent: Agent; queued: number }) {
  const { setAutoRun, processNext, processing, agentById } = useWorkspace();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const running = processing.includes(agent.id);

  async function toggle(enabled: boolean) {
    setSaving(true);
    try {
      await setAutoRun(agent.id, enabled);
      toast(enabled ? `${agent.name} vai trabalhar sozinho` : `${agent.name} só trabalha quando você pedir`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível alterar o trabalho autônomo", "error");
    } finally {
      setSaving(false);
    }
  }

  async function run() {
    try {
      const out = await processNext(agent.id);
      const to = out.handedOffTo ? agentById(out.handedOffTo) : undefined;
      const base = OUTCOME_TEXT[out.outcome];
      toast(to ? `${base} e entregue para ${to.name}` : base, out.outcome === "error" ? "error" : "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível processar a tarefa", "error");
    }
  }

  return (
    <section aria-labelledby="auto-title" className="rounded-lg border border-border bg-surface p-4">
      <h2 id="auto-title" className="mb-3 font-mono text-[11px] text-tertiary">TRABALHO AUTÔNOMO</h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Switch checked={agent.autoRun} onChange={(v) => void toggle(v)} label="Trabalhar sozinho" disabled={saving} />
          <div>
            <p className="text-sm">Trabalhar sozinho</p>
            <p className="text-xs text-secondary" aria-live="polite">
              {agent.autoRun
                ? "Ligado: pega as tarefas da fila e entrega o resultado, respeitando as permissões."
                : "Desligado: só executa quando você pedir."}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Button variant="secondary" onClick={() => void run()} disabled={running || queued === 0}>
            {running ? "Processando…" : "Processar próxima"}
          </Button>
          <span className="text-xs text-tertiary" aria-live="polite">
            {running ? "Aguardando o modelo responder" : queued === 0 ? "Fila vazia" : `${queued} na fila`}
          </span>
        </div>
      </div>
    </section>
  );
}
