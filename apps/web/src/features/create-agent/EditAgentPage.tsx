import { Link, useNavigate, useParams } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { AgentForm } from "./AgentForm.tsx";

/** Rota /agentes/:id/editar: o mesmo formulário de "Criar agente", já preenchido. */
export function EditAgentPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { agentById, updateAgent } = useWorkspace();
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

  return (
    <AgentForm
      key={agent.id}
      agent={agent}
      onCancel={() => void navigate(`/agentes/${agent.id}`)}
      onSubmit={async ({ name, role, model, instructions, permissions, autoRun }) => {
        const updated = await updateAgent(agent.id, { name, role, model, instructions, permissions, autoRun });
        toast(`Agente ${updated.name} atualizado`, "success");
        void navigate(`/agentes/${updated.id}`);
      }}
    />
  );
}
