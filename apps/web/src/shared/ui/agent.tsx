import type { AgentRole, AgentStatus } from "@spiral/domain";

/** Cor fixa por papel (regra de design: cada agente tem uma cor). */
export const ROLE_COLOR: Record<AgentRole, string> = {
  vendas: "var(--color-vendas)",
  atendimento: "var(--color-atendimento)",
  conteudo: "var(--color-conteudo)",
  operacoes: "var(--color-operacoes)",
};

export const ROLE_LABEL: Record<AgentRole, string> = {
  vendas: "Vendas",
  atendimento: "Atendimento",
  conteudo: "Conteúdo",
  operacoes: "Operações",
};

const STATUS: Record<AgentStatus, { label: string; color: string }> = {
  working: { label: "trabalhando", color: "var(--color-working)" },
  idle: { label: "ocioso", color: "var(--color-idle)" },
  approval: { label: "aguardando", color: "var(--color-approval)" },
  error: { label: "erro", color: "var(--color-error)" },
};

export const statusLabel = (status: AgentStatus): string => STATUS[status].label;

/** Status sempre com texto, nunca só cor. */
export function StatusBadge({ status }: { status: AgentStatus }) {
  const s = STATUS[status];
  return (
    <span className="status-transition inline-flex items-center gap-1.5 font-mono text-[11px]" style={{ color: s.color }}>
      <span className="h-3 w-0.5 rounded-full" style={{ background: s.color }} aria-hidden />
      {s.label}
    </span>
  );
}

export function AgentAvatar({ name, role, status, size = 36 }: { name: string; role: AgentRole; status: AgentStatus; size?: number }) {
  const color = ROLE_COLOR[role];
  const dim = status === "idle";
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span className="agent-glow absolute -inset-2 rounded-full blur-md" data-status={status} style={{ background: color }} aria-hidden />
      <span
        className="status-transition relative flex size-full items-center justify-center rounded-full font-semibold"
        style={{ background: dim ? "var(--color-hover)" : color, color: dim ? "var(--color-tertiary)" : "var(--color-on-accent)", fontSize: size * 0.4 }}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    </span>
  );
}

/** Nome do agente com a barrinha de cor: usado em qualquer lugar que mostre "dono". */
export function AgentTag({ name, role }: { name: string; role: AgentRole }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className="h-3.5 w-0.5 rounded-full" style={{ background: ROLE_COLOR[role] }} aria-hidden />
      {name}
    </span>
  );
}
