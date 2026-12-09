import type { AuditDetail, AuditEvent } from "@spiral/domain";
import { useId, useState } from "react";
import { formatClock } from "../../shared/lib/time.ts";
import { useWorkspace } from "../../shared/state/workspace.tsx";
import { AgentTag } from "../../shared/ui/agent.tsx";
import { KIND_LABEL } from "./labels.ts";

function Field({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-mono text-[10px] uppercase text-tertiary">{label}</dt>
      <dd className="whitespace-pre-wrap break-words font-mono text-xs text-secondary">{children}</dd>
    </div>
  );
}

function DetailFields({ detail }: { detail: AuditDetail }) {
  const tokens = [
    detail.inputTokens !== undefined ? `${detail.inputTokens} entrada` : undefined,
    detail.outputTokens !== undefined ? `${detail.outputTokens} saída` : undefined,
  ].filter((t): t is string => t !== undefined);
  return (
    <dl className="grid gap-3">
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {detail.model && <Field label="Modelo">{detail.model}</Field>}
        {detail.durationMs !== undefined && <Field label="Duração">{`${detail.durationMs} ms`}</Field>}
        {tokens.length > 0 && <Field label="Tokens">{tokens.join(" · ")}</Field>}
      </div>
      {detail.input && <Field label="Entrada">{detail.input}</Field>}
      {detail.output && <Field label="Saída">{detail.output}</Field>}
    </dl>
  );
}

/** Uma linha da timeline; se houver raciocínio ou detalhes, clicar (ou Enter) revela. */
export function AuditItem({ event }: { event: AuditEvent }) {
  const { agentById } = useWorkspace();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const agent = agentById(event.agentId);
  const expandable = Boolean(event.reasoning ?? event.detail);
  const isError = event.kind === "error";

  const header = (
    <>
      <span className="font-mono text-[11px] text-tertiary sm:w-12">{formatClock(event.at)}</span>
      <span className="sm:w-36">
        {agent ? <AgentTag name={agent.name} role={agent.role} /> : <span className="text-sm text-tertiary">{event.agentId}</span>}
      </span>
      <span className="font-mono text-[11px] sm:w-32" style={{ color: isError ? "var(--color-error)" : "var(--color-tertiary)" }}>
        {KIND_LABEL[event.kind]}
      </span>
      <span className="min-w-0 flex-1 text-sm text-primary">{event.summary}</span>
      {expandable && (
        <span className="font-mono text-[11px] text-tertiary" aria-hidden>
          {open ? "ocultar" : "ver raciocínio"}
        </span>
      )}
    </>
  );
  const rowClass = "flex w-full flex-col gap-1 px-4 py-3 text-left sm:flex-row sm:items-center sm:gap-3";

  return (
    <li className="border-b border-border-subtle last:border-b-0">
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className={`${rowClass} cursor-pointer transition-colors hover:bg-hover focus-visible:bg-hover`}
        >
          {header}
        </button>
      ) : (
        <div className={rowClass}>{header}</div>
      )}
      {expandable && open && (
        <div id={panelId} className="flex flex-col gap-3 bg-elevated px-4 py-3 sm:pl-[calc(3rem+9rem+1rem+1.5rem)]">
          {event.reasoning && (
            <div className="flex flex-col gap-0.5">
              <h4 className="font-mono text-[10px] uppercase text-tertiary">Raciocínio</h4>
              <p className="text-sm text-secondary">{event.reasoning}</p>
            </div>
          )}
          {event.detail && <DetailFields detail={event.detail} />}
        </div>
      )}
    </li>
  );
}
