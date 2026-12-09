import { AGENT_ROLES, CAPABILITIES, DEFAULT_PERMISSIONS, type AgentRole, type Capability, type PermissionLevel, type Permissions } from "@spiral/domain";
import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { AgentAvatar, ROLE_COLOR, ROLE_LABEL } from "../../shared/ui/agent.tsx";
import { DEFAULT_MODEL, useModelOptions } from "./modelOptions.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";

const CAPABILITY_LABEL: Record<Capability, string> = {
  send_email: "Enviar e-mails",
  edit_crm: "Editar CRM",
  publish_content: "Publicar conteúdo",
  spend_money: "Gastar dinheiro",
  access_files: "Acessar arquivos",
  handoff: "Fazer handoff",
};

const LEVELS: { value: PermissionLevel; label: string }[] = [
  { value: "autonomous", label: "Autônomo" },
  { value: "approval", label: "Aprovação" },
  { value: "blocked", label: "Bloqueado" },
];

const ROLE_HINT: Record<AgentRole, string> = {
  vendas: "Prospecta, qualifica e fecha",
  atendimento: "Responde e resolve clientes",
  conteudo: "Cria e publica conteúdo",
  operacoes: "Rotinas internas e processos",
};

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const fieldClass =
  "w-full rounded-[5px] border border-border bg-elevated px-3 text-sm text-primary placeholder:text-tertiary focus:border-accent focus:outline-none focus-visible:ring-1 focus-visible:ring-accent";

export function CreateAgentPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { addAgent } = useWorkspace();
  const uid = useId();

  const [name, setName] = useState("");
  const [role, setRole] = useState<AgentRole>("vendas");
  const [model, setModel] = useState<string>(DEFAULT_MODEL);
  const modelList = useModelOptions();
  const models = modelList.includes(model) ? modelList : [model, ...modelList];
  const [instructions, setInstructions] = useState("");
  const [permissions, setPermissions] = useState<Permissions>(DEFAULT_PERMISSIONS);
  const [error, setError] = useState<string | null>(null);

  const id = slugify(name);
  const setLevel = (cap: Capability, level: PermissionLevel) => setPermissions((p) => ({ ...p, [cap]: level }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (!id) throw new Error("Dê um nome ao agente");
      const agent = await addAgent({ id, name, role, model, instructions, permissions });
      toast(`Agente ${agent.name} criado`, "success");
      void navigate(`/agentes/${agent.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível criar o agente";
      setError(message);
      toast(message, "error");
    }
  };

  const counts = LEVELS.map((l) => ({ ...l, n: CAPABILITIES.filter((c) => permissions[c] === l.value).length }));

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold text-primary">Criar agente</h1>
        <p className="mt-1 text-sm text-secondary">Defina papel, modelo e até onde o agente pode agir sozinho.</p>
      </header>

      <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[1fr_300px]">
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

          <fieldset>
            <legend className="mb-1.5 text-sm text-secondary">Permissões</legend>
            <div className="divide-y divide-border-subtle rounded-md border border-border bg-surface">
              {CAPABILITIES.map((cap) => (
                <div key={cap} role="radiogroup" aria-label={CAPABILITY_LABEL[cap]} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm text-primary">{CAPABILITY_LABEL[cap]}</span>
                  <div className="inline-flex rounded-[5px] border border-border bg-root p-0.5">
                    {LEVELS.map((l) => {
                      const active = permissions[cap] === l.value;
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
                            name={`${uid}-perm-${cap}`}
                            value={l.value}
                            checked={active}
                            onChange={() => setLevel(cap, l.value)}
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

          {error && (
            <p id={`${uid}-error`} role="alert" className="rounded-md border border-error px-3 py-2 text-sm text-error">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => void navigate("/agentes")}>
              Cancelar
            </Button>
            <Button type="submit">Criar agente</Button>
          </div>
        </div>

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
      </form>
    </div>
  );
}
