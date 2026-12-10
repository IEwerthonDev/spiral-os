import type { Agent, Approval, Capability } from "@spiral/domain";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation } from "react-router";
import { runAgent } from "../../../shared/api/model-api.ts";
import { useWorkspace } from "../../../shared/state/workspace.tsx";
import { Button } from "../../../shared/ui/Button.tsx";
import { useToast } from "../../../shared/ui/Toast.tsx";
import { ActionSelect } from "./ActionSelect.tsx";
import { useRunHistory } from "./history.ts";
import { PendingApproval } from "./PendingApproval.tsx";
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
  const [action, setAction] = useState<Capability | "">("");
  const [awaiting, setAwaiting] = useState<Approval | null>(null);
  const [rejected, setRejected] = useState(false);
  const settled = useRef<string | null>(null);
  const { refreshApprovals } = useWorkspace();
  const controller = useRef<AbortController | null>(null);
  const { hash, key } = useLocation();

  // Vindo da paleta de comandos (#executar): rola até o painel e foca na instrução.
  useEffect(() => {
    if (hash !== "#executar") return;
    const field = document.getElementById("run-input");
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
    field?.focus({ preventScroll: true });
  }, [hash, key]);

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
    setRejected(false);
    setAwaiting(null);
    try {
      const outcome = await runAgent(agent.id, text, action || undefined, ctl.signal);
      if (outcome.kind === "approval") {
        settled.current = null;
        setAwaiting(outcome.approval);
        void refreshApprovals(); // a Home passa a listar o pedido
        toast("Pedido enviado para aprovação", "info");
      } else {
        add(text, outcome.result);
      }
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

  /** A aprovação foi decidida na Home: mostra o resultado, o erro ou a rejeição. */
  function onApprovalChange(approval: Approval) {
    if (approval.state === "pending") return;
    const run = approval.run;
    if (approval.state === "approved" && !run?.result && !run?.error) {
      setAwaiting(approval); // aprovada, o servidor ainda está executando
      return;
    }
    if (settled.current === approval.id) return;
    settled.current = approval.id;
    setAwaiting(null);
    if (approval.state === "rejected") {
      setRejected(true);
    } else if (run?.result) {
      add(run.input, run.result);
      toast("Aprovada: resultado disponível", "success");
    } else if (run?.error) {
      setError(run.error);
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
    <section id="executar" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" aria-labelledby="run-title">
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
      {status?.state === "unavailable" && (
        <p role="alert" className="text-sm text-error">
          {status.hint}{" "}
          <Link to="/config?aba=modelos" className="underline">Abrir Config</Link>
        </p>
      )}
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
      <ActionSelect agent={agent} value={action} onChange={setAction} disabled={running} />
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
      {awaiting && !running && <PendingApproval approval={awaiting} onChange={onApprovalChange} />}
      {rejected && !running && <p role="status" className="rounded-md border border-border p-3 text-sm text-secondary">Pedido rejeitado na Home: nada foi executado.</p>}
      {latest && !running && !error && !awaiting && !rejected && <RunResult result={latest.result} />}
      <RunHistory entries={error || running || awaiting || rejected ? entries : older} />
    </section>
  );
}