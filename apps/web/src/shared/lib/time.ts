export function minutesSince(date: Date, now = new Date()): number {
  return Math.max(0, Math.round((now.getTime() - date.getTime()) / 60_000));
}

/** "agora", "há 5 min", "há 3 h", "há 2 d". */
export function relativeTime(date: Date, now = new Date()): string {
  const m = minutesSince(date, now);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  if (m < 1440) return `há ${Math.floor(m / 60)} h`;
  return `há ${Math.floor(m / 1440)} d`;
}

export function formatClock(date: Date): string {
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
