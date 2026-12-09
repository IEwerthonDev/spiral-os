import type { ProviderModels, ProviderSettingsView } from "@spiral/domain";
import { useCallback, useEffect, useState } from "react";
import { fetchModels } from "../../shared/api/model-api.ts";
import { fetchProviderSettings } from "../../shared/api/settings-api.ts";
import { notifyModelsChanged } from "../../shared/state/models-version.ts";

export type ConfigStatus = "loading" | "ready" | "error";

export interface ConfigData {
  views: ProviderSettingsView[];
  models: ProviderModels[];
  status: ConfigStatus;
  error: string | null;
  /** Recarrega config + modelos e avisa o resto do app (Executar, Criar agente) para recarregar /api/models. */
  refresh: () => Promise<void>;
  retry: () => void;
}

/** Config dos provedores (o que está salvo) junto com o que o servidor realmente lista (/api/models). */
export function useConfigData(): ConfigData {
  const [views, setViews] = useState<ProviderSettingsView[]>([]);
  const [models, setModels] = useState<ProviderModels[]>([]);
  const [status, setStatus] = useState<ConfigStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    // A lista de modelos pode falhar sozinha (servidor sem rede): a config ainda aparece.
    const [loadedViews, loadedModels] = await Promise.all([fetchProviderSettings(), fetchModels().catch((): ProviderModels[] => [])]);
    setViews(loadedViews);
    setModels(loadedModels);
  }, []);

  useEffect(() => {
    let alive = true;
    load().then(
      () => {
        if (!alive) return;
        setError(null);
        setStatus("ready");
      },
      (e: unknown) => {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Falha ao carregar a configuração");
        setStatus("error");
      },
    );
    return () => {
      alive = false;
    };
  }, [load, attempt]);

  const refresh = useCallback(async () => {
    await load();
    notifyModelsChanged();
  }, [load]);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  return { views, models, status, error, refresh, retry };
}
