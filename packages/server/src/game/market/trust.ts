import { marketOf } from "./grades.js";
import type { Realm } from "../realm/types.js";

/**
 * Givers' trust lists (N42 rest): a giver (a place `s:<id>`, or a talker) remembers who did well and badly by their jobs. A party or the
 * player who finished a job raises it; one who failed or gave up lowers it. A giver who has found someone bad (-2 or less) will not give
 * them work, and one who has found them good (+2 or more) makes them the favourite for it.
 */
export const TRUST = { refuse: -2, prefer: 2, bonus: 0.15, cap: 4 } as const;

export const trustOf = (realm: Realm, giver: string | null | undefined, who: string): number => (giver ? (realm.market as ReturnType<typeof marketOf> | undefined)?.trust?.[giver]?.[who] ?? 0 : 0);

export function addTrust(realm: Realm, giver: string | null | undefined, who: string, by: number): void {
  if (!giver) return;
  const t = ((marketOf(realm).trust ??= {})[giver] ??= {});
  t[who] = Math.max(-TRUST.cap, Math.min(TRUST.cap, (t[who] ?? 0) + by));
}

export const refuses = (realm: Realm, giver: string | null | undefined, who: string): boolean => trustOf(realm, giver, who) <= TRUST.refuse;
export const trustBonus = (realm: Realm, giver: string | null | undefined, who: string): number => (trustOf(realm, giver, who) >= TRUST.prefer ? TRUST.bonus : 0);
