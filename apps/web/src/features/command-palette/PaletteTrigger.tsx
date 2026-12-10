import { shortcutLabel } from "./shortcut.ts";

/** Botão do topo: "⌘K Buscar..." no desktop, ícone de lupa no celular. */
export function PaletteTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="status-transition hidden items-center gap-2 rounded-md border border-border px-3 py-1 text-xs text-tertiary hover:border-secondary hover:text-secondary md:inline-flex"
      >
        <span className="font-mono">{shortcutLabel()}</span>
        Buscar...
      </button>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label="Buscar (paleta de comandos)"
        className="status-transition flex size-8 items-center justify-center rounded-md border border-border text-secondary hover:text-primary md:hidden"
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 4 4" strokeLinecap="round" />
        </svg>
      </button>
    </>
  );
}
