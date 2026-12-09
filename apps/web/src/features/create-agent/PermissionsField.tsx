import { CAPABILITIES, type Capability, type PermissionLevel, type Permissions } from "@spiral/domain";
import { CAPABILITY_LABEL, LEVELS } from "./agentFormData.ts";

interface Props {
  idPrefix: string;
  value: Permissions;
  onChange: (capability: Capability, level: PermissionLevel) => void;
}

export function PermissionsField({ idPrefix, value, onChange }: Props) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-secondary">Permissões</legend>
      <div className="divide-y divide-border-subtle rounded-md border border-border bg-surface">
        {CAPABILITIES.map((cap) => (
          <div key={cap} role="radiogroup" aria-label={CAPABILITY_LABEL[cap]} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-primary">{CAPABILITY_LABEL[cap]}</span>
            <div className="inline-flex rounded-[5px] border border-border bg-root p-0.5">
              {LEVELS.map((l) => {
                const active = value[cap] === l.value;
                const tone = l.value === "autonomous" ? "text-accent" : l.value === "approval" ? "text-approval" : "text-error";
                return (
                  <label
                    key={l.value}
                    className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-xs has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-accent ${
                      active ? `bg-elevated font-semibold ${tone}` : "text-tertiary hover:text-secondary"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${idPrefix}-perm-${cap}`}
                      value={l.value}
                      checked={active}
                      onChange={() => onChange(cap, l.value)}
                      className="sr-only"
                    />
                    {l.label}
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
