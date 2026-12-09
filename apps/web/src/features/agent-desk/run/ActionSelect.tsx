import { CAPABILITIES, CAPABILITY_LABELS, type Agent, type Capability, type PermissionLevel } from "@spiral/domain";

const LEVEL_LABEL: Record<PermissionLevel, string> = {
  autonomous: "autônomo",
  approval: "pede aprovação",
  blocked: "bloqueado",
};

/** Seletor opcional da ação pretendida; mostra o nível de permissão do agente em cada uma. */
export function ActionSelect({
  agent,
  value,
  onChange,
  disabled,
}: {
  agent: Agent;
  value: Capability | "";
  onChange: (value: Capability | "") => void;
  disabled?: boolean;
}) {
  const level = value ? agent.permissions[value] : null;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="run-action" className="text-xs text-secondary">Ação (opcional)</label>
      <select
        id="run-action"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(CAPABILITIES.find((c) => c === e.target.value) ?? "")}
        className="h-9 rounded-md border border-border bg-elevated px-2 text-sm focus:outline-2 focus:outline-accent disabled:opacity-60"
      >
        <option value="">Só responder (sempre permitido)</option>
        {CAPABILITIES.map((c) => (
          <option key={c} value={c} disabled={agent.permissions[c] === "blocked"}>
            {CAPABILITY_LABELS[c]} · {LEVEL_LABEL[agent.permissions[c]]}
          </option>
        ))}
      </select>
      {level === "approval" && <p className="text-xs text-approval">Esta ação precisa da sua aprovação antes de executar.</p>}
    </div>
  );
}