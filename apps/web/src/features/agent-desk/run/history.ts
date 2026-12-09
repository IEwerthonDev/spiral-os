import type { AgentRunResult } from "@spiral/domain";
import { useCallback, useState } from "react";

export interface RunEntry {
  id: number;
  input: string;
  result: AgentRunResult;
  at: Date;
}

const MAX_ENTRIES = 10;
/** Histórico só em memória (some ao recarregar), por agente, mais recente primeiro. */
const store = new Map<string, RunEntry[]>();
let nextId = 1;

export function useRunHistory(agentId: string) {
  const [entries, setEntries] = useState<RunEntry[]>(() => store.get(agentId) ?? []);
  const add = useCallback(
    (input: string, result: AgentRunResult) => {
      const next = [{ id: nextId++, input, result, at: new Date() }, ...(store.get(agentId) ?? [])].slice(0, MAX_ENTRIES);
      store.set(agentId, next);
      setEntries(next);
    },
    [agentId],
  );
  return { entries, add };
}