import type { ActivityItem } from "../../shared/state/seed.ts";
import { AgentTag } from "../../shared/ui/agent.tsx";
import { minutesSince } from "../../shared/lib/time.ts";
import { useWorkspace } from "../../shared/state/workspace.tsx";

export function RecentHandoffs({ items }: { items: ActivityItem[] }) {
  const { agentById } = useWorkspace();
  return (
    <section aria-label="Handoffs recentes">
      <h2 className="mb-2 text-sm font-semibold text-primary">Handoffs recentes</h2>
      {items.length === 0 ? (
        <p className="rounded-lg border border-border-subtle bg-surface px-4 py-6 text-center text-sm text-tertiary">Nenhum handoff ainda</p>
      ) : (
        <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface">
          {items.map((h) => {
            const agent = agentById(h.agentId);
            return (
              <li key={h.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                {agent && <AgentTag name={agent.name} role={agent.role} />}
                <span className="min-w-0 flex-1 text-sm text-secondary">{h.text}</span>
                <span className="font-mono text-[11px] text-tertiary">há {minutesSince(h.at)} min</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}