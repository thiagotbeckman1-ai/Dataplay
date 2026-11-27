// Ritmo semanal do plano de treino. Uma "sessão" conta no máximo uma vez por dia, para toques repetidos não inflarem a aderência.
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // segunda-feira
  return x;
}
/** Sessões (dias distintos) dentro da semana que contém `ref`. */
export function sessionsInWeek(done: string[], ref: Date): number {
  const s = weekStart(ref).getTime(), e = s + 7 * 86400_000;
  return new Set(done.map((x) => new Date(x)).filter((d) => d.getTime() >= s && d.getTime() < e).map(dayKey)).size;
}
/** Semanas seguidas em que a meta foi cumprida. A semana atual só conta se já foi cumprida (não quebra a sequência enquanto está em andamento). */
export function streakWeeks(done: string[], target: number, now: Date): number {
  let n = 0;
  const cur = weekStart(now);
  if (sessionsInWeek(done, cur) >= target) n++;
  for (let i = 1; i <= 52; i++) {
    const w = new Date(cur); w.setDate(w.getDate() - 7 * i);
    if (sessionsInWeek(done, w) >= target) n++; else break;
  }
  return n;
}
