import { useCallback, useState } from "react";

const KEY = "spiral-os:command-palette:recents";
export const MAX_RECENTS = 5;

/** Coloca o id no topo, sem repetir, respeitando o máximo. */
export function pushRecent(list: readonly string[], id: string, max = MAX_RECENTS): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

function load(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

/** Ids dos itens usados por último, guardados no navegador. */
export function useRecents() {
  const [recents, setRecents] = useState<string[]>(load);
  const remember = useCallback((id: string) => {
    setRecents((current) => {
      const next = pushRecent(current, id);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Sem armazenamento disponível: os recentes valem só nesta sessão.
      }
      return next;
    });
  }, []);
  return { recents, remember };
}
