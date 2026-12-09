import { CountUp } from "./CountUp.tsx";

export interface Stat {
  label: string;
  value: number;
  tone?: "approval" | "accent";
}

export function StatusStrip({ stats }: { stats: Stat[] }) {
  return (
    <section aria-label="Resumo" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-surface px-4 py-3">
          <div className={`font-mono text-2xl font-semibold ${s.tone === "approval" ? "text-approval" : s.tone === "accent" ? "text-accent" : "text-primary"}`}>
            <CountUp value={s.value} />
          </div>
          <div className="text-xs text-secondary">{s.label}</div>
        </div>
      ))}
    </section>
  );
}