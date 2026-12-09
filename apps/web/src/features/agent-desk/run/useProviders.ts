import type { ProviderModels } from "@spiral/domain";
import { useEffect, useState } from "react";
import { fetchModels } from "../../../shared/api/model-api.ts";

export type ProvidersState =
  | { status: "loading" }
  | { status: "ready"; providers: ProviderModels[] }
  | { status: "failed"; message: string };

/** Carrega GET /api/models uma vez ao montar o painel. */
export function useProviders(): ProvidersState {
  const [state, setState] = useState<ProvidersState>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    fetchModels().then(
      (providers) => alive && setState({ status: "ready", providers }),
      (e: unknown) => alive && setState({ status: "failed", message: e instanceof Error ? e.message : "Falha ao listar modelos" }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}