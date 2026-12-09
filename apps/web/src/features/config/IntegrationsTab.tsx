import type { ProviderModels, ProviderSettingsView } from "@spiral/domain";
import { Button } from "../../shared/ui/Button.tsx";
import { COMING_SOON, connectionStatus, isConnected, PROVIDER_INFO, TONE_DOT, TONE_TEXT } from "./status.ts";

function ProviderCard({ view, listed, onConfigure }: { view: ProviderSettingsView; listed: ProviderModels | undefined; onConfigure: () => void }) {
  const info = PROVIDER_INFO[view.providerId];
  const status = connectionStatus(view, listed);
  const connected = isConnected(view);
  const models = listed?.models ?? [];
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{info.name}</h3>
          <span className="rounded-sm border border-border px-1.5 py-0.5 font-mono text-[10px] text-tertiary">{info.kind}</span>
        </div>
        <span className={`flex items-center gap-1.5 text-xs ${TONE_TEXT[status.tone]}`}>
          <span className={`size-1.5 rounded-full ${TONE_DOT[status.tone]}`} aria-hidden />
          {status.label}
        </span>
      </div>
      <p className="text-xs text-secondary">{info.description}</p>
      {connected && models.length > 0 && (
        <p className="truncate font-mono text-[11px] text-tertiary">
          {models.slice(0, 3).join(" · ")}
          {models.length > 3 ? ` · +${models.length - 3}` : ""}
        </p>
      )}
      <div className="mt-auto pt-2">
        <Button variant={connected ? "secondary" : "primary"} onClick={onConfigure}>
          {connected ? "Configurar" : "Conectar"}
        </Button>
      </div>
    </li>
  );
}

interface Props {
  views: ProviderSettingsView[];
  models: ProviderModels[];
  onConfigure: (providerId: string) => void;
}

/** Aba "Integrações": provedores conectados e disponíveis; os que ainda não existem aparecem como "em breve". */
export function IntegrationsTab({ views, models, onConfigure }: Props) {
  const connected = views.filter(isConnected);
  const available = views.filter((v) => !isConnected(v));
  const render = (view: ProviderSettingsView) => (
    <ProviderCard key={view.providerId} view={view} listed={models.find((m) => m.provider === view.providerId)} onConfigure={() => onConfigure(view.providerId)} />
  );
  return (
    <section aria-labelledby="integracoes-title" className="flex flex-col gap-6">
      <div>
        <h2 id="integracoes-title" className="text-lg font-semibold">Integrações</h2>
        <p className="text-sm text-secondary">
          Conecte provedores de modelos para disponibilizá-los aos seus agentes. O Spiral OS é agnóstico: funciona com qualquer LLM.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-mono text-[11px] text-tertiary">CONECTADOS ({connected.length})</h3>
        {connected.length === 0 ? (
          <p className="rounded-lg border border-border-subtle bg-surface px-4 py-6 text-sm text-tertiary">
            Nenhum provedor conectado ainda. Conecte um abaixo.
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">{connected.map(render)}</ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-mono text-[11px] text-tertiary">DISPONÍVEIS ({available.length})</h3>
        {available.length === 0 ? (
          <p className="rounded-lg border border-border-subtle bg-surface px-4 py-6 text-sm text-tertiary">Todos os provedores já estão conectados.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">{available.map(render)}</ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-mono text-[11px] text-tertiary">EM BREVE</h3>
        <ul className="grid gap-3 md:grid-cols-3">
          {COMING_SOON.map((p) => (
            <li key={p.name} className="flex flex-col gap-1 rounded-lg border border-border-subtle bg-surface p-4 opacity-70">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{p.name}</h3>
                <span className="text-xs text-tertiary">em breve</span>
              </div>
              <p className="text-xs text-secondary">{p.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
