import { parseModelRef, type Agent, type ProviderModels, type ProviderSettingsView } from "@spiral/domain";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { Button } from "../../shared/ui/Button.tsx";
import { ProviderForm } from "./ProviderForm.tsx";
import { connectionStatus, PROVIDER_INFO, TONE_DOT, TONE_TEXT } from "./status.ts";

const MAX_CHIPS = 8;

function usedBy(agents: readonly Agent[], providerId: string): string[] {
  return agents.flatMap((a) => {
    try {
      return parseModelRef(a.model).providerId === providerId ? [a.name] : [];
    } catch {
      return [];
    }
  });
}

interface CardProps {
  view: ProviderSettingsView;
  listed: ProviderModels | undefined;
  agents: readonly Agent[];
  open: boolean;
  onToggle: () => void;
  onSaved: () => Promise<void>;
}

function ProviderCard({ view, listed, agents, open, onToggle, onSaved }: CardProps) {
  const info = PROVIDER_INFO[view.providerId];
  const status = connectionStatus(view, listed);
  const models = listed?.models ?? [];
  const users = usedBy(agents, view.providerId);

  return (
    <li id={`provedor-${view.providerId}`} className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">{info.name}</h3>
            <span className="rounded-sm border border-border px-1.5 py-0.5 font-mono text-[10px] text-tertiary">{info.kind}</span>
          </div>
          <p className="text-xs text-secondary">{info.description}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`flex items-center gap-1.5 text-xs ${TONE_TEXT[status.tone]}`}>
            <span className={`size-1.5 rounded-full ${TONE_DOT[status.tone]}`} aria-hidden />
            {status.label}
          </span>
          <Button variant="secondary" aria-expanded={open} onClick={onToggle}>
            {open ? "Fechar" : "Configurar"}
          </Button>
        </div>
      </div>

      {status.detail && <p className="mt-2 text-xs text-error">{status.detail}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[11px] text-tertiary">MODELOS</span>
        {models.length === 0 && <span className="text-xs text-tertiary">{status.tone === "ok" ? "nenhum modelo listado" : "indisponíveis"}</span>}
        {models.slice(0, MAX_CHIPS).map((m) => (
          <span key={m} className="rounded-sm bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-secondary">
            {m}
          </span>
        ))}
        {models.length > MAX_CHIPS && <span className="text-xs text-tertiary">+{models.length - MAX_CHIPS}</span>}
      </div>

      <p className="mt-2 text-xs text-tertiary">
        {users.length > 0 ? `Usado por ${users.join(", ")}` : "Nenhum agente usando"}
      </p>

      {open && <ProviderForm view={view} onSaved={onSaved} />}
    </li>
  );
}

interface Props {
  views: ProviderSettingsView[];
  models: ProviderModels[];
  openId: string | null;
  onOpen: (id: string | null) => void;
  onSaved: () => Promise<void>;
}

/** Aba "Modelos": cada provedor com status em texto, modelos disponíveis e formulário. */
export function ModelsTab({ views, models, openId, onOpen, onSaved }: Props) {
  const { agents } = useWorkspace();
  return (
    <section aria-labelledby="modelos-title" className="flex flex-col gap-4">
      <div>
        <h2 id="modelos-title" className="text-lg font-semibold">Modelos</h2>
        <p className="text-sm text-secondary">
          Modelos de IA disponíveis para seus agentes. O Spiral OS roda localmente: chaves e dados ficam na sua máquina.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {views.map((view) => (
          <ProviderCard
            key={view.providerId}
            view={view}
            listed={models.find((m) => m.provider === view.providerId)}
            agents={agents}
            open={openId === view.providerId}
            onToggle={() => onOpen(openId === view.providerId ? null : view.providerId)}
            onSaved={onSaved}
          />
        ))}
      </ul>
    </section>
  );
}
