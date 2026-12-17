import type { PersonRow } from "../../store/peopleStore.js";
import { peekLearning } from "../learning/state.js";
import { sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { band, MENDER, missing, UNIT, WEARS } from "./model.js";
import { count, NE, neUnit, note, peekNeeds, r1, type Material, type Thing, type ThingKind } from "./state.js";
import { craftHousehold, evt, pay, takeMaterial, type NeedsCtx } from "./week.js";

/**
 * N105 second cut: a place's things beyond its homes. These are the pier at its quay, its boats and its carts. Each is made of counted
 * stuff in parts, like a home. It wears with salt water, ice and mud, takes a storm's blows, and is mended by the town (the pier) or by
 * the household that works it (a boat by its fisher or boatman, a cart by its merchant or farmer). A part worn through gives way, and the
 * thing is out of use until someone can pay to put it back. A pier with a broken deck lands no trading boats. A boat with a stove-in hull
 * is drawn up on the shore, and a cart with a broken wheel stands by the road.
 */

/** The parts of each kind: names, stuff and counted amounts. */
export const THING_PARTS: Record<ThingKind, Array<{ name: string; mat: Material; n: number }>> = {
  pier: [
    { name: "piles", mat: "timber", n: 12 },
    { name: "deck", mat: "timber", n: 40 },
  ],
  boat: [
    { name: "hull", mat: "timber", n: 30 },
    { name: "rigging", mat: "cloth", n: 6 },
  ],
  cart: [
    { name: "wheels", mat: "timber", n: 24 },
    { name: "bed", mat: "timber", n: 10 },
    { name: "tyres", mat: "iron", n: 4 },
  ],
};

/** The part whose giving way puts the thing out of use, and the words for it. */
const KEY_PART: Record<ThingKind, number> = { pier: 1, boat: 0, cart: 0 };

/** Who works and keeps a kind (by job), the pier being the town's. */
const OWNERS: Record<ThingKind, string[]> = { pier: [], boat: ["fisher", "boatman", "merchant"], cart: ["merchant", "carter", "farmer"] };

function make(realm: Realm, site: string, kind: ThingKind, id: string): Thing {
  const parts = THING_PARTS[kind];
  const u = neUnit(realm, "thing", site, id);
  return { kind, mat: parts.map((p) => p.mat), n: parts.map((p) => p.n), c: parts.map((_, k) => Math.round(60 + ((u * 97 + k * 31) % 1) * 35)) };
}

/** How many of each kind a place has this week: a pier where it has a quay, the boats it runs, and carts for its merchants and farms. */
export function thingsWanted(realm: Realm, c: Pick<NeedsCtx, "s" | "adults">): Record<ThingKind, number> {
  const b = peekLearning(realm)?.places[c.s.id]?.boats;
  const merchants = c.adults.filter((r) => r.job === "merchant" || r.job === "carter").length;
  const farmers = c.adults.filter((r) => r.job === "farmer").length;
  return {
    pier: b?.quay ? 1 : 0,
    boat: b ? b.fishing + b.trade + (b.laid ?? 0) + (b.idle ?? 0) : 0,
    cart: c.adults.length < 10 ? 0 : Math.min(6, Math.max(1, merchants + Math.ceil(farmers / 6))),
  };
}

/** The household that keeps a thing: the n-th of its owners by id, or null (then the town pays). */
function keeper(c: NeedsCtx, kind: ThingKind, k: number): PersonRow | null {
  const jobs = OWNERS[kind];
  if (jobs.length === 0) return null;
  const xs = c.adults.filter((r) => jobs.includes(r.job ?? "") && r.home !== null).sort((a, b) => (a.id < b.id ? -1 : 1));
  return xs.length ? xs[k % xs.length]! : null;
}

/** Pay for work on a thing: from its keeper's household if it can, else from the town's treasury. */
function payFor(c: NeedsCtx, who: PersonRow | null, coin: number, times: number, job: string): boolean {
  const purse = who ? c.purse(`hh:${c.s.id}:${who.home}`) : undefined;
  const crafter = craftHousehold(c, job);
  if (purse && purse.coin >= coin * times) {
    pay(c, purse, crafter?.hh, coin);
    return true;
  }
  if (c.s.treasury >= coin * times) return sink(c.realm, `s:${c.s.id}`, coin, "mending the town's things", undefined, c.day) > 0;
  return false;
}

/** The week of a place's things: keep the count, wear, storms, mends, things giving way and put back. */
export function thingsWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const want = thingsWanted(realm, c);
  const things = (pl.things ??= {});
  // Keep the count: new ones are made, the last ones given up when fewer are wanted.
  for (const kind of ["pier", "boat", "cart"] as const) {
    const n = want[kind];
    const ids = kind === "pier" ? ["pier"] : Array.from({ length: kind === "boat" ? 8 : 6 }, (_, k) => `${kind}${k}`);
    ids.forEach((id, k) => {
      if (k < n) things[id] ??= make(realm, s.id, kind, id);
      else delete things[id];
    });
  }
  if (Object.keys(things).length === 0) {
    delete pl.things;
    return;
  }
  const season = seasonOf(day);
  const salt = s.terrain === "coast" ? 1.4 : 1.1;
  const stormy = [1, 2, 3, 4, 5, 6, 7].some((k) => weatherAtSite(realm, s.id, day - k) === "storm");
  for (const [id, t] of Object.entries(things).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const idx = Number(id.replace(/\D/g, "") || 0);
    const parts = THING_PARTS[t.kind];
    // Wear: salt water and ice on a pier and a hull; mud and the road on a cart, worst in a wet spring.
    const f = t.kind === "cart" ? (season === "spring" ? 1.5 : 1.1) : salt * (season === "winter" ? 1.3 : 1);
    t.c.forEach((v, k) => {
      if (t.broken !== undefined && t.brokenPart === k) return;
      t.c[k] = Math.max(0, r1(v - NE.wear() * NE.thingWear() * WEARS[t.mat[k]!] * f));
    });
    // A storm tears planks out of a pier's deck and stoves in a hull now and then.
    if (stormy && t.kind !== "cart" && neUnit(realm, "storm-hit", s.id, id, day) < 0.5) {
      const k = KEY_PART[t.kind];
      t.c[k] = Math.max(0, t.c[k]! - NE.stormHit());
      count(realm, "storm-damage");
    }
    const who = keeper(c, t.kind, idx);
    if (t.broken !== undefined) {
      const k = t.brokenPart ?? KEY_PART[t.kind];
      const cost = NE.rebuild() + NE.mendCost();
      if (canPay(c, who, cost, 2) && takeMaterial(c, t.mat[k]!, t.n[k]!) && payFor(c, who, cost, 2, MENDER[t.mat[k]!])) {
        t.c[k] = 80;
        delete t.broken;
        delete t.brokenPart;
        t.mended = { day, part: k };
        count(realm, `${t.kind}-put-back`);
        note(realm, day, s.id, `${thingName(t.kind)} put back in use`);
      }
      continue;
    }
    // Mend the worst part under the line.
    const worst = t.c.map((v, k) => [v, k] as const).filter(([v]) => v < NE.mendBelow()).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (worst !== undefined) {
      const pieces = missing(t, worst);
      const cost = Math.round(NE.mendCost() * (1 + pieces / 20));
      if (canPay(c, who, cost, 3) && takeMaterial(c, t.mat[worst]!, pieces) && payFor(c, who, cost, 3, MENDER[t.mat[worst]!])) {
        t.c[worst] = Math.min(95, t.c[worst]! + 45);
        t.mended = { day, part: worst };
        count(realm, `${t.kind}-mended`);
      }
    }
    // Worn through: the part gives way.
    const gone = t.c.findIndex((v) => band(v) === 3);
    if (gone >= 0) {
      t.broken = day;
      t.brokenPart = gone;
      count(realm, `${t.kind}-broke`);
      const what = `${thingName(t.kind)}'s ${parts[gone]!.name}`;
      note(realm, day, s.id, `${what} gave way`);
      if (t.kind === "pier") realmNews(realm, day, s.id, "building", `The pier at ${s.name} has given way; no trading boat can land until it is mended.`, 2, [s.name], { why: "its deck rotted through and was never mended" });
      else if (who) evt(c, "thing-broke", who.id, `broke:${s.id}:${id}:${day}`, `${who.name}'s ${t.kind === "boat" ? "boat was holed and drawn up on the shore" : "cart broke a wheel and stands idle"}`, 2, "worn through and never mended");
    }
  }
}

