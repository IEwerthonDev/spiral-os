import { useNavigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { AgentForm } from "./AgentForm.tsx";

export function CreateAgentPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { addAgent } = useWorkspace();

  return (
    <AgentForm
      onCancel={() => void navigate("/agentes")}
      onSubmit={async (values) => {
        const agent = await addAgent(values);
        toast(`Agente ${agent.name} criado`, "success");
        void navigate(`/agentes/${agent.id}`);
      }}
    />
  );
}
