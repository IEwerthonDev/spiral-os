import { AGENT_ROLES, DEFAULT_PERMISSIONS, type Agent, type AgentRole, type Capability, type PermissionLevel, type Permissions } from "@spiral/domain";
import { useId, useState, type FormEvent } from "react";
import { ROLE_COLOR, ROLE_LABEL } from "../../shared/ui/agent.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { Switch } from "../../shared/ui/Switch.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { fieldClass, ROLE_HINT, slugify } from "./agentFormData.ts";
import { AgentPreview } from "./AgentPreview.tsx";
import { DEFAULT_MODEL, useModelOptions } from "./modelOptions.ts";
import { PermissionsField } from "./PermissionsField.tsx";

export interface AgentFormValues {
  id: string;
  name: string;
  role: AgentRole;
  model: string;
  instructions: string;
  permissions: Permissions;
  autoRun: boolean;
}

interface Props {
  /** Com `agent`, o formulário edita: o id fica fixo. Sem ele, cria e deriva o id do nome. */
  agent?: Agent;
  /** Deve lançar em caso de erro (a mensagem aparece no formulário e no toast). */
  onSubmit: (values: AgentFormValues) => Promise<void>;
  onCancel: () => void;
}

/** Formulário compartilhado por "Criar agente" e "Editar agente". */
export function AgentForm({ agent, onSubmit, onCancel }: Props) {
  const editing = agent !== undefined;
  const toast = useToast();
  const uid = useId();

  const [name, setName] = useState(agent?.name ?? "");
  const [role, setRole] = useState<AgentRole>(agent?.role ?? "vendas");
  const [model, setModel] = useState<string>(agent?.model ?? DEFAULT_MODEL);
  const modelList = useModelOptions();
  const models = modelList.includes(model) ? modelList : [model, ...modelList];
  const [instructions, setInstructions] = useState(agent?.instructions ?? "");
  const [permissions, setPermissions] = useState<Permissions>(agent?.permissions ?? DEFAULT_PERMISSIONS);
  const [autoRun, setAutoRun] = useState(agent?.autoRun ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const id = agent?.id ?? slugify(name);
  const setLevel = (cap: Capability, level: PermissionLevel) => setPermissions((p) => ({ ...p, [cap]: level }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (!id) throw new Error("Dê um nome ao agente");
      await onSubmit({ id, name, role, model, instructions, permissions, autoRun });
    } catch (err) {
      const message = err instanceof Error ? err.message : editing ? "Não foi possível salvar o agente" : "Não foi possível criar o agente";
      setError(message);
      toast(message, "error");
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-primary">{editing ? `Editar ${agent.name}` : "Criar agente"}</h1>
        <p className="mt-1 text-sm text-secondary">
          {editing ? "Ajuste papel, modelo, instruções e até onde o agente pode agir sozinho." : "Defina papel, modelo e até onde o agente pode agir sozinho."}
        </p>
      </header>

      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-6">
          <div>
            <label htmlFor={`${uid}-name`} className="mb-1.5 block text-sm text-secondary">
              Nome
            </label>
            <input
              id={`${uid}-name`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="Ex.: Camila"
              autoComplete="off"
              aria-invalid={error !== null}
              aria-describedby={error ? `${uid}-error` : undefined}
              className={`${fieldClass} h-9`}
            />
            <p className="mt-1 font-mono text-[11px] text-tertiary">id: {id || "—"}</p>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm text-secondary">Papel</legend>
            <div className="grid grid-cols-2 gap-2">
              {AGENT_ROLES.map((r) => {
                const selected = role === r;
                return (
                  <label
                    key={r}
                    className="flex cursor-pointer items-start gap-3 rounded-md border bg-surface p-3 hover:bg-hover has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-accent"
                    style={{ borderColor: selected ? ROLE_COLOR[r] : "var(--color-border)" }}
                  >
                    <input type="radio" name={`${uid}-role`} value={r} checked={selected} onChange={() => setRole(r)} className="sr-only" />
                    <span className="mt-0.5 h-8 w-0.5 shrink-0 rounded-full" style={{ background: ROLE_COLOR[r] }} aria-hidden />
                    <span>
                      <span className="block text-sm font-medium text-primary">
                        {ROLE_LABEL[r]}
                        {selected && <span className="ml-2 font-mono text-[11px] text-secondary">selecionado</span>}
                      </span>
                      <span className="block text-xs text-tertiary">{ROLE_HINT[r]}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor={`${uid}-model`} className="mb-1.5 block text-sm text-secondary">
              Modelo
            </label>
            <select id={`${uid}-model`} value={model} onChange={(e) => setModel(e.target.value)} className={`${fieldClass} h-9 font-mono`}>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-instr`} className="mb-1.5 block text-sm text-secondary">
              Instruções
            </label>
            <textarea
              id={`${uid}-instr`}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={5}
              placeholder="Como o agente deve se comportar, tom de voz, limites…"
              className={`${fieldClass} resize-y py-2`}
            />
          </div>

          <PermissionsField idPrefix={uid} value={permissions} onChange={setLevel} />

          <div className="flex items-start gap-3 rounded-md border border-border bg-surface p-3">
            <Switch checked={autoRun} onChange={setAutoRun} label="Trabalhar sozinho" />
            <div>
              <p className="text-sm text-primary">
                Trabalhar sozinho <span className="ml-1 font-mono text-[11px] text-secondary">{autoRun ? "ligado" : "desligado"}</span>
              </p>
              <p className="text-xs text-tertiary">
                Ligado, o agente pega as tarefas da fila por conta própria, respeitando as permissões acima. Desligado, só executa quando você pedir.
              </p>
            </div>
          </div>

          {error && (
            <p id={`${uid}-error`} role="alert" className="rounded-md border border-error px-3 py-2 text-sm text-error">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {editing ? "Salvar alterações" : "Criar agente"}
            </Button>
          </div>
        </div>

        <AgentPreview name={name} role={role} model={model} instructions={instructions} permissions={permissions} />
      </form>
    </div>
  );
}