/** The keeper's household, or else the town, has the coin (checked before the stuff is taken, so nothing is taken for nothing). */
function canPay(c: NeedsCtx, who: PersonRow | null, coin: number, times: number): boolean {
  const purse = who ? c.purse(`hh:${c.s.id}:${who.home}`) : undefined;
  return (purse !== undefined && purse.coin >= coin * times) || c.s.treasury >= coin * times;
}

const thingName = (k: ThingKind): string => (k === "pier" ? "the pier" : k === "boat" ? "a boat" : "a cart");

/** A thing's state in words: "the deck is failing, 14 planks gone" or "broken: the wheels gave way". */
export function thingWords(t: Thing): string {
  const parts = THING_PARTS[t.kind];
  if (t.broken !== undefined) return `out of use: the ${parts[t.brokenPart ?? 0]!.name} gave way`;
  const bits = t.c
    .map((v, k) => {
      const b = band(v);
      if (b === 0) return null;
      const gone = missing(t, k);
      const unit = t.mat[k] === "timber" ? (t.kind === "pier" ? ["plank", "planks"] : t.kind === "cart" && k === 0 ? ["spoke", "spokes"] : ["board", "boards"]) : UNIT[t.mat[k]!];
      return `the ${parts[k]!.name} ${b === 1 ? "worn" : "failing"}${gone > 0 ? `, ${gone} ${unit[gone === 1 ? 0 : 1]} gone` : ""}`;
    })
    .filter((x) => x !== null);
  return bits.length ? bits.join("; ") : "sound";
}

/** Boats of a place out of use (holed, drawn up on the shore), for the boats' week (N103 R5). */
export function boatsLaidUp(realm: Realm, site: string): number {
  const th = peekNeeds(realm)?.places[site]?.things;
  return th ? Object.values(th).filter((t) => t.kind === "boat" && t.broken !== undefined).length : 0;
}

/** The pier is down (its deck gave way): no trading boat lands. */
export function pierDown(realm: Realm, site: string): boolean {
  return peekNeeds(realm)?.places[site]?.things?.pier?.broken !== undefined;
}
