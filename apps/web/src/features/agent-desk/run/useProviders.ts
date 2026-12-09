import type { ProviderModels } from "@spiral/domain";
import { useEffect, useState } from "react";
import { fetchModels } from "../../../shared/api/model-api.ts";
import { useModelsVersion } from "../../../shared/state/models-version.ts";

export type ProvidersState =
  | { status: "loading" }
  | { status: "ready"; providers: ProviderModels[] }
  | { status: "failed"; message: string };

/** Carrega GET /api/models ao montar o painel e de novo sempre que a config de provedores muda. */
export function useProviders(): ProvidersState {
  const [state, setState] = useState<ProvidersState>({ status: "loading" });
  const version = useModelsVersion();
  useEffect(() => {
    let alive = true;
    fetchModels().then(
      (providers) => alive && setState({ status: "ready", providers }),
      (e: unknown) => alive && setState({ status: "failed", message: e instanceof Error ? e.message : "Falha ao listar modelos" }),
    );
    return () => {
      alive = false;
    };
  }, [version]);
  return state;
}