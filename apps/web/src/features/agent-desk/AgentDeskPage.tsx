import type { TaskStatus } from "@spiral/domain";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { minutesSince, formatClock } from "../../shared/lib/time.ts";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL, StatusBadge } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { DangerZone } from "./DangerZone.tsx";
import { HandoffModal } from "./HandoffModal.tsx";
import { RunPanel } from "./run/RunPanel.tsx";

const TASK_STATUS: Record<TaskStatus, { label: string; color: string }> = {
  todo: { label: "na fila", color: "var(--color-tertiary)" },
  in_progress: { label: "em andamento", color: "var(--color-working)" },
  awaiting_approval: { label: "aguardando aprovação", color: "var(--color-approval)" },
  done: { label: "concluída", color: "var(--color-secondary)" },
  error: { label: "erro", color: "var(--color-error)" },
};

function ago(date: Date): string {
  const m = minutesSince(date);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  return formatClock(date);
}

/** progress pode vir em 0..1 ou 0..100. */
const toPercent = (p: number) => Math.max(0, Math.min(100, Math.round(p <= 1 ? p * 100 : p)));

export function AgentDeskPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { agents, tasks, activity, workload, agentById, handoff } = useWorkspace();
  const toast = useToast();
  const [handoffTaskId, setHandoffTaskId] = useState<string | null>(null);

  const agent = agentById(id);
  if (!agent) {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <h1 className="text-lg font-semibold">Agente não encontrado</h1>
        <p className="text-sm text-secondary">Nenhum agente com o id "{id}" existe neste workspace.</p>
        <Link to="/agentes" className="text-sm text-accent hover:underline">← Voltar para Agentes</Link>
      </div>
    );
  }

  const myTasks = tasks.filter((t) => t.ownerId === agent.id);
  const openTasks = myTasks.filter((t) => t.status !== "done");
  const load = workload[agent.id];
  const pct = load ? toPercent(load.progress) : 0;
  const timeline = activity.filter((a) => a.agentId === agent.id);
  const destinations = agents.filter((a) => a.id !== agent.id);
  const responsibilities = agent.instructions
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const canHandoff = openTasks.length > 0 && destinations.length > 0;

  async function submit(taskId: string, toId: string, context: string) {
    try {
      await handoff(taskId, toId, context);
      const to = agentById(toId);
      toast(`Handoff enviado${to ? ` para ${to.name}` : ""}`, "success");
      setHandoffTaskId(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível fazer o handoff", "error");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-6">
      <Link to="/agentes" className="text-xs text-secondary hover:text-primary">← Agentes</Link>

      <header className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center md:p-5">
        <AgentAvatar name={agent.name} role={agent.role} status={agent.status} size={56} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl font-semibold">{agent.name}</h1>
            <StatusBadge status={agent.status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-sm text-secondary">
            <span style={{ color: ROLE_COLOR[agent.role] }}>{ROLE_LABEL[agent.role]}</span>
            <span className="font-mono text-xs text-tertiary">{agent.model}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/agentes/${encodeURIComponent(agent.id)}/editar`} tabIndex={-1}>
            <Button variant="secondary">Editar</Button>
          </Link>
          <Button variant="secondary" disabled={!canHandoff} onClick={() => setHandoffTaskId(openTasks[0]?.id ?? null)}>
            Fazer handoff
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <section className="rounded-lg border border-border bg-surface p-4">
            <h2 className="mb-3 font-mono text-[11px] text-tertiary">TAREFA ATUAL</h2>
            {load?.current ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm">{load.current}</span>
                  <span className="font-mono text-xs text-secondary">{pct}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="status-transition h-full rounded-full" style={{ width: `${pct}%`, background: ROLE_COLOR[agent.role] }} />
                </div>
                <span className="text-xs text-tertiary">
                  {load.startedAt ? `iniciada ${ago(load.startedAt)} · ` : ""}{load.queue} na fila
                </span>
              </div>
            ) : (
              <p className="text-sm text-tertiary">Nenhuma tarefa em execução agora.</p>
            )}
          </section>

          <RunPanel key={agent.id} agent={agent} />

          <section>
            <h2 className="mb-3 font-mono text-[11px] text-tertiary">TAREFAS ({myTasks.length})</h2>
            {myTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-tertiary">
                {agent.name} não tem tarefas no momento.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {myTasks.map((t) => {
                  const s = TASK_STATUS[t.status];
                  return (
                    <li
                      key={t.id}
                      className="task-row status-transition flex flex-wrap items-center gap-3 rounded-md border border-border-subtle bg-elevated px-3 py-2.5"
                      data-error={t.status === "error" ? "" : undefined}
                    >
                      <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                      <span className="font-mono text-[11px]" style={{ color: s.color }}>{s.label}</span>
                      <Button
                        variant="ghost"
                        className="h-7 text-xs"
                        disabled={t.status === "done" || destinations.length === 0}
                        onClick={() => setHandoffTaskId(t.id)}
                      >
                        Fazer handoff
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <DangerZone agent={agent} />
        </div>

        <aside className="flex flex-col gap-6">
          <section className="rounded-lg border border-border bg-surface p-4">
            <h2 className="mb-3 font-mono text-[11px] text-tertiary">RESPONSABILIDADES</h2>
            {responsibilities.length === 0 ? (
              <p className="text-sm text-tertiary">Sem instruções definidas.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm text-secondary">
                {responsibilities.map((r) => (
                  <li key={r} className="flex gap-2">
                    <span className="mt-1.5 h-3 w-0.5 shrink-0 rounded-full" style={{ background: ROLE_COLOR[agent.role] }} aria-hidden />
                    {r}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-mono text-[11px] text-tertiary">LINHA DO TEMPO</h2>
            {timeline.length === 0 ? (
              <p className="text-sm text-tertiary">Sem atividade registrada.</p>
            ) : (
              <ol className="flex flex-col gap-3 border-l border-border pl-4">
                {timeline.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5">
                    <span className="text-sm">{a.text}</span>
                    <span className="font-mono text-[11px] text-tertiary">{ago(a.at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>

      <AnimatePresence>
        {handoffTaskId && (
          <HandoffModal
            key="handoff"
            from={agent}
            tasks={openTasks}
            initialTaskId={handoffTaskId}
            destinations={destinations}
            onClose={() => setHandoffTaskId(null)}
            onSubmit={submit}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
