import type { Approval } from "@spiral/domain";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { fetchApproval } from "../../../shared/api/model-api.ts";

const POLL_MS = 3000;

/** Acompanha uma aprovação até ser decidida (e executada): consulta a cada 3s e ao voltar para a janela. */
function useApprovalWatch(approvalId: string, onChange: (approval: Approval) => void) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });

  useEffect(() => {
    let active = true;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const approval = await fetchApproval(approvalId);
        if (active) callback.current(approval);
      } catch {
        // Servidor indisponível: tenta de novo no próximo ciclo.
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(() => void check(), POLL_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [approvalId]);
}

/** Estado "aguardando aprovação" de um pedido de execução. */
export function PendingApproval({ approval, onChange }: { approval: Approval; onChange: (approval: Approval) => void }) {
  useApprovalWatch(approval.id, onChange);
  const approved = approval.state === "approved";
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-approval/40 p-3 text-sm">
      <p className="font-medium text-approval">{approved ? "Aprovada, executando…" : "Aguardando sua aprovação"}</p>
      <p className="text-xs text-secondary">{approval.action}</p>
      {!approved && (
        <Link to="/" className="text-xs text-accent underline">Abrir a Home para aprovar ou rejeitar</Link>
      )}
    </div>
  );
}