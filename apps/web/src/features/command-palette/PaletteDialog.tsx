import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { PaletteRow } from "./PaletteRow.tsx";
import { useRecents } from "./recents.ts";
import { shortcutLabel } from "./shortcut.ts";
import type { Command } from "./types.ts";
import { usePaletteSearch } from "./usePaletteSearch.ts";

interface Props {
  commands: readonly Command[];
  onClose: () => void;
}

/** Foco no campo ao abrir; ao fechar, devolve o foco a quem abriu, a menos que a ação já tenha levado o foco para outro lugar. */
function useRestoreFocus(inputRef: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const previous = document.activeElement;
    inputRef.current?.focus();
    return () => {
      const now = document.activeElement;
      if ((!now || now === document.body) && previous instanceof HTMLElement) previous.focus();
    };
  }, [inputRef]);
}

export function PaletteDialog({ commands, onClose }: Props) {
  const uid = useId();
  const listId = `${uid}-list`;
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { recents, remember } = useRecents();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const { sections, flat } = usePaletteSearch(commands, query, recents);
  useRestoreFocus(inputRef);

  const current = Math.min(active, flat.length - 1);
  const optionId = (i: number) => `${uid}-opt-${i}`;

  useEffect(() => {
    if (current >= 0) document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
  });

  function run(command: Command | undefined) {
    if (!command) return;
    if (command.remember !== false) remember(command.id);
    onClose();
    command.perform();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const n = flat.length;
    switch (e.key) {
      case "Escape":
        e.preventDefault();
        onClose();
        break;
      case "ArrowDown":
        e.preventDefault();
        if (n) setActive((current + 1) % n);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (n) setActive((current - 1 + n) % n);
        break;
      case "Home":
        if (n && e.target === inputRef.current && !query) setActive(0);
        break;
      case "End":
        if (n && e.target === inputRef.current && !query) setActive(n - 1);
        break;
      case "Enter":
        if (e.target === inputRef.current && !e.nativeEvent.isComposing) {
          e.preventDefault();
          run(flat[current]);
        }
        break;
      case "Tab": {
        // Foco preso: só o campo e (no celular) o botão de fechar.
        const items = [...(panelRef.current?.querySelectorAll<HTMLElement>("input, button") ?? [])].filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) break;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
        break;
      }
    }
  }

  const d = reduce ? 0 : 0.18;
  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-start justify-center bg-root/80 p-2 pt-[8vh] sm:p-4 sm:pt-[14vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: d }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        onKeyDown={onKeyDown}
        // Clicar em áreas sem controle não pode tirar o foco do campo.
        onMouseDown={(e) => {
          if (!(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
        }}
        className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-[10px] border border-border bg-elevated shadow-2xl"
        initial={{ opacity: 0, y: reduce ? 0 : -8, scale: reduce ? 1 : 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: reduce ? 0 : -8, scale: reduce ? 1 : 0.98 }}
        transition={{ duration: d, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center gap-3 border-b border-border-subtle px-4">
          <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-tertiary" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={current >= 0 ? optionId(current) : undefined}
            aria-label="Buscar comandos"
            placeholder="Buscar agentes, tarefas, aprovações e ações..."
            autoComplete="off"
            spellCheck={false}
            style={{ outlineOffset: -2 }}
            className="h-12 min-w-0 flex-1 rounded-[4px] bg-transparent text-sm text-primary placeholder:text-tertiary"
          />
          <kbd className="hidden rounded-[4px] border border-border px-1.5 py-0.5 font-mono text-[10px] text-tertiary sm:inline">Esc</kbd>
          <button type="button" onClick={onClose} className="text-xs text-secondary hover:text-primary sm:hidden">Fechar</button>
        </div>

        <div id={listId} role="listbox" aria-label="Resultados" className="min-h-0 flex-1 overflow-y-auto p-2">
          {sections.map((s) => (
            <div key={s.group} role="group" aria-labelledby={`${uid}-g-${s.group}`} className="mb-1">
              <div id={`${uid}-g-${s.group}`} className="px-3 pt-2 pb-1 font-mono text-[10px] tracking-wide text-tertiary uppercase">{s.label}</div>
              {s.items.map((c) => {
                const i = flat.indexOf(c);
                return <PaletteRow key={`${s.group}:${c.id}`} command={c} id={optionId(i)} active={i === current} onSelect={() => run(c)} onHover={() => setActive(i)} />;
              })}
            </div>
          ))}
          {flat.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-tertiary">Nada encontrado para "{query.trim()}". Tente outro termo.</p>
          )}
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {flat.length === 0 ? "Nenhum resultado" : `${flat.length} ${flat.length === 1 ? "resultado" : "resultados"}`}
        </p>

        <div className="hidden items-center gap-4 border-t border-border-subtle px-4 py-2 font-mono text-[10px] text-tertiary sm:flex">
          <span>↑↓ navegar</span>
          <span>Enter executar</span>
          <span>Esc fechar</span>
          <span className="ml-auto">{shortcutLabel()} abre de qualquer tela</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
