import type { ReactNode } from "react";
import { Button } from "../ui/Button.tsx";
import { useWorkspace } from "./workspace.tsx";

function LoadingSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4 md:p-6" role="status" aria-live="polite">
      <span className="sr-only">Carregando o workspace...</span>
      <div className="skeleton h-6 w-48" aria-hidden />
      <div className="skeleton h-20 w-full" aria-hidden />
      <div className="grid gap-3 sm:grid-cols-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-28" />
        ))}
      </div>
    </div>
  );
}

function ServerDown({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-3 p-6" role="alert">
      <h1 className="text-lg font-semibold text-primary">Servidor local indisponível</h1>
      <p className="text-sm text-secondary">{message}</p>
      <p className="text-xs text-tertiary">
        Rode <code className="font-mono">pnpm dev</code> na raiz do projeto e tente de novo.
      </p>
      <Button onClick={onRetry}>Tentar de novo</Button>
    </div>
  );
}

/** Mostra skeleton enquanto carrega e um estado de erro se a API não responder; só então renderiza a tela. */
export function WorkspaceGate({ children }: { children: ReactNode }) {
  const { status, error, reload } = useWorkspace();
  if (status === "loading") return <LoadingSkeleton />;
  if (status === "error") return <ServerDown message={error ?? "Erro desconhecido"} onRetry={reload} />;
  return children;
}
