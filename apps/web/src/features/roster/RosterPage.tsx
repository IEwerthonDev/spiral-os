import { Link } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { AgentCard } from "./AgentCard.tsx";

function NewAgentButton() {
  return (
    <Link to="/agentes/novo" tabIndex={-1}>
      <Button>Novo agente</Button>
    </Link>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-16 text-center">
      <p className="text-sm font-semibold text-primary">Nenhum agente ainda</p>
      <p className="max-w-xs text-xs text-secondary">Crie seu primeiro agente para começar a delegar tarefas.</p>
      <NewAgentButton />
    </div>
  );
}

export function RosterPage() {
  const { agents, tasks, workload } = useWorkspace();

  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-lg font-semibold text-primary">Agentes</h1>
          <span className="font-mono text-xs text-tertiary">{agents.length}</span>
        </div>
        {agents.length > 0 && <NewAgentButton />}
      </header>

      {agents.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              taskCount={tasks.filter((t) => t.ownerId === agent.id).length}
              current={workload[agent.id]?.current}
            />
          ))}
        </div>
      )}
    </div>
  );
}
