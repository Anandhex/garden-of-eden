import type { Realm } from "./types.js";

/**
 * Ids for things the realm keeps (news, figures, factions, treaties, wars...). Outside a place's day they come from the realm's shared counter
 * (`realm.next`). Inside a place's day (`inSiteDay`) they are named by the place, the day and their order in that day, and never touch the
 * shared counter: a lazy place worked out weeks later makes the same ids it would have made on the day, and its late catch-up doesn't
 * renumber what the rest of the realm made meanwhile (issue #6, N25.9).
 */
let scope: { site: string; day: number; k: number } | null = null;

/**
 * A new id: `<prefix><n>` from the realm's counter, or `<prefix>_<site>_<day>_<k>` inside a place's day (`fac_harstead_21_0`). Letters,
 * digits and `_` only, so it passes the realm's id schemas (a faction's id has no `-`).
 */
export function newId(realm: Realm, prefix: string): string {
  if (scope) return `${prefix}${/[a-z0-9]$/i.test(prefix) ? "_" : ""}${scope.site}_${scope.day}_${scope.k++}`;
  return `${prefix}${realm.next++}`;
}

/** Run one place's day: ids made in it are the place's own (`newId`). Nests (a place brought up to date inside another's day). */
export function inSiteDay<T>(site: string, day: number, fn: () => T): T {
  const outer = scope;
  scope = { site, day, k: 0 };
  try {
    return fn();
  } finally {
    scope = outer;
  }
}
