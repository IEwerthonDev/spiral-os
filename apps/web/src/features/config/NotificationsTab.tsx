import type { NotificationPreferences } from "@spiral/domain";
import { useEffect, useState } from "react";
import { fetchNotifications, saveNotifications } from "../../shared/api/settings-api.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { Switch } from "../../shared/ui/Switch.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";

const ITEMS: ReadonlyArray<{ key: keyof NotificationPreferences; title: string; description: string; critical?: boolean }> = [
  { key: "approvalPending", title: "Aprovações pendentes", description: "Quando um agente precisa da sua decisão", critical: true },
  { key: "agentError", title: "Erros de agente", description: "Quando um agente para com erro", critical: true },
  { key: "handoff", title: "Handoffs completados", description: "Quando uma tarefa muda de agente" },
];

/** Aba "Notificações": quando o Spiral OS deve avisar. Cada toggle salva na hora. */
export function NotificationsTab() {
  const toast = useToast();
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<keyof NotificationPreferences | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    fetchNotifications().then(
      (loaded) => alive && setPrefs(loaded),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : "Falha ao carregar as preferências"),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  async function toggle(key: keyof NotificationPreferences, value: boolean) {
    if (!prefs) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: value });
    setSaving(key);
    try {
      setPrefs(await saveNotifications({ [key]: value }));
      toast("Preferência salva", "success");
    } catch (e) {
      setPrefs(previous);
      toast(e instanceof Error ? e.message : "Não foi possível salvar a preferência", "error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section aria-labelledby="notificacoes-title" className="flex flex-col gap-4">
      <div>
        <h2 id="notificacoes-title" className="text-lg font-semibold">Notificações</h2>
        <p className="text-sm text-secondary">Como e quando o Spiral OS avisa você sobre o que seus agentes estão fazendo.</p>
      </div>

      {error && (
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm text-secondary">{error}</p>
          <Button onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</Button>
        </div>
      )}
      {!prefs && !error && (
        <div className="flex flex-col gap-2" role="status">
          <span className="sr-only">Carregando preferências...</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-16 w-full" aria-hidden />
          ))}
        </div>
      )}

      {prefs && (
        <ul className="overflow-hidden rounded-lg border border-border-subtle bg-surface">
          {ITEMS.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-4 border-b border-border-subtle px-4 py-3 last:border-b-0">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium">
                  {item.title}
                  {item.critical && <span className="rounded-sm bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] text-accent">CRÍTICO</span>}
                </div>
                <p className="text-xs text-secondary">{item.description}</p>
              </div>
              <span className="flex items-center gap-2 text-xs text-tertiary">
                {prefs[item.key] ? "avisar" : "não avisar"}
                <Switch checked={prefs[item.key]} onChange={(v) => void toggle(item.key, v)} label={item.title} disabled={saving === item.key} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-tertiary">As preferências ficam salvas na sua máquina. Os avisos na tela chegam numa próxima versão.</p>
    </section>
  );
}
