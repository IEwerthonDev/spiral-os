import { useEffect } from "react";
import { Navigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { minutesSince } from "../../shared/lib/time.ts";
import { ApprovalsBanner } from "./ApprovalsBanner.tsx";
import { RecentHandoffs } from "./RecentHandoffs.tsx";
import { StationCard } from "./StationCard.tsx";
import { StatusStrip } from "./StatusStrip.tsx";

export function HomePage() {
  const { agents, tasks, approvals, activity, workload, agentById, refreshApprovals } = useWorkspace();

  // Aprovações novas (pedidos de execução dos agentes): atualiza ao abrir e ao voltar para a janela.
  useEffect(() => {
    void refreshApprovals();
    const onFocus = () => void refreshApprovals();
    const onVisible = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshApprovals]);
  // Primeiro uso: sem agentes não há central para mostrar, segue para o onboarding.
  if (agents.length === 0) return <Navigate to="/onboarding" replace />;

  const pending = approvals.filter((a) => a.state === "pending");
  const last = activity[0];
  const lastAgent = last && agentById(last.agentId);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6">
      <header>
        <h1 className="text-lg font-semibold text-primary">Central de comando</h1>
        <p className="text-sm text-secondary">Seus agentes, o que estão fazendo e o que precisa de você.</p>
      </header>

      <StatusStrip
        stats={[
          { label: "agentes trabalhando", value: agents.filter((a) => a.status === "working").length, tone: "accent" },
          { label: "aprovações pendentes", value: pending.length, tone: pending.length > 0 ? "approval" : undefined },
          { label: "tarefas ativas", value: tasks.filter((t) => t.status !== "done").length },
          { label: "handoffs recentes", value: activity.length },
        ]}
      />

      <ApprovalsBanner pending={pending} />

      <section aria-label="Agentes" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {agents.map((a) => (
          <StationCard key={a.id} agent={a} workload={workload[a.id]} />
        ))}
      </section>

      <RecentHandoffs items={activity.slice(0, 5)} />

      <footer className="font-mono text-[11px] text-tertiary">
        {last ? `último: ${lastAgent?.name ?? "agente"} · ${last.text} · há ${minutesSince(last.at)} min` : "último: nenhuma atividade"}
      </footer>
    </div>
  );
}