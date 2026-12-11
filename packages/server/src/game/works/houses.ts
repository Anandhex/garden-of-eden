import { unitFor } from "../dice.js";
import { peekDisasters } from "../disaster/model.js";
import { crowding, housesOf } from "../realm/houses.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { crowdHands } from "../realm/crowd.js";
import { builtOf, logBuilt, peekBuilt, type Builder, type Site } from "./built.js";
import { sitesAt, startSite, type SiteOpts } from "./sites.js";

/**
 * Houses built, burned and rebuilt by families (N96 B3), a place's week. A fire's burned homes stand as ruins until the families clear
 * and rebuild them; a crowded place whose coffers are not building (the economy's `housesDay`) has its families build a house of their
 * own; poor newcomers with nowhere to live put up shacks outside the gate, a ring of them in time; and where a place has emptied, empty
 * houses fall in. The house count (`Settlement.houses`) only ever grows, so nobody's home moves on the map: ruins, shacks and fallen
 * houses are drawn beside it.
 */
export const HOUSES = {
  /** Crowding at which families build for themselves, and newcomers put up shacks. */
  familyAt: 1.1,
  shackAt: 1.3,
  /** Shacks at most, as a share of the houses. */
  shackShare: 0.25,
  /** Crowding below which houses stand empty and fall in. */
  emptyBelow: 0.55,
} as const;

/** A family as a builder: one of the place's households, by a hand's surname, paying in its own days. */
function family(realm: Realm, s: Settlement, day: number, key: string): Builder {
  const r = crowdHands(realm, day, { site: s.id, n: 1, jobs: ["carpenter", "farmer", "labourer"], ref: `family:${key}` })?.[0];
  const surname = r?.name.split(" ").at(-1);
  return { ref: `s:${s.id}`, name: surname ? `the ${surname} family` : `a family of ${s.name}`, kind: "family" };
}

export function housesWeek(realm: Realm, s: Settlement, day: number, opts: SiteOpts): void {
  if (s.nomadic || s.way || s.species) return;
  const prev = peekBuilt(s)?.houses;
  const h = prev ?? { built: 0, ruins: 0, shacks: 0, fallen: 0 };
  // Fires since last week: their burned homes are ruins now.
  for (const d of peekDisasters(realm)?.list ?? []) {
    if (d.kind !== "fire" || d.site !== s.id || (d.houses ?? 0) <= 0 || d.day <= (h.seenFire ?? -1) || d.day > day) continue;
    h.seenFire = d.day;
    h.ruins += d.houses!;
  }
  const open = sitesAt(realm, s.id);
  const crowd = crowding(s);
  const houses = housesOf(s);
  // Ruins cleared and rebuilt by the families burned out.
  if (h.ruins > 0 && !open.some((x) => x.kind === "rebuild")) startSite(realm, s, day, { kind: "rebuild", by: { ...family(realm, s, day, `rebuild:${day}`), name: "the families burned out" }, why: "after the fire", cost: 0 }, opts);
  // A crowded place: a family builds its own house, when the coffers are not building any.
  else if (crowd >= HOUSES.familyAt && !open.some((x) => x.kind === "house") && unitFor(realm.seed, "family-house", s.id, day) < 0.5) {
    startSite(realm, s, day, { kind: "house", by: family(realm, s, day, `house:${day}`), why: "for its growing household", cost: 0 }, opts);
  }
  // Shacks outside the gate, while it is packed; gone as it empties.
  const was = h.shacks;
  if (crowd >= HOUSES.shackAt) h.shacks = Math.min(Math.ceil(houses * HOUSES.shackShare), h.shacks + 1);
  else if (crowd < 1 && h.shacks > 0) h.shacks--;
  if (was < 6 && h.shacks >= 6) {
    tally(realm, "shanties");
    realmNews(realm, day, s.id, "building", `A ring of shacks has grown up outside the gate of ${s.name}, where poor newcomers live who could find no room within.`, 2, [s.name], { why: "the place is packed and the poor have nowhere else" });
  }
  if (h.shacks > 0) s.care = Math.max(0, (s.care ?? 65) - 0.1 * Math.min(10, h.shacks) / 10);
  // Empty houses fall in, a few at a time; filled again as people come back.
  const target = crowd < HOUSES.emptyBelow ? Math.floor(houses * (HOUSES.emptyBelow - crowd)) : 0;
  if (h.fallen < target) {
    h.fallen++;
    if (h.fallen === 1) realmNews(realm, day, s.id, "building", `Empty houses in ${s.name} are falling in, their roofs gone.`, 1, [s.name], { why: "too few people are left to live in them" });
  } else if (h.fallen > target) h.fallen--;
  if (prev || h.ruins > 0 || h.shacks > 0 || h.fallen > 0 || h.seenFire !== undefined) builtOf(s).houses = h;
}

/** A house or the rebuilding done. */
export function finishHouse(realm: Realm, s: Settlement, x: Site, day: number): void {
  const h = (builtOf(s).houses ??= { built: 0, ruins: 0, shacks: 0, fallen: 0 });
  if (x.kind === "rebuild") {
    const n = h.ruins;
    h.ruins = 0;
    logBuilt(builtOf(s), day, `${n} burned house${n === 1 ? "" : "s"} rebuilt`);
    realmNews(realm, day, s.id, "building", `The burned houses of ${s.name} have been cleared and rebuilt by the families who lost them.`, 2, [s.name], { why: "after the fire" });
    return;
  }
  s.houses = housesOf(s) + 1;
  h.built++;
  if (h.shacks > 0) h.shacks--;
  tally(realm, "houses", 1);
  realmNews(realm, day, s.id, "building", `${x.by.name.charAt(0).toUpperCase()}${x.by.name.slice(1)} ${x.by.name.startsWith("the ") ? "have" : "has"} built a house of their own in ${s.name}.`, 1, [s.name], { why: x.why });
}
