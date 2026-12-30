/** Привычка читать: минуты по дням, цель и серия. */
export type Days = Record<string, number>;           // «ГГГГ-ММ-ДД» → секунды чтения
export const GOALS = [10, 15, 20, 30, 45, 60];
const KEEP = 400;

export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const back = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);

export function addSeconds(days: Days, now: Date, seconds: number): Days {
  const key = dayKey(now);
  const next = { ...days, [key]: (days[key] ?? 0) + seconds };
  const keys = Object.keys(next).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP))) delete next[old];
  return next;
}
export const minutes = (days: Days, day: Date): number => Math.floor((days[dayKey(day)] ?? 0) / 60);

/** Дни подряд с выполненной целью. Сегодняшний ещё идёт: серию он не рвёт. */
export function streak(days: Days, now: Date, goal: number): number {
  const done = (d: Date) => minutes(days, d) >= goal;
  let n = 0;
  for (let i = done(now) ? 0 : 1; done(back(now, i)); i += 1) n += 1;
  return n;
}
/** Последние семь дней, сегодня — последним. */
export const week = (days: Days, now: Date): { day: Date; min: number }[] =>
  Array.from({ length: 7 }, (_, i) => back(now, 6 - i)).map((day) => ({ day, min: minutes(days, day) }));

export const isDays = (v: unknown): v is Days =>
  !!v && typeof v === "object" && Object.entries(v).every(([k, n]) => /^\d{4}-\d\d-\d\d$/.test(k) && typeof n === "number" && n >= 0);
