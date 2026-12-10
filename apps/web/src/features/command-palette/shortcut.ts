import { useEffect } from "react";

const isApple = (): boolean => typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Atalho para mostrar na interface: ⌘K no Mac, Ctrl K nos outros. */
export const shortcutLabel = (): string => (isApple() ? "⌘K" : "Ctrl K");

/** Ctrl+K / Cmd+K alterna a paleta (funciona até com o foco num campo de texto). */
export function usePaletteShortcut(toggle: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle]);
}
