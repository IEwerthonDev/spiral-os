import type { MapNode, MapPosition } from "@spiral/domain";
import { useCallback, useMemo, useState } from "react";
import { saveMapPositions } from "../../shared/api/map-api.ts";
import { useToast } from "../../shared/ui/Toast.tsx";
import { defaultPosition } from "./geometry.ts";

/**
 * Posição de cada nó: a que o usuário arrastou (salva no servidor) ou um layout em círculo.
 * `place` atualiza na hora e grava em seguida; se a gravação falhar, avisa mas mantém a posição na tela.
 */
export function useNodePositions(nodes: readonly MapNode[]) {
  const toast = useToast();
  const [local, setLocal] = useState<Record<string, MapPosition>>({});

  const positions = useMemo(() => {
    const out: Record<string, MapPosition> = {};
    nodes.forEach((n, i) => {
      out[n.agentId] = local[n.agentId] ?? n.position ?? defaultPosition(i, nodes.length);
    });
    return out;
  }, [nodes, local]);

  const place = useCallback(
    (agentId: string, position: MapPosition) => {
      const rounded = { x: Math.round(position.x), y: Math.round(position.y) };
      setLocal((current) => ({ ...current, [agentId]: rounded }));
      saveMapPositions({ [agentId]: rounded }).catch((e: unknown) => {
        toast(e instanceof Error ? e.message : "Não foi possível salvar a posição", "error");
      });
    },
    [toast],
  );

  return { positions, place };
}
