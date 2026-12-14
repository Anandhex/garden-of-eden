import type { WorldStore } from "../db.js";
import { streamFor } from "../dice.js";
import { crowdHands } from "../realm/crowd.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { hire } from "../roles/hire.js";
import { seasonOf } from "../weather.js";
import { livedIn } from "../liveness/common.js";
import { GRAIN_UNIT } from "./goods.js";
import { priceOf, takeStock, tradeLog, wageAt } from "./model.js";
import { recordShipment } from "./ship.js";

/**
 * Seasonal work (N94 E13) and pay in kind (E20). In late summer the big farms (villages with two levels of fields or more) call hands from
 * the nearest town: townsfolk by id, hired for the harvest, who walk out along the road and back. A village pays in grain (sacks carried home
 * after the harvest), a town in coin: a bad harvest hits the villages' pay, a short purse the towns'.
 */
export const SEASONAL = {
  /** Days the harvest hands work. */
  days: 6,
  /** Fields' level from which a village calls hands. */
  farms: 2,
} as const;

const SMALL: ReadonlySet<string> = new Set(["hamlet", "village"]);

/** Is today the harvest call (three days before summer ends)? */
export const harvestCall = (day: number): boolean => seasonOf(day) === "summer" && seasonOf(day + 3) !== "summer" && seasonOf(day + 2) === "summer";

/**
 * Pay a debt in kind or coin (E20): a village or hamlet pays in grain from its stores, carried to the payee after `after` days; a town pays
 * in coin from its coffers. Returns what was paid in copper's worth.
 */
export function payInKind(realm: Realm, from: Settlement, to: Settlement, copper: number, day: number, why: string, after = 0): number {
  if (copper <= 0) return 0;
  if (!SMALL.has(from.kind)) return transfer(realm, `s:${from.id}`, `s:${to.id}`, copper, why, undefined, day);
  const price = Math.max(0.5, priceOf(realm, from.id, "grain"));
  // Never more than a tenth of what the stores hold.
  const units = takeStock(realm, from.id, "grain", Math.min(copper / price, from.food * Math.max(5, from.population) * GRAIN_UNIT() * 0.1));
  if (units <= 0) return 0;
  const ship = recordShipment(realm, { kind: "pay", good: "grain", units, from: from.id, to: to.id, owner: `s:${from.id}` }, day);
  if (!ship) return 0;
  ship.depart = day + after;
  ship.arrive += after;
  tally(realm, "paid_in_kind");
  return Math.round(units * price);
}

/** The harvest call: each big farm village takes hands from its nearest town. */
export function seasonalDay(realm: Realm, store: WorldStore | undefined, day: number): number {
  if (!store || !harvestCall(day)) return 0;
  let n = 0;
  for (const v of livedIn(realm)) {
    if (!SMALL.has(v.kind) || (v.buildings.farms ?? 0) < SEASONAL.farms) continue;
    const town = v.roads.map((id) => realm.settlements[id]).filter((t): t is Settlement => !!t && !t.abandoned && !t.fallen && !SMALL.has(t.kind)).sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0];
    if (!town) continue;
    const boss = crowdHands(realm, day, { site: v.id, n: 1, jobs: ["farmer"], ref: `harvest-boss:${v.id}:${day}` })?.[0];
    const want = 2 + Math.min(3, v.buildings.farms ?? 0);
    const pool = crowdHands(realm, day, { site: town.id, n: want + 2, jobs: ["labourer", "porter", "farmhand", "commoner"], ref: `harvest-hands:${v.id}:${day}` });
    if (!boss || !pool || pool.length === 0) continue;
    const rng = streamFor(realm.seed, "trade", "harvest", v.id, day);
    const hands = hire(realm, store, { employer: boss, inst: null, role: "harvest hand", pool, n: want, days: SEASONAL.days + 2, day, why: `the harvest at ${v.name}`, rng, site: town.id });
    if (hands.length === 0) continue;
    recordShipment(realm, { kind: "hands", good: "grain", units: hands.length, from: town.id, to: v.id, owner: `s:${v.id}`, hands: hands.map((h) => h.id) }, day);
    // Their pay, a hand's wage for the days of the harvest: in grain from a village, carried home when the work is done.
    const owed = Math.round(wageAt(realm, v.id) * SEASONAL.days * hands.length);
    const paid = payInKind(realm, v, town, owed, day, `harvest hands from ${town.name}`, SEASONAL.days);
    n += hands.length;
    tally(realm, "harvest_hands", hands.length);
    tradeLog(realm, day, v.id, `${hands.length} harvest hands came from ${town.name}, paid ${paid} copper's worth${v.kind === "village" || v.kind === "hamlet" ? " in grain" : ""}`);
  }
  if (n > 0) realmNews(realm, day, null, "trade", `Harvest hands with sickles on their shoulders walk out from the towns to the big farms: ${n} of them this year.`, 1);
  return n;
}
