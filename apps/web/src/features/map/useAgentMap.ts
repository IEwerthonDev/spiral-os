import type { AgentMap } from "@spiral/domain";
import { useCallback, useEffect, useState } from "react";
import { fetchMap } from "../../shared/api/map-api.ts";

export type MapStatus = "loading" | "ready" | "error";

/** Atualiza o mapa sozinho a cada tanto, para handoffs feitos em outras telas aparecerem. */
const REFRESH_MS = 15_000;

/** Carrega o grafo do mapa; `reload` busca de novo sem piscar a tela (mantém o último resultado). */
export function useAgentMap() {
  const [map, setMap] = useState<AgentMap | null>(null);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchMap(controller.signal).then(
      (loaded) => {
        setMap(loaded);
        setError(null);
        setStatus("ready");
      },
      (e: unknown) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Falha ao carregar o mapa");
        // Com dados já na tela, a falha de uma atualização periódica não derruba o mapa.
        setStatus((s) => (s === "ready" ? s : "error"));
      },
    );
    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const retry = useCallback(() => {
    setStatus("loading");
    setTick((n) => n + 1);
  }, []);

  return { map, status, error, reload, retry };
}
