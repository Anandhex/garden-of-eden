import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor } from "../dice.js";
import { grown } from "../liveness/common.js";
import { recordLifeEvent } from "../people/events.js";
import { crowdHands } from "../realm/crowd.js";
import { travelDays } from "../realm/generate.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { hallOf } from "../roles/customary.js";
import { hire } from "../roles/hire.js";
import { seasonDays } from "../weather.js";
import { GOOD_DEFS, GOODS, GRAIN_EVEN, GRAIN_UNIT, type Good } from "./goods.js";
import { priceOf, stockOf, takeStock, targetOf, tradeLog, tradeOf, type MerchantBook } from "./model.js";
import { loadWords, recordShipment, roadDanger } from "./ship.js";
import { embargoOn } from "../commons/embargoes.js";

/**
 * Merchants who chase the gap (N94 E3) with guarded caravans (R3). Each week, on its own weekday, a place with a merchants' hall (PR 51's
 * trade bodies) sends its merchants out: each looks at every good and every place within two roads and a few days, and buys where it is
 * cheap and carries it where it is dear, weighing the distance and the danger of the road. The hall's coffer pays for the load (to the place
 * that sells it) and for the guards hired from the place's people; the load is sold where it comes in. Each merchant keeps a book: some get
 * rich, some are robbed and go broke.
 */
export const MERCHANT = {
  /** Trips a place's merchants make a week at most. */
  trips: 2,
  /** Days of road a merchant will go at most. */
  reach: 4,
  /** Least the trip must look to make, in copper. */
  least: 15,
  /** A load is at most this share of what the place it goes to needs of the good. */
  load: 0.6,
  /** The share of a hall's coffer one load may cost. */
  stake: 0.25,
  /** Carrying a unit a day costs this share of the good's base price. */
  carry: 0.04,
  /** A merchant whose book falls this low goes broke; one whose book reaches `rich` has grown rich. */
  broke: -150,
  rich: 400,
} as const;

/** Places within two roads of a place, by id. */
function within2(realm: Realm, s: Settlement): Settlement[] {
  const out = new Set<string>();
  for (const a of s.roads) {
    out.add(a);
    for (const b of realm.settlements[a]?.roads ?? []) out.add(b);
  }
  out.delete(s.id);
  return [...out].sort().map((id) => realm.settlements[id]!).filter((x) => !!x && !x.abandoned && !x.fallen);
}

/** What a place can spare of a good, in units. */
function spare(realm: Realm, s: Settlement, g: Good): number {
  if (g === "grain") return Math.max(0, (s.food - (GRAIN_EVEN() + 15)) * Math.max(5, s.population) * GRAIN_UNIT());
  return Math.max(0, stockOf(realm, s.id, g) - targetOf(s, g));
}

export interface TripPlan {
  good: Good;
  to: string;
  units: number;
  buy: number;
  gain: number;
  danger: number;
  days: number;
}

/** The best trip from a place for a purse, or null when no gap is worth the road. */
export function bestTrip(realm: Realm, s: Settlement, purse: number, day: number, skip: ReadonlySet<string> = new Set()): TripPlan | null {
  let best: TripPlan | null = null;
  const dests = within2(realm, s).filter((d) => travelDays(realm, s.id, d.id) <= MERCHANT.reach);
  for (const g of GOODS) {
    if (g === "flour") continue;
    const have = spare(realm, s, g);
    if (have < 1) continue;
    const here = priceOf(realm, s.id, g);
    for (const d of dests) {
      if (skip.has(`${g}:${d.id}`)) continue;
      const days = Math.max(1, travelDays(realm, s.id, d.id));
      const there = priceOf(realm, d.id, g);
      const danger = roadDanger(realm, [s.id, d.id]).level;
      // A crown's ban or toll on the good from this place's crown (N104 V5): banned goods stay home, a toll takes a fifth at the border.
      const embargo = embargoOn(realm, s.id, d.id, g);
      if (embargo === "ban") continue;
      const per = (there * (embargo === "tax" ? 0.75 : 0.95) - here - MERCHANT.carry * GOOD_DEFS[g].base * days) * (1 - 0.3 * danger);
      if (per <= 0) continue;
      const cap = g === "grain" ? Math.max(0, (GRAIN_EVEN() - d.food) * Math.max(5, d.population) * GRAIN_UNIT()) : targetOf(d, g) * MERCHANT.load;
      const units = Math.floor(Math.min(have, cap, (purse * MERCHANT.stake) / Math.max(0.01, here)));
      if (units < 1) continue;
      const gain = per * units;
      if (gain < MERCHANT.least || (best && gain <= best.gain)) continue;
      best = { good: g, to: d.id, units, buy: Math.round(units * here), gain, danger, days };
    }
  }
  return best;
}

