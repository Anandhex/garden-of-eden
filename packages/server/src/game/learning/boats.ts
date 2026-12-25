import { landOfKind } from "@garden-of-eden/shared";
import { roadDataOf } from "../road/generateRoads.js";
import { boatsLaidUp, pierDown } from "../supply/things.js";
import { bridgedCrossings } from "../works/built.js";
import { peekJustice } from "../justice/state.js";
import { outlawsNear } from "../justice/outlaws.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { weatherAtSite } from "../weather.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { clamp, count, LEARN, leUnit, note } from "./state.js";

/** The places on a river (a ford or ferry on one of their roads) and those with a ferry, worked out once a day. */
let waterMemo: { realm: Realm; day: number; river: Set<string>; ferry: Set<string> } | null = null;
export function riverPlaces(realm: Realm, day: number): { river: Set<string>; ferry: Set<string> } {
  if (waterMemo && waterMemo.realm === realm && waterMemo.day === day) return waterMemo;
  const data = roadDataOf(realm);
  const bridged = bridgedCrossings(realm);
  const roads = new Map(data.roads.map((r) => [r.id, r]));
  const river = new Set<string>();
  const ferry = new Set<string>();
  for (const cr of data.crossings) {
    const r = roads.get(cr.road);
    if (!r) continue;
    for (const end of [r.a, r.b]) {
      river.add(end);
      if (cr.kind === "ferry" && !bridged.has(cr.id)) ferry.add(end);
    }
  }
  waterMemo = { realm, day, river, ferry };
  return waterMemo;
}

/** Does a place have water for boats (R5): the coast, a marsh, or a river on its roads? */
export const onWater = (realm: Realm, site: string, day: number): boolean => {
  const s = realm.settlements[site];
  return !!s && (!!landOfKind(s.terrain).watery || riverPlaces(realm, day).river.has(site));
};

/**
 * R5 rivers and boats (N103). Places on the coast, a marsh or a river run boats: fishing boats that go out at dawn and bring in fish (the
 * stores), trading boats at the quay of a town (its living), and a ferry where a road crosses the river with no bridge (N96). A storm in
 * the week may sink a boat (its crew swim ashore: no one drowns, the N22 bound; the boat is gone a season), and river pirates rob a
 * trading boat now and then, more where outlaws camp near (N100). Shown: boats on the river and at the quay, fishing boats going out at
 * dawn, and the ferry.
 */
export function boatsWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  if (!onWater(realm, s.id, day)) {
    delete pl.boats;
    return;
  }
  const fishers = c.adults.filter((r) => r.job === "fisher" || r.job === "boatman").length;
  const big = s.kind === "town" || s.kind === "city" || s.kind === "capital";
  const lost = pl.sunk !== undefined && day - pl.sunk < 42 ? 1 : 0;
  const fishing = Math.max(0, Math.min(6, Math.ceil(fishers / 2) + (s.terrain === "coast" || s.terrain === "lakeland" ? 1 : 0) + (fishers === 0 && c.adults.length >= 20 ? 1 : 0)) - lost);
  const trade = Math.max(0, (big ? 1 + ((s.buildings.market ?? 0) > 0 ? 1 : 0) : 0) - (pl.robbed !== undefined && day - pl.robbed < 14 ? 1 : 0));
  const ferry = riverPlaces(realm, day).ferry.has(s.id);
  // N105: boats holed and drawn up on the shore don't go out; trading boats can't land while the pier is down.
  let f = fishing;
  let t = trade;
  const laid = Math.min(f + t, boatsLaidUp(realm, s.id));
  const fromFishing = Math.min(f, laid);
  f -= fromFishing;
  t -= Math.min(t, laid - fromFishing);
  const idle = pierDown(realm, s.id) ? t : 0;
  t -= idle;
  pl.boats = { fishing: f, trade: t, ferry, quay: big || s.terrain === "coast" || s.terrain === "lakeland", ...(laid > 0 ? { laid } : {}), ...(idle > 0 ? { idle } : {}) };
  // ---- What they bring in ----
  if (f > 0) s.food = clamp(s.food + Math.min(1.2, f * LEARN.fishFood()), 0, 100);
  if (t > 0) s.prosperity = clamp(s.prosperity + t * LEARN.boatTrade(), 0, 100);
  // ---- A storm this week: a boat lost ----
  const stormy = Array.from({ length: 7 }, (_, k) => weatherAtSite(realm, s.id, day - 7 + k)).some((w) => w === "storm");
  if (stormy && f + t > 0 && leUnit(realm, "sink", s.id, day) < LEARN.sink()) {
    pl.sunk = day;
    const crew = c.adults.filter((r) => r.job === "fisher" || r.job === "boatman" || r.job === "merchant").sort(byIdOrder)[0];
    if (crew) c.evt("boat-sunk", crew.id, `sunk:${s.id}:${day}`, `${crew.name}'s boat went down in the storm off ${s.name}; they swam ashore with nothing`, 3, { why: "a storm" });
    realmNews(realm, day, s.id, "disaster", `A boat was lost in the storm at ${s.name}; its crew swam ashore.`, 1, [s.name]);
    count(realm, "boats-sunk");
    note(realm, day, s.id, "a boat lost in the storm");
  }
  // ---- River pirates ----
  const jus = peekJustice(realm);
  const outlaws = jus ? outlawsNear(jus, s.id).length : 0;
  if (t > 0 && leUnit(realm, "pirates", s.id, day) < LEARN.pirates() * (outlaws > 0 ? 3 : 1)) {
    pl.robbed = day;
    s.prosperity = clamp(s.prosperity - 1, 0, 100);
    const owner = c.adults.filter((r) => r.job === "merchant").sort(byIdOrder)[0] ?? c.adults.slice().sort(byIdOrder)[0];
    if (owner) c.evt("boat-robbed", owner.id, `pirates:${s.id}:${day}`, `River pirates boarded ${owner.name}'s boat below ${s.name} and took the cargo`, 3, { why: "river pirates" });
    count(realm, "boats-robbed");
    note(realm, day, s.id, "river pirates robbed a boat");
  }
}
