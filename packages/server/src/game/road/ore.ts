import { seedOf } from "@garden-of-eden/shared";

/** The porter who drives the day's ore in from a place's mine: another one each day (road/commute.ts, occasions/daily.ts). */
export function oreCarter<T extends { id: string; job: string }>(rows: readonly T[], day: number): T | undefined {
  const lot = (r: T) => seedOf(`${r.id}|cart|${day}`) >>> 0;
  return rows.filter((r) => r.job === "porter").sort((a, b) => lot(a) - lot(b) || (a.id < b.id ? -1 : 1))[0];
}