/** A place's merchants' week. */
export function merchantsAt(realm: Realm, store: WorldStore, s: Settlement, rows: readonly PersonRow[], day: number): number {
  const hall = hallOf(realm, s.id, "merchants");
  if (!hall || hall.wealth < 40) return 0;
  const st = tradeOf(realm);
  const busy = new Set(st.ships.filter((x) => x.status === "road" && x.merchant).map((x) => x.merchant!));
  const merchants = rows.filter((r) => r.job === "merchant" && grown(r, day) && (r.faction === hall.id || !r.faction) && !busy.has(r.id) && !((st.merchants[r.id]?.broke ?? -1) >= day)).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (merchants.length === 0) return 0;
  const rng = streamFor(realm.seed, "trade", "merchants", s.id, day);
  const tried = new Set<string>();
  let sent = 0;
  for (let i = 0; i < MERCHANT.trips && merchants.length > 0; i++) {
    const plan = bestTrip(realm, s, hall.wealth, day, tried);
    if (!plan) break;
    tried.add(`${plan.good}:${plan.to}`);
    const m = merchants.splice(Math.floor(rng() * merchants.length), 1)[0]!;
    const paid = transfer(realm, `f:${hall.id}`, `s:${s.id}`, plan.buy, `goods bought: ${GOOD_DEFS[plan.good].word}`, undefined, day);
    if (paid <= 0) break;
    const units = takeStock(realm, s.id, plan.good, plan.units * (paid / Math.max(1, plan.buy)));
    // Guards for a dangerous road (R3), hired from the place's people and paid from the hall's coffer in the realm's next morning.
    const n = plan.danger > 0.5 ? 3 : plan.danger > 0.2 ? 2 : plan.danger > 0 ? 1 : 0;
    let guards: PersonRow[] = [];
    if (n > 0) {
      const pool = crowdHands(realm, day, { site: s.id, n: n + 2, jobs: ["guard", "sellsword", "soldier", "hunter"], exclude: new Set([m.id, ...busy]), ref: `trade-guard:${s.id}:${day}:${i}` }) ?? [];
      guards = hire(realm, store, { employer: m, inst: `f:${hall.id}`, role: "caravan guard", pool, n, days: 2 * plan.days + 1, day, why: `the caravan to ${realm.settlements[plan.to]!.name}`, rng, site: s.id });
    }
    const ship = recordShipment(realm, { kind: "trade", good: plan.good, units, from: s.id, to: plan.to, owner: `f:${hall.id}`, paid, merchant: { id: m.id, name: m.name }, guards: guards.map((g) => g.id) }, day);
    if (!ship) {
      // The roads are full: the goods go back into the market, and the coin back to the hall.
      transfer(realm, `s:${s.id}`, `f:${hall.id}`, paid, "goods not carried", undefined, day);
      if (plan.good !== "grain") tradeOf(realm).places[s.id]!.stock[plan.good] = (tradeOf(realm).places[s.id]!.stock[plan.good] ?? 0) + units;
      break;
    }
    busy.add(m.id);
    for (const g of guards) busy.add(g.id);
    const book = (st.merchants[m.id] ??= { name: m.name, site: s.id, hall: hall.id, trips: 0, profit: 0, robbed: 0 });
    tradeLog(realm, day, s.id, `${m.name} of ${hall.name} set out for ${realm.settlements[plan.to]!.name} with ${loadWords(ship)}${guards.length ? ` and ${guards.length} guard${guards.length === 1 ? "" : "s"}` : ""}: ${GOOD_DEFS[plan.good].word} is ${Math.round(priceOf(realm, plan.to, plan.good))} copper there against ${Math.round(priceOf(realm, s.id, plan.good))} here`);
    sent++;
    judge(realm, store, book, m.id, day);
  }
  // Every merchant's book is looked at once a week, at home.
  for (const r of rows) if (st.merchants[r.id]) judge(realm, store, st.merchants[r.id]!, r.id, day);
  return sent;
}

/** A merchant's book judged: broke below the line, rich above the other (each said once). */
function judge(realm: Realm, store: WorldStore, b: MerchantBook, id: string, day: number): void {
  if (b.profit <= MERCHANT.broke && !(b.broke !== undefined && b.broke >= day)) {
    b.broke = day + 2 * seasonDays();
    b.profit = 0;
    const s = realm.settlements[b.site];
    recordLifeEvent(realm, store, { kind: "went-broke", actor: id, site: b.site, day, key: `${id}:broke:${day}`, details: `${b.name} went broke${b.robbed > 0 ? ` after being robbed on the road ${b.robbed === 1 ? "once" : `${b.robbed} times`}` : " on bad bargains"}`, importance: 3 });
    realmNews(realm, day, b.site, "trade", `${b.name}, a merchant of ${s?.name ?? b.site}, has gone broke.`, 2, [b.name]);
  } else if (b.profit >= MERCHANT.rich && !b.rich) {
    b.rich = true;
    recordLifeEvent(realm, store, { kind: "trade-run", actor: id, site: b.site, day, key: `${id}:rich`, details: `${b.name} has grown rich on the roads, buying cheap and selling dear`, importance: 3 });
  }
}
