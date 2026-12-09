import { Link, useSearchParams } from "react-router";
import { Button } from "../../shared/ui/Button.tsx";
import { IntegrationsTab } from "./IntegrationsTab.tsx";
import { ModelsTab } from "./ModelsTab.tsx";
import { NotificationsTab } from "./NotificationsTab.tsx";
import { useConfigData } from "./useConfigData.ts";

const TABS = [
  { id: "modelos", label: "Modelos" },
  { id: "integracoes", label: "Integrações" },
  { id: "notificacoes", label: "Notificações" },
] as const;

type TabId = (typeof TABS)[number]["id"];
const isTab = (value: string | null): value is TabId => TABS.some((t) => t.id === value);

function ConfigSkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <span className="sr-only">Carregando a configuração...</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton h-24 w-full" aria-hidden />
      ))}
    </div>
  );
}

/** Rota /config: Modelos, Integrações e Notificações. A aba e o provedor aberto ficam na URL (?aba=&provedor=). */
export function ConfigPage() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("aba");
  const tab: TabId = isTab(tabParam) ? tabParam : "modelos";
  const openId = params.get("provedor");
  const data = useConfigData();

  const go = (next: TabId, provider?: string | null) => {
    const search = new URLSearchParams({ aba: next });
    if (provider) search.set("provedor", provider);
    setParams(search, { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-4xl p-4 md:p-6">
      <div role="tablist" aria-label="Seções da configuração" className="mb-6 flex gap-1 border-b border-border-subtle">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`painel-${t.id}`}
            onClick={() => go(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm transition-colors ${tab === t.id ? "border-accent text-primary" : "border-transparent text-tertiary hover:text-secondary"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`painel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "notificacoes" && <NotificationsTab />}
        {tab !== "notificacoes" && data.status === "loading" && <ConfigSkeleton />}
        {tab !== "notificacoes" && data.status === "error" && (
          <div className="flex flex-col items-start gap-3" role="alert">
            <p className="text-sm text-secondary">{data.error}</p>
            <Button onClick={data.retry}>Tentar de novo</Button>
          </div>
        )}
        {tab === "modelos" && data.status === "ready" && (
          <ModelsTab views={data.views} models={data.models} openId={openId} onOpen={(id) => go("modelos", id)} onSaved={data.refresh} />
        )}
        {tab === "integracoes" && data.status === "ready" && (
          <IntegrationsTab views={data.views} models={data.models} onConfigure={(id) => go("modelos", id)} />
        )}
      </div>

      <section aria-labelledby="onboarding-title" className="mt-10 flex flex-col gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="onboarding-title" className="text-sm font-semibold text-primary">Onboarding</h2>
          <p className="text-xs text-secondary">Escolha de novo um modelo de time. Só entram os agentes que ainda não existem.</p>
        </div>
        <Link to="/onboarding" className="text-sm text-accent hover:underline">
          Refazer onboarding
        </Link>
      </section>
    </div>
  );
}
