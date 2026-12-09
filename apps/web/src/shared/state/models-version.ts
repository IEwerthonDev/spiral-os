import { useSyncExternalStore } from "react";

let version = 0;
const listeners = new Set<() => void>();

/** Avisa quem lista modelos (painel Executar, Criar agente) que a config de provedores mudou: é hora de recarregar /api/models. */
export function notifyModelsChanged(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useModelsVersion = (): number => useSyncExternalStore(subscribe, () => version);