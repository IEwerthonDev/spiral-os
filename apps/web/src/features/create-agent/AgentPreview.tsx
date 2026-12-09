import { CAPABILITIES, type AgentRole, type Permissions } from "@spiral/domain";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL } from "../../shared/ui/agent.tsx";
import { LEVELS } from "./agentFormData.ts";

interface Props {
  name: string;
  role: AgentRole;
  model: string;
  instructions: string;
  permissions: Permissions;
}

export function AgentPreview({ name, role, model, instructions, permissions }: Props) {
  const counts = LEVELS.map((l) => ({ ...l, n: CAPABILITIES.filter((c) => permissions[c] === l.value).length }));
  return (
    <aside aria-label="Pré-visualização" className="lg:sticky lg:top-6 lg:self-start">
      <p className="mb-1.5 text-sm text-secondary">Pré-visualização</p>
      <div className="rounded-md border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <AgentAvatar name={name.trim() || "?"} role={role} status="idle" size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-primary">{name.trim() || "Novo agente"}</p>
            <p className="text-xs" style={{ color: ROLE_COLOR[role] }}>
              {ROLE_LABEL[role]}
            </p>
          </div>
        </div>
        <p className="mt-3 font-mono text-[11px] text-tertiary">{model}</p>
        <p className="mt-2 line-clamp-4 text-xs text-secondary">{instructions.trim() || "Sem instruções ainda."}</p>
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-border-subtle pt-3 font-mono text-[11px] text-secondary">
          {counts.map((c) => (
            <li key={c.value}>
              {c.n} {c.label.toLowerCase()}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
