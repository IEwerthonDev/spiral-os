import { formatClock } from "../../../shared/lib/time.ts";
import { RunResult } from "./RunResult.tsx";
import type { RunEntry } from "./history.ts";

/** Execuções anteriores deste agente nesta sessão (a mais recente fica no painel principal). */
export function RunHistory({ entries }: { entries: RunEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-mono text-[11px] text-tertiary">HISTÓRICO DA SESSÃO ({entries.length})</h3>
      <ul className="flex flex-col gap-2">
        {entries.map((e) => (
          <li key={e.id}>
            <details className="rounded-md border border-border-subtle bg-surface p-2">
              <summary className="flex cursor-pointer items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{e.input}</span>
                <span className="font-mono text-[11px] text-tertiary">{formatClock(e.at)}</span>
              </summary>
              <div className="mt-2"><RunResult result={e.result} /></div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}