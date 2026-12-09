import { urgency, type Approval } from "@spiral/domain";
import { AnimatePresence, motion } from "motion/react";
import { AgentTag } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { minutesSince } from "../../shared/lib/time.ts";
import { useToast } from "../../shared/ui/Toast.tsx";
import { useWorkspace } from "../../shared/state/workspace.tsx";

const URGENCY_LABEL = { low: "baixa", medium: "média", high: "alta" } as const;

export function ApprovalsBanner({ pending }: { pending: Approval[] }) {
  const { agentById, decideApproval } = useWorkspace();
  const toast = useToast();

  const decide = async (a: Approval, decision: "approved" | "rejected") => {
    try {
      const decided = await decideApproval(a.id, decision);
      if (decided.run?.error) {
        toast(`Aprovada, mas a execução falhou: ${decided.run.error}`, "error");
        return;
      }
      toast(decision === "approved" ? "Ação aprovada" : "Ação rejeitada", decision === "approved" ? "success" : "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível decidir", "error");
    }
  };

  if (pending.length === 0) {
    return (
      <section className="rounded-lg border border-border-subtle bg-surface px-4 py-6 text-center">
        <p className="text-sm text-primary">Tudo em dia</p>
        <p className="text-xs text-tertiary">Nenhuma aprovação pendente. Os agentes seguem sozinhos.</p>
      </section>
    );
  }

  return (
    <section aria-label="Precisa de você" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-approval">Precisa de você ({pending.length})</h2>
      <AnimatePresence initial={false}>
        {pending.map((a) => {
          const agent = agentById(a.agentId);
          const level = urgency(a);
          return (
            <motion.article
              key={a.id}
              layout
              exit={{ opacity: 0, height: 0 }}
              className="approval-banner flex flex-col gap-3 rounded-lg border border-approval/40 bg-surface p-4 md:flex-row md:items-center"
              data-urgency={level}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary">
                  {agent && <AgentTag name={agent.name} role={agent.role} />}
                  <span className="font-mono">há {minutesSince(a.requestedAt)} min</span>
                  <span className="font-mono text-approval">urgência {URGENCY_LABEL[level]}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-primary">{a.action}</p>
                <p className="text-xs text-secondary">{a.reasoning}</p>
                <p className="mt-1 font-mono text-[11px] text-tertiary">Impacto: {a.impact}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => decide(a, "rejected")}>Rejeitar</Button>
                <Button onClick={() => decide(a, "approved")}>Aprovar</Button>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </section>
  );
}