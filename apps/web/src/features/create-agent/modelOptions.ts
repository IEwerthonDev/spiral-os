import type { ProviderModels } from "@spiral/domain";
import { useEffect, useState } from "react";
import { fetchModels } from "../../shared/api/model-api.ts";
import { useModelsVersion } from "../../shared/state/models-version.ts";

export const DEFAULT_MODEL = "ollama/llama3.2";

/** Lista estática usada quando o servidor não responde ou nenhum provedor tem modelos. */
const FALLBACK_MODELS = [DEFAULT_MODEL, "claude-sonnet", "claude-opus", "gpt-4.1"] as const;

/** `<provedor>/<modelo>` de cada modelo listado; o Ollama vem primeiro e a tag implícita `:latest` é omitida. */
export function modelOptions(providers: readonly ProviderModels[]): string[] {
  const sorted = [...providers].sort((a, b) => Number(b.provider === "ollama") - Number(a.provider === "ollama"));
  const options = sorted.flatMap((p) => p.models.map((m) => `${p.provider}/${m.replace(/:latest$/, "")}`));
  const unique = [...new Set(options)];
  return unique.length > 0 ? unique : [...FALLBACK_MODELS];
}

/** Modelo padrão de um time novo: `ollama/llama3.2` se estiver disponível; senão o primeiro da lista. */
export function pickDefaultModel(options: readonly string[]): string {
  return options.includes(DEFAULT_MODEL) ? DEFAULT_MODEL : (options[0] ?? DEFAULT_MODEL);
}

export function useModelOptions(): string[] {
  const [options, setOptions] = useState<string[]>([...FALLBACK_MODELS]);
  const version = useModelsVersion();
  useEffect(() => {
    let alive = true;
    fetchModels().then(
      (providers) => alive && setOptions(modelOptions(providers)),
      () => undefined, // mantém a lista estática
    );
    return () => {
      alive = false;
    };
  }, [version]);
  return options;
}