import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { CommandPalette } from "../features/command-palette/CommandPalette.tsx";
import { PaletteTrigger } from "../features/command-palette/PaletteTrigger.tsx";
import { usePaletteShortcut } from "../features/command-palette/shortcut.ts";
import { WorkspaceGate } from "../shared/state/WorkspaceGate.tsx";

const TABS = [
  { to: "/", label: "Home", end: true },
  { to: "/agentes", label: "Agentes", end: false },
  { to: "/mapa", label: "Mapa", end: false },
  { to: "/fluxos", label: "Fluxos", end: false },
  { to: "/audit", label: "Audit", end: false },
  { to: "/config", label: "Config", end: false },
];

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono text-xs text-tertiary">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>;
}

export function Layout() {
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  usePaletteShortcut(useCallback(() => setPaletteOpen((o) => !o), []));
  return (
    <div className="flex min-h-screen flex-col pb-14 md:pb-0">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-8 border-b border-border-subtle bg-root/90 px-4 backdrop-blur md:px-6">
        <NavLink to="/" className="flex items-center gap-2 font-semibold">
          <span className="size-4 rounded-sm bg-accent" aria-hidden />
          Spiral OS
        </NavLink>
        <nav className="hidden h-full items-stretch md:flex" aria-label="Principal">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex items-center border-b-2 px-4 text-sm transition-colors ${isActive ? "border-accent text-primary" : "border-transparent text-tertiary hover:text-secondary"}`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <PaletteTrigger onOpen={() => setPaletteOpen(true)} />
          <Clock />
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          className="flex-1"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <WorkspaceGate>
            <Outlet />
          </WorkspaceGate>
        </motion.main>
      </AnimatePresence>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-14 border-t border-border-subtle bg-root md:hidden" aria-label="Principal">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) => `flex flex-1 items-center justify-center text-xs ${isActive ? "text-accent" : "text-tertiary"}`}
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
