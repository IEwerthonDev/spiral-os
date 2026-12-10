import { useMemo } from "react";
import { groupItems, rankItems, normalize, type Section } from "./search.ts";
import { COMMAND_GROUPS, GROUP_LABEL, type Command, type CommandGroup } from "./types.ts";

const MAX_PER_GROUP = 8;
/** Sem busca, não despeja a lista inteira de tarefas. */
const MAX_TASKS_IDLE = 5;

export interface PaletteResults {
  sections: Section<Command, CommandGroup>[];
  /** Todos os itens na ordem em que aparecem (índice = posição na navegação por setas). */
  flat: Command[];
}

/** Resultado da paleta: com busca vazia, recentes no topo; senão, itens ranqueados por grupo. */
export function usePaletteSearch(commands: readonly Command[], query: string, recents: readonly string[]): PaletteResults {
  return useMemo(() => {
    const searching = normalize(query).length > 0;
    let pool = rankItems(commands, query);
    let recentItems: Command[] = [];
    if (!searching) {
      const byId = new Map(commands.map((c) => [c.id, c]));
      recentItems = recents.flatMap((id) => {
        const c = byId.get(id);
        return c ? [{ ...c, group: "recent" as const }] : [];
      });
      const taken = new Set(recentItems.map((c) => c.id));
      pool = pool.filter((c) => !taken.has(c.id));
      let tasks = 0;
      pool = pool.filter((c) => c.group !== "tasks" || ++tasks <= MAX_TASKS_IDLE);
    }
    const sections = groupItems([...recentItems, ...pool], COMMAND_GROUPS, GROUP_LABEL, MAX_PER_GROUP);
    return { sections, flat: sections.flatMap((s) => s.items) };
  }, [commands, query, recents]);
}
