import type { AgentRunResult } from "@spiral/domain";
import { Button } from "../../../shared/ui/Button.tsx";
import { useToast } from "../../../shared/ui/Toast.tsx";

function usageText(usage: NonNullable<AgentRunResult["usage"]>): string | null {
  const parts = [
    usage.inputTokens !== undefined ? `${usage.inputTokens} tokens de entrada` : null,
    usage.outputTokens !== undefined ? `${usage.outputTokens} tokens de saída` : null,
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Texto do modelo (espaços preservados), uso de tokens e botão de copiar. */
export function RunResult({ result }: { result: AgentRunResult }) {
  const toast = useToast();
  const usage = result.usage ? usageText(result.usage) : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.text);
      toast("Resposta copiada", "success");
    } catch {
      toast("Não foi possível copiar a resposta", "error");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-tertiary">{usage ?? "uso não informado"}</span>
        <Button variant="ghost" className="h-7 text-xs" onClick={() => void copy()}>Copiar</Button>
      </div>
      <pre className="max-h-96 overflow-auto rounded-md border border-border-subtle bg-elevated p-3 font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">
        {result.text || "(resposta vazia)"}
      </pre>
    </div>
  );
}