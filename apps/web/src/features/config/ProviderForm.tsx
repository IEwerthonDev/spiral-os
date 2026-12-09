import type { ProviderSettingsView, ProviderTestResult } from "@spiral/domain";
import { useId, useState, type FormEvent } from "react";
import { saveProvider, testProvider, type ProviderUpdate } from "../../shared/api/settings-api.ts";
import { Button } from "../../shared/ui/Button.tsx";
import { Switch } from "../../shared/ui/Switch.tsx";
import { useToast } from "../../shared/ui/Toast.tsx";
import { PROVIDER_INFO } from "./status.ts";

const SOURCE_TEXT = { saved: "salva aqui", env: "vem do .env", default: "padrão" } as const;
const INPUT = "h-9 w-full rounded-md border border-border bg-elevated px-3 text-sm focus:outline-2 focus:outline-accent";

/** Formulário de um provedor: chave, URL base, ligar/desligar, testar conexão e salvar. */
export function ProviderForm({ view, onSaved }: { view: ProviderSettingsView; onSaved: () => Promise<void> }) {
  const info = PROVIDER_INFO[view.providerId];
  const toast = useToast();
  const ids = { key: useId(), url: useId(), keyHelp: useId() };
  const [enabled, setEnabled] = useState(view.enabled);
  const [baseUrl, setBaseUrl] = useState(view.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const [result, setResult] = useState<ProviderTestResult | null>(null);

  const typedKey = apiKey.trim();
  const draft = { baseUrl: baseUrl.trim() || null, ...(typedKey && { apiKey: typedKey }) };

  async function test() {
    setBusy("test");
    setResult(null);
    try {
      const res = await testProvider(view.providerId, draft);
      setResult(res);
      if (res.ok && !view.enabled) setEnabled(true); // conexão validada: já deixa ligado para salvar
      toast(res.ok ? `${info.name}: conexão ok (${res.models.length} modelos)` : `${info.name}: a conexão falhou (detalhes no formulário)`, res.ok ? "success" : "error");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível testar a conexão", "error");
    } finally {
      setBusy(null);
    }
  }

  async function persist(update: ProviderUpdate, okMessage: string, kind: "save" | "remove") {
    setBusy(kind);
    try {
      await saveProvider(view.providerId, update);
      await onSaved();
      setApiKey("");
      setResult(null);
      toast(okMessage, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível salvar", "error");
    } finally {
      setBusy(null);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void persist({ enabled, ...draft }, `${info.name}: configuração salva`, "save");
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-4 border-t border-border-subtle pt-4" aria-label={`Configurar ${info.name}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-secondary">Usar este provedor</span>
        <span className="flex items-center gap-2 text-xs text-tertiary">
          {enabled ? "ligado" : "desligado"}
          <Switch checked={enabled} onChange={setEnabled} label={`Usar ${info.name}`} />
        </span>
      </div>

      {info.key !== "none" && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.key} className="text-xs text-secondary">
            Chave de API{info.key === "optional" ? " (opcional)" : ""}
          </label>
          <input
            id={ids.key}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              if (!view.enabled && e.target.value.trim()) setEnabled(true);
            }}
            placeholder={view.hasKey ? (view.keyMask ?? "chave salva") : "Cole a chave aqui"}
            aria-describedby={ids.keyHelp}
            className={`${INPUT} font-mono`}
          />
          <p id={ids.keyHelp} className="text-xs text-tertiary">
            {view.hasKey
              ? `Chave atual: ${view.keyMask} (${SOURCE_TEXT[view.source]}). Deixe em branco para manter.`
              : "Nenhuma chave. Ela fica só no banco local e nunca volta inteira para a tela."}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.url} className="text-xs text-secondary">
          URL base{info.urlRequired ? "" : " (opcional)"}
        </label>
        <input
          id={ids.url}
          type="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder={info.urlPlaceholder}
          required={info.urlRequired}
          className={`${INPUT} font-mono`}
        />
      </div>

      {result && (
        <p role="status" className={`rounded-md border p-3 text-sm ${result.ok ? "border-accent/40 text-working" : "border-error/40 text-error"}`}>
          {result.ok
            ? `Conexão ok: ${result.models.length} modelo(s) disponível(is).${result.models.length > 0 ? ` Ex.: ${result.models.slice(0, 3).join(", ")}` : ""}`
            : `Falhou: ${result.error}`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy !== null}>
          {busy === "save" ? "Salvando…" : "Salvar"}
        </Button>
        <Button variant="secondary" disabled={busy !== null} onClick={() => void test()}>
          {busy === "test" ? "Testando…" : "Testar conexão"}
        </Button>
        {view.hasKey && view.source === "saved" && (
          <Button
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void persist({ apiKey: null }, `${info.name}: chave removida`, "remove")}
          >
            Remover chave
          </Button>
        )}
      </div>
    </form>
  );
}
