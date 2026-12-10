import type { Pack, Realm } from "./types.js";

/**
 * The packs that live by each place (N79): with the wild's bands a realm keeps over a thousand packs, and the places' own checks ("are
 * there beasts about?") ran over all of them for every place, every day. This keeps them by place for the day; code that adds or
 * removes a pack, or moves one to another place, calls `forgetPacks`. Bands of the deep wild (`near` empty) live by no place and are
 * not here.
 */
const cache = new WeakMap<Realm, { day: number; packs: Realm["packs"]; map: Map<string, Pack[]> }>();

export function packsNear(realm: Realm, site: string): readonly Pack[] {
  let c = cache.get(realm);
  if (!c || c.day !== realm.day || c.packs !== realm.packs) {
    const map = new Map<string, Pack[]>();
    for (const p of Object.values(realm.packs)) if (p.near) (map.get(p.near) ?? map.set(p.near, []).get(p.near)!).push(p);
    c = { day: realm.day, packs: realm.packs, map };
    cache.set(realm, c);
  }
  return c.map.get(site) ?? [];
}

/** A pack was added, removed or moved: the next ask builds the list again. */
export function forgetPacks(realm: Realm): void {
  cache.delete(realm);
}
