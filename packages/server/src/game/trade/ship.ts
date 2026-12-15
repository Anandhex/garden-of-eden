import type { WorldStore } from "../db.js";
import { neighbourPrice, standingOf } from "../commons/state.js";
import { streamFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import { travelDays } from "../realm/generate.js";
import { putUp, transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { packsNear } from "../realm/packIndex.js";
import { route } from "../realm/travel.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { kindOf } from "../wild/roster.js";
import { GOOD_DEFS, type Good } from "./goods.js";
import { addStock, priceOf, tradeLog, tradeOf, type Shipment, type ShipKind } from "./model.js";

/**
 * Goods that travel (N94 E2) and caravans with guards (R3). A load is a record on the road (`trade.ships`): what, how much, from where to
 * where along which places, the day it set out and the day it comes in, who owns it, the merchant driving it and the guards hired for it (rows
 * by id). Each day a load is on the road the raiding bands of the wild near its places may fall on it (N79): fewer with more guards. A load
 * taken is gone (its owner's hall puts a price on the band's head); one that comes in is put in the market where it arrived and sold there.
 */
export const SHIP = {
  /** A day's chance a strong raiding band near the road falls on an unguarded load. */
  raid: 0.04,
  /** Each guard takes this share off it (one guard: 1/(1+0.9)). */
  guard: 0.9,
  /** Loads on the road at most, realm-wide (the rest wait). */
  cap: 80,
  /** Days a wrecked or arrived load stays on the books (and a wreck on the road in the view). */
  keep: 8,
  /** Copper a hall puts on a band's head after a raid, at most. */
  bounty: 60,
} as const;

export interface ShipInput {
  kind: ShipKind;
  good: Good;
  units: number;
  from: string;
  to: string;
  owner: string;
  paid?: number;
  merchant?: { id: string; name: string };
  guards?: string[];
  hands?: string[];
}

/** Put a load on the road. Null when the roads don't join the two places or the roads are full. */
export function recordShipment(realm: Realm, o: ShipInput, day: number): Shipment | null {
  const st = tradeOf(realm);
  if (o.units <= 0 || o.from === o.to) return null;
  if (st.ships.filter((x) => x.status === "road").length >= SHIP.cap && o.kind === "trade") return null;
  const r = route(realm, o.from, o.to);
  if (!r) return null;
  const days = Math.max(1, travelDays(realm, o.from, o.to));
  const ship: Shipment = {
    id: `ship${st.next++}`,
    kind: o.kind,
    good: o.good,
    units: Math.round(o.units * 100) / 100,
    from: o.from,
    to: o.to,
    path: r.path,
    depart: day,
    arrive: day + days,
    owner: o.owner,
    ...(o.merchant ? { merchant: o.merchant.id, merchantName: o.merchant.name } : {}),
    guards: o.guards ?? [],
    ...(o.hands && o.hands.length > 0 ? { hands: o.hands } : {}),
    paid: Math.round(o.paid ?? 0),
    status: "road",
  };
  st.ships.push(ship);
  tally(realm, "trade_loads");
  return ship;
}

/** The raiding bands near a place, strongest first. */
export function raidersNear(realm: Realm, site: string): Pack[] {
  return packsNear(realm, site)
    .filter((p) => p.count > 0 && !!p.kind && (kindOf(p.kind)?.raids || kindOf(p.kind)?.group === "monster"))
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}

/** How dangerous a road between places is, 0..1: the strongest raiding band near any place on it. */
export function roadDanger(realm: Realm, path: readonly string[]): { level: number; band: Pack | null } {
  let best: Pack | null = null;
  for (const site of path) {
    const p = raidersNear(realm, site)[0];
    if (p && (!best || p.count > best.count)) best = p;
  }
  return { level: best ? Math.min(1, best.count / 8) : 0, band: best };
}

const where = (realm: Realm, id: string): string => realm.settlements[id]?.name ?? id;

/** What a load is, in words: "40 loaves of bread". */
export const loadWords = (x: Pick<Shipment, "good" | "units">): string => `${Math.round(x.units)} ${GOOD_DEFS[x.good].unit}${Math.round(x.units) === 1 ? "" : "s"} of ${GOOD_DEFS[x.good].word}`;

/** The day's loads: raids on those on the road, those come in put in their markets and sold, the old ones let go. */
export function shipsDay(realm: Realm, store: WorldStore | undefined, day: number): void {
  const st = tradeOf(realm);
  for (const x of st.ships) {
    if (x.status !== "road") continue;
    if (day < x.depart) continue;
    if (day < x.arrive) {
      if (x.kind === "hands") continue;
      const danger = roadDanger(realm, x.path);
      if (!danger.band) continue;
      const chance = (SHIP.raid * danger.level) / (1 + SHIP.guard * x.guards.length);
      if (streamFor(realm.seed, "trade", "raid", x.id, day)() >= chance) continue;
      raided(realm, store, x, danger.band, day);
      continue;
    }
    arrived(realm, store, x, day);
  }
  // Let go of loads ended a while ago.
  st.ships = st.ships.filter((x) => x.status === "road" || (x.ended ?? day) >= day - SHIP.keep);
}

function raided(realm: Realm, store: WorldStore | undefined, x: Shipment, band: Pack, day: number): void {
  x.status = "raided";
  x.ended = day;
  x.raidedBy = band.id;
  const k = band.kind ? kindOf(band.kind) : undefined;
  x.raider = k?.plural ?? `${band.species}s`;
  tally(realm, "trade_loads_raided");
  const at = x.path[Math.min(x.path.length - 1, Math.floor(x.path.length / 2))]!;
  const text = `${x.kind === "relief" ? "The grain sent to relieve" : x.merchantName ? `${x.merchantName}'s carts bound for` : "A load bound for"} ${where(realm, x.to)} ${x.kind === "relief" ? "" : `with ${loadWords(x)} `}${x.guards.length > 0 ? `and ${x.guards.length} guard${x.guards.length === 1 ? "" : "s"} ` : ""}was fallen on by ${x.raider} on the road from ${where(realm, x.from)}, and the goods carried off.`.replace(/\s+/g, " ");
  realmNews(realm, day, at, "road", text, x.kind === "relief" ? 5 : 3, [where(realm, x.from), where(realm, x.to)], { why: `${x.raider} prowl near the road` });
  tradeLog(realm, day, x.from, text);
  // The owner puts a price on the band's head (it is hunted for it).
  if (x.owner.startsWith("f:") || x.owner.startsWith("s:")) {
    const amount = putUp(realm, x.owner, Math.min(SHIP.bounty, Math.round(x.paid * 0.5) + 10), `pack ${band.id}`, day);
    band.bounty += amount;
  }
  if (store && x.merchant) {
    const book = tradeOf(realm).merchants[x.merchant];
    if (book) {
      book.robbed++;
      book.profit -= x.paid;
    }
    recordLifeEvent(realm, store, { kind: "caravan-raided", actor: x.merchant, site: x.from, day, key: `${x.id}:raided`, details: `${x.merchantName ?? "A merchant"}'s caravan to ${where(realm, x.to)} was taken by ${x.raider}`, importance: 4, why: `${x.raider} prowl near the road`, witnesses: x.guards });
  }
}

function arrived(realm: Realm, store: WorldStore | undefined, x: Shipment, day: number): void {
  x.status = "arrived";
  x.ended = day;
  const to = realm.settlements[x.to];
  if (!to || to.abandoned) return;
  if (x.kind === "hands") return;
  addStock(realm, x.to, x.good, x.units);
  if (x.kind === "relief") {
    realmNews(realm, day, x.to, "caravan", `Carts of grain came into hungry ${to.name} from ${where(realm, x.from)}.`, 3, [to.name, where(realm, x.from)]);
    tradeLog(realm, day, x.to, `relief grain came in from ${where(realm, x.from)} (${loadWords(x)})`);
    return;
  }
  if (x.kind === "pay") return;
  // A merchant's load is sold in the market it came to, by the place's buyers, out of its coffers (coin moves, never made).
  // Between neighbours, their standing moves the price a little (N104 V1).
  const worth = Math.round(x.units * priceOf(realm, x.to, x.good) * 0.95 * neighbourPrice(realm, x.from, x.to));
  const got = transfer(realm, `s:${to.id}`, x.owner, Math.min(worth, Math.round(to.treasury * 0.3)), `goods sold: ${GOOD_DEFS[x.good].word}`, undefined, day);
  tally(realm, "trade_loads_in");
  const book = x.merchant ? tradeOf(realm).merchants[x.merchant] : undefined;
  if (book) {
    book.trips++;
    book.profit += got - x.paid;
  }
  tradeLog(realm, day, x.to, `${x.merchantName ?? "a merchant"} sold ${loadWords(x)} from ${where(realm, x.from)} for ${got} copper (bought for ${x.paid})`);
  if (store && x.merchant && got - x.paid >= 40) recordLifeEvent(realm, store, { kind: "trade-run", actor: x.merchant, site: x.from, day, key: `${x.id}:sold`, details: `${x.merchantName ?? "A merchant"} carried ${loadWords(x)} to ${to.name} and sold it for ${got - x.paid} copper more than it cost`, importance: 2 });
}

/**
 * Famine relief as a real load (E2, review gap 2 of realm/economy.ts: a hungry place gained food nobody lost). The grain comes out of a place
 * that has it (the payer itself when it is the lord with grain to spare, else the best-stocked neighbour) and goes on the road; the payer
 * pays the giver (a lord sending its own grain pays nobody). Returns true when relief is on its way (or already is), false when nobody near
 * has grain to spare: then the economy buys it in from beyond the realm as before.
 */
export function sendRelief(realm: Realm, s: Settlement, payer: Settlement, cost: number, day: number): boolean {
  const st = tradeOf(realm);
  if (st.ships.some((x) => x.kind === "relief" && x.to === s.id && x.status === "road")) return true;
  const points = Math.max(8, 35 - s.food);
  const units = points * Math.max(5, s.population) * 0.05;
  const spare = (g: Settlement) => {
    if (g.abandoned || g.fallen || g.id === s.id) return false;
    const drop = units / (Math.max(5, g.population) * 0.05);
    return g.food - drop >= 40;
  };
  // A friendly neighbour is asked first, a bitter one last (N104 V1: a standing of 1 is worth 30 points of stores; -0.5 or worse won't help).
  const near = s.roads
    .map((id) => realm.settlements[id])
    .filter((g): g is Settlement => !!g && spare(g) && standingOf(realm, g.id, s.id) > -0.5)
    .sort((a, b) => b.food + 30 * standingOf(realm, b.id, s.id) - (a.food + 30 * standingOf(realm, a.id, s.id)) || (a.id < b.id ? -1 : 1));
  const giver = payer !== s && spare(payer) ? payer : near[0];
  if (!giver) return false;
  const ship = recordShipment(realm, { kind: "relief", good: "grain", units: 0.0001, from: giver.id, to: s.id, owner: `s:${payer.id}`, paid: cost }, day);
  if (!ship) return false;
  // The grain leaves the giver's stores now, and is on the road till it comes in.
  const drop = units / (Math.max(5, giver.population) * 0.05);
  giver.food = Math.max(0, Math.round((giver.food - drop) * 10) / 10);
  ship.units = Math.round(units * 100) / 100;
  if (giver !== payer) transfer(realm, `s:${payer.id}`, `s:${giver.id}`, cost, payer === s ? "grain bought in" : `grain sent to ${s.name}`, undefined, day);
  tally(realm, "relief_loads");
  tradeLog(realm, day, s.id, `${giver.name} sent ${loadWords(ship)} to hungry ${s.name}${giver !== payer ? `, paid for by ${payer.name}` : ""}`);
  return true;
}
