import type { Agent } from "@spiral/domain";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { runAgent } from "../../../shared/api/model-api.ts";
import { Button } from "../../../shared/ui/Button.tsx";
import { useToast } from "../../../shared/ui/Toast.tsx";
import { useRunHistory } from "./history.ts";
import { providerStatus } from "./providers.ts";
import { RunHistory } from "./RunHistory.tsx";
import { RunResult } from "./RunResult.tsx";
import { useProviders } from "./useProviders.ts";

/** Painel "Executar": roda uma instrução com o modelo do agente. */
export function RunPanel({ agent }: { agent: Agent }) {
  const toast = useToast();
  const providers = useProviders();
  const { entries, add } = useRunHistory(agent.id);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  // Cancela uma execução em andamento ao sair da página.
  useEffect(() => () => controller.current?.abort(), []);

  const status = providers.status === "ready" ? providerStatus(agent.model, providers.providers) : null;
  const blocked = status?.state === "unavailable";
  const canRun = !running && !blocked && input.trim().length > 0;

  async function run() {
    if (!canRun) return;
    const text = input.trim();
    const ctl = new AbortController();
    controller.current = ctl;
    setRunning(true);
    setError(null);
    try {
      const result = await runAgent(agent.id, text, ctl.signal);
      add(text, result);
    } catch (e) {
      if (ctl.signal.aborted) {
        toast("Execução cancelada", "info");
      } else {
        const message = e instanceof Error ? e.message : "Não foi possível executar a tarefa";
        setError(message);
        toast(message, "error");
      }
    } finally {
      setRunning(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run();
    }
  }

  const [latest, ...older] = entries;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" aria-labelledby="run-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="run-title" className="font-mono text-[11px] text-tertiary">EXECUTAR</h2>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-tertiary">{agent.model}</span>
          {providers.status === "loading" && <span className="skeleton h-4 w-24" aria-label="Verificando provedor" />}
          {status?.state === "available" && <span className="text-working">provedor disponível</span>}
          {status?.state === "unavailable" && <span className="text-error">provedor indisponível</span>}
        </div>
      </div>

      {providers.status === "failed" && (
        <p className="text-xs text-tertiary">Não foi possível verificar os provedores ({providers.message}). Você ainda pode tentar executar.</p>
      )}
      {status?.state === "unavailable" && <p role="alert" className="text-sm text-error">{status.hint}</p>}
      {status?.state === "available" && status.warning && <p className="text-xs text-tertiary">Aviso do provedor: {status.warning}</p>}

      <label htmlFor="run-input" className="sr-only">Instrução para {agent.name}</label>
      <textarea
        id="run-input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={running}
        rows={4}
        placeholder={`Descreva a tarefa para ${agent.name}…`}
        className="w-full resize-y rounded-md border border-border bg-elevated p-3 text-sm focus:outline-2 focus:outline-accent disabled:opacity-60"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!canRun} onClick={() => void run()}>{running ? "Executando…" : "Executar"}</Button>
        {running && (
          <Button variant="secondary" onClick={() => controller.current?.abort()}>Cancelar</Button>
        )}
        <span className="text-xs text-tertiary">Ctrl/⌘ + Enter envia</span>
      </div>

      {running && (
        <div className="flex flex-col gap-2" role="status" aria-label="Executando">
          <div className="skeleton h-4 w-3/4" aria-hidden />
          <div className="skeleton h-4 w-full" aria-hidden />
          <div className="skeleton h-4 w-2/3" aria-hidden />
        </div>
      )}
      {error && !running && <p role="alert" className="rounded-md border border-error/40 p-3 text-sm text-error">{error}</p>}
      {latest && !running && !error && <RunResult result={latest.result} />}
      <RunHistory entries={error || running ? entries : older} />
    </section>
  );
}