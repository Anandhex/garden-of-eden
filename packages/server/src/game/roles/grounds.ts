import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { killBeast, lose } from "../realm/beasts.js";
import { tally } from "../realm/log.js";
import type { Pack, Realm } from "../realm/types.js";
import { packsNear as placePacks } from "../realm/packIndex.js";
import { postDay } from "./posts.js";
import { hallsHere, sworn } from "./rounds.js";

/**
 * Hunters' grounds (N73 step 6). A hunters' guild gives each of its hunters at a hall a ground: the range of one of the packs that roam
 * near the place (here, or a road away), the biggest and the bountied first, set once a week (a record, kind `grounds`, one a hall: hunter
 * → pack). A hunter on a ground thins it now and then, more when there is a bounty on it; a pack is never hunted out (one is always
 * left). A hunter with no pack near hunts the woods for the pot (no ground).
 */
export interface GroundsData {
  /** Hunter (row id) → the pack whose range they hunt. */
  by: Record<string, string>;
}

/** Chance a day a hunter on a ground brings down a beast, and with a bounty on it. */
export const GROUND_HUNT = { plain: 0.03, bounty: 0.08 } as const;

const recordId = (fac: string, site: string) => `grounds:${fac}:${site}`;

/** The packs within a road of a place that a hunter could work: the biggest and the bountied first. */
export function packsNear(realm: Realm, site: string): Pack[] {
  const near = new Set([site, ...(realm.settlements[site]?.roads ?? [])]);
  return [...near]
    .flatMap((id) => [...placePacks(realm, id)])
    .filter((p) => p.count > 1)
    .sort((a, b) => (b.bounty > 0 ? 1 : 0) - (a.bounty > 0 ? 1 : 0) || (p(b) - p(a)) || a.id.localeCompare(b.id));
  function p(x: Pack): number {
    return x.count / Math.max(1, x.cap) + (x.near === site ? 0.5 : 0);
  }
}

/** A hunter's ground in words ("the wolves near Ashby"), or null. */
export function groundOf(realm: Realm, store: Pick<WorldStore, "records">, row: Pick<PersonRow, "id" | "faction" | "site">): string | null {
  if (!row.faction) return null;
  const g = store.records.get<GroundsData>(recordId(row.faction, row.site));
  const pack = g ? realm.packs[g.data.by[row.id] ?? ""] : undefined;
  return pack ? `the ${pack.species} near ${realm.settlements[pack.near]?.name ?? pack.near}` : null;
}

/** The hunters' day at a place: grounds set (weekly), and the hunting. Returns beasts brought down. */
export function groundsDay(realm: Realm, store: WorldStore, site: string, day: number, rows: readonly PersonRow[]): number {
  let killed = 0;
  for (const fac of hallsHere(realm, site, "hunters")) {
    const hunters = sworn(fac, rows, ["hunter"]).sort((a, b) => (a.id < b.id ? -1 : 1));
    const id = recordId(fac.id, site);
    let rec = store.records.get<GroundsData>(id);
    if (hunters.length === 0) {
      if (rec) store.records.remove(id);
      continue;
    }
    const stale = !rec || hunters.some((h) => !(h.id in rec!.data.by)) || Object.values(rec.data.by).some((p) => !realm.packs[p] || realm.packs[p]!.count <= 1);
    if (stale || postDay(realm, site, `grounds:${fac.id}`, day)) {
      const packs = packsNear(realm, site);
      const by: Record<string, string> = {};
      if (packs.length > 0) hunters.forEach((h, i) => (by[h.id] = packs[i % packs.length]!.id));
      if (rec) store.records.patch<GroundsData>(id, { data: { by } });
      else store.records.put<GroundsData>({ id, kind: "grounds", site, a: fac.id, b: null, data: { by }, since: day, status: "open", ended: null });
      rec = store.records.get<GroundsData>(id);
    }
    for (const h of hunters) {
      const p = realm.packs[rec?.data.by[h.id] ?? ""];
      if (!p || p.count <= 1) continue;
      if (unitFor(realm.seed, "ground-hunt", h.id, day) >= (p.bounty > 0 ? GROUND_HUNT.bounty : GROUND_HUNT.plain)) continue;
      const how = `hunted by ${h.name} of ${fac.name}`;
      const prey = store.beasts.living(p.id).at(-1);
      if (prey) {
        killBeast(realm, store.beasts, prey.id, day, how, h.id);
      } else lose(p, 1, day, how, h.id);
      killed++;
    }
  }
  if (killed > 0) tally(realm, "ground_kills", killed);
  return killed;
}
