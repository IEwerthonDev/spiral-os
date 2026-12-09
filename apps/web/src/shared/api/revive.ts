import type { ActivityItem, Agent, AgentWorkload, Approval, Task } from "@spiral/domain";

/** Como um tipo chega pela rede: toda Date vira string ISO. */
export type Wire<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends Date
    ? string
  : T extends readonly (infer U)[]
    ? Wire<U>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T;

const date = (value: string): Date => new Date(value);

export const reviveAgent = (a: Wire<Agent>): Agent => ({ ...a, lastActivityAt: date(a.lastActivityAt) });

export const reviveTask = (t: Wire<Task>): Task => ({
  ...t,
  handoffs: t.handoffs.map((h) => ({ ...h, at: date(h.at) })),
});

export const reviveApproval = (a: Wire<Approval>): Approval => ({ ...a, requestedAt: date(a.requestedAt) });

export const reviveActivity = (i: Wire<ActivityItem>): ActivityItem => ({ ...i, at: date(i.at) });

export function reviveWorkload(w: Wire<AgentWorkload>): AgentWorkload {
  const { startedAt, ...rest } = w;
  return startedAt === undefined ? rest : { ...rest, startedAt: date(startedAt) };
}
