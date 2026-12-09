import { TEAM_TEMPLATES, type TeamTemplate } from "@spiral/domain";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { fetchModels } from "../../shared/api/model-api.ts";
import { WorkspaceGate } from "../../shared/state/WorkspaceGate.tsx";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { ROLE_LABEL } from "../../shared/ui/agent.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { modelOptions, pickDefaultModel } from "../create-agent/modelOptions.ts";

const ACCENT: Record<string, string> = {
  agencia: "var(--color-accent)",
  freelancer: "var(--color-conteudo)",
  ecommerce: "var(--color-atendimento)",
  zero: "var(--color-tertiary)",
};

async function defaultModel(): Promise<string | undefined> {
  try {
    return pickDefaultModel(modelOptions(await fetchModels()));
  } catch {
    return undefined; // o servidor usa o padrão dele (ollama/llama3.2)
  }
}

function TemplateCard({ template, busy, disabled, onPick }: { template: TeamTemplate; busy: boolean; disabled: boolean; onPick: () => void }) {
  const color = ACCENT[template.id] ?? "var(--color-tertiary)";
  const count = template.agents.length;
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-busy={busy}
      className="status-transition group flex w-full flex-col gap-2 rounded-lg border border-border bg-surface p-4 text-left hover:border-accent/50 hover:bg-elevated focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="h-0.5 w-full rounded-full opacity-60" style={{ background: color }} aria-hidden />
      <span className="text-sm font-semibold text-primary">{template.name}</span>
      <span className="text-xs leading-[15px] text-tertiary">{template.description}</span>
      {count > 0 && (
        <span className="flex flex-wrap gap-1" aria-label="Agentes do modelo">
          {template.agents.map((a) => (
            <span key={a.id} className="rounded-[3px] border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-secondary">
              {ROLE_LABEL[a.role]}
            </span>
          ))}
        </span>
      )}
      <span className="mt-auto flex items-center justify-between pt-1 text-[11px]" style={{ color }}>
        <span>{busy ? "Criando..." : count === 0 ? "0 agentes" : `${count} ${count === 1 ? "agente" : "agentes"}`}</span>
        <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
      </span>
    </button>
  );
}

function OnboardingContent() {
  const { agents, applyTemplate } = useWorkspace();
  const navigate = useNavigate();
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  async function pick(template: TeamTemplate) {
    if (template.agents.length === 0) {
      void navigate("/agentes/novo");
      return;
    }
    setPending(template.id);
    try {
      const { created, skipped } = await applyTemplate(template.id, await defaultModel());
      toast(
        created.length === 0
          ? "Todos os agentes deste modelo já existem"
          : `Time ${template.name} pronto: ${created.length} ${created.length === 1 ? "agente criado" : "agentes criados"}${skipped.length > 0 ? `, ${skipped.length} já existiam` : ""}`,
        created.length === 0 ? "info" : "success",
      );
      void navigate("/");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Não foi possível criar o time", "error");
      setPending(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="flex items-center gap-1" aria-hidden>
        <span className="h-[3px] w-6 rounded-sm bg-accent" />
        <span className="h-[3px] w-2 rounded-sm bg-border" />
        <span className="h-[3px] w-2 rounded-sm bg-border" />
      </div>
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-primary">Monte seu time de agentes</h1>
        <p className="max-w-[460px] text-sm leading-[22px] text-secondary">
          O Spiral OS transforma agentes de IA num time com estrutura, responsabilidade e fluxo.
        </p>
      </div>

      {agents.length > 0 && (
        <p className="max-w-[460px] rounded-md border border-border-subtle bg-surface px-4 py-2 text-xs text-secondary" role="status">
          Você já tem {agents.length} {agents.length === 1 ? "agente" : "agentes"}. Um modelo só adiciona os agentes que ainda não existem.
        </p>
      )}

      <section aria-labelledby="tpl-title" className="flex w-full flex-col items-center gap-3">
        <h2 id="tpl-title" className="font-mono text-[9px] tracking-[0.12em] text-tertiary">
          COMECE COM UM MODELO
        </h2>
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TEAM_TEMPLATES.map((t) => (
            <TemplateCard key={t.id} template={t} busy={pending === t.id} disabled={pending !== null} onPick={() => void pick(t)} />
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3 rounded-md border border-border-subtle bg-surface px-4 py-2.5 text-xs text-secondary">
        <span>Você vai precisar conectar pelo menos um modelo de IA.</span>
        <Link to="/config?aba=modelos" className="rounded-[3px] border border-border bg-elevated px-2.5 py-1 text-[11px] text-accent hover:bg-hover">
          Configurar modelo
        </Link>
      </div>

      {agents.length > 0 && (
        <Link to="/" className="text-xs text-secondary hover:text-primary">
          ← Voltar para a Home
        </Link>
      )}
    </div>
  );
}

/** Rota /onboarding: tela cheia, sem a navegação principal (primeiro uso ou "Refazer onboarding"). */
export function OnboardingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-12 items-center border-b border-border-subtle px-6">
        <span className="flex items-center gap-2 text-[13px] font-bold text-primary">
          <span className="size-4 rounded-sm bg-accent" aria-hidden />
          Spiral OS
        </span>
        <span className="ml-auto text-[10px] text-tertiary">v0.1 · open source</span>
      </header>
      <main className="flex flex-1 flex-col">
        <WorkspaceGate>
          <OnboardingContent />
        </WorkspaceGate>
      </main>
      <footer className="flex h-10 items-center justify-center px-6 text-[10px] text-tertiary">
        roda local · seus dados nunca saem da máquina · 100% open source
      </footer>
    </div>
  );
}
