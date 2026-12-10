import { DomainError, type AgentRepository, type ProcessResult, type UseCases } from "@spiral/domain";

export const DEFAULT_WORKER_INTERVAL_MS = 5_000;
export const DEFAULT_TASK_TIMEOUT_MS = 300_000;

export interface WorkerOptions {
  readonly agents: AgentRepository;
  readonly useCases: Pick<UseCases, "processNextTask">;
  /** Intervalo entre rodadas do loop. */
  readonly intervalMs?: number;
  /** Tempo máximo de uma tarefa: depois disso o modelo é cancelado e a tarefa vira erro. */
  readonly taskTimeoutMs?: number;
  /** Se o loop automático deve existir; com false só o "processar agora" funciona. */
  readonly enabled?: boolean;
  readonly log?: (message: string) => void;
}

export interface WorkerStatus {
  /** O loop automático foi habilitado (SPIRAL_WORKER diferente de 0). */
  readonly enabled: boolean;
  /** O loop está rodando agora. */
  readonly running: boolean;
  readonly intervalMs: number;
  readonly taskTimeoutMs: number;
  /** Agentes processando uma tarefa neste momento. */
  readonly busyAgents: string[];
  readonly lastTickAt?: string;
  readonly processed: number;
  readonly failed: number;
  readonly lastError?: string;
}

/** Lê um inteiro positivo de uma variável de ambiente; qualquer outra coisa cai no padrão. */
export function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * Worker de tarefas: a cada rodada, cada agente com `autoRun` e sem nada em execução processa a próxima tarefa.
 * No máximo uma tarefa por agente por vez (o mesmo vale para "processar agora"), sem rodadas sobrepostas
 * para o mesmo agente. Erros e timeouts ficam registrados na tarefa e nunca derrubam o processo.
 */
export function createWorker(options: WorkerOptions) {
  const intervalMs = options.intervalMs ?? DEFAULT_WORKER_INTERVAL_MS;
  const taskTimeoutMs = options.taskTimeoutMs ?? DEFAULT_TASK_TIMEOUT_MS;
  const log = options.log ?? ((message: string) => console.log(message));
  const busy = new Set<string>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let lastTickAt: Date | undefined;
  let processed = 0;
  let failed = 0;
  let lastError: string | undefined;

  /** Processa a próxima tarefa do agente agora, com timeout. Recusa se ele já está ocupado. */
  async function runNow(agentId: string): Promise<ProcessResult> {
    if (busy.has(agentId)) throw new DomainError("Este agente já está processando uma tarefa");
    busy.add(agentId);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), taskTimeoutMs);
    try {
      const result = await options.useCases.processNextTask(agentId, { signal: controller.signal });
      if (result.outcome !== "idle") processed++;
      if (result.outcome === "error") failed++;
      return result;
    } finally {
      clearTimeout(timeout);
      busy.delete(agentId);
    }
  }

  /** Uma rodada: dispara os agentes elegíveis e espera todos terminarem. Nunca rejeita. */
  async function tick(): Promise<void> {
    lastTickAt = new Date();
    try {
      const eligible = (await options.agents.list()).filter((a) => a.autoRun && !busy.has(a.id));
      await Promise.all(
        eligible.map(async (agent) => {
          try {
            await runNow(agent.id);
          } catch (err) {
            failed++;
            lastError = err instanceof Error ? err.message : String(err);
            log(`[worker] falha ao processar ${agent.id}: ${lastError}`);
          }
        }),
      );
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      log(`[worker] rodada falhou: ${lastError}`);
    }
  }

  return {
    runNow,
    tick,
    start(): void {
      if (timer || options.enabled === false) return;
      timer = setInterval(() => void tick(), intervalMs);
      timer.unref();
      log(`[worker] ligado: uma rodada a cada ${intervalMs} ms`);
    },
    stop(): void {
      if (timer) clearInterval(timer);
      timer = undefined;
    },
    status(): WorkerStatus {
      return {
        enabled: options.enabled !== false,
        running: timer !== undefined,
        intervalMs,
        taskTimeoutMs,
        busyAgents: [...busy],
        ...(lastTickAt ? { lastTickAt: lastTickAt.toISOString() } : {}),
        processed,
        failed,
        ...(lastError ? { lastError } : {}),
      };
    },
  };
}

export type Worker = ReturnType<typeof createWorker>;
