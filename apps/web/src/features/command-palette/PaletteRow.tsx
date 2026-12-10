import { AgentTag, StatusBadge } from "../../shared/ui/agent.tsx";
import { TASK_STATUS_VIEW } from "../tasks/labels.ts";
import type { Command } from "./types.ts";

interface Props {
  command: Command;
  id: string;
  active: boolean;
  onSelect: () => void;
  onHover: () => void;
}

function Content({ command }: { command: Command }) {
  if (command.agent) {
    return (
      <>
        <AgentTag name={command.agent.name} role={command.agent.role} />
        <span className="ml-auto shrink-0"><StatusBadge status={command.agent.status} /></span>
      </>
    );
  }
  if (command.task) {
    const s = TASK_STATUS_VIEW[command.task.status];
    return (
      <>
        <span className="min-w-0 flex-1 truncate">
          {command.title}
          {command.subtitle && <span className="ml-2 text-xs text-tertiary">{command.subtitle}</span>}
        </span>
        <span className="shrink-0 font-mono text-[11px]" style={{ color: s.color }}>{s.label}</span>
      </>
    );
  }
  return (
    <span className="min-w-0 flex-1 truncate">
      {command.title}
      {command.subtitle && <span className="ml-2 text-xs text-tertiary">{command.subtitle}</span>}
    </span>
  );
}

/** Uma opção da lista. O foco fica sempre no campo de busca (aria-activedescendant), então não é tabulável. */
export function PaletteRow({ command, id, active, onSelect, onHover }: Props) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      onClick={onSelect}
      onMouseMove={onHover}
      className={`flex cursor-pointer items-center gap-3 rounded-md border-l-2 px-3 py-2 text-sm ${
        active ? "border-accent bg-hover text-primary" : "border-transparent text-secondary"
      }`}
    >
      <Content command={command} />
    </div>
  );
}
