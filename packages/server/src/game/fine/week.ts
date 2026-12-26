import type { PersonRow } from "../../store/peopleStore.js";
import { siteMap } from "../../web/sites.js";
import type { WorldStore } from "../db.js";
import { coCtx, purseMove, RICH, type CoCtx } from "../commons/ctx.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { mageGuildAt } from "../magic/guild.js";
import type { Realm, Settlement } from "../realm/types.js";
import { peekTable } from "../table/state.js";
import { stockOf, takeStock } from "../trade/model.js";
import { beat, FI, FINE, FINE_KINDS, finePart, fineOn, fiUnit, type FineKind, type FineShop, type PlaceFine } from "./state.js";

/** The streets a fine shop opens in, best first. */
const GOOD = ["d:high_street", "d:market", "d:noble", "d:guild", "d:temple_close"];
const KEEPS = new Set(["artisan", "merchant", "commoner"]);
/** Trades that hold a person at a post all day. */
const BUSY = new Set(["guard", "knight", "priest", "acolyte", "innkeeper", "server", "slave", "beggar", "farmer", "miner", "hunter", "fisher"]);
/** Luxuries a sale uses up, in the market's units. */
const USES = 0.01;

/** How many fine shops a place can carry. */
export function wantedShops(s: Pick<Settlement, "kind" | "prosperity" | "calling">): number {
  if (s.prosperity < FI.poor()) return 0;
  const base = s.kind === "capital" ? FI.capital() : s.kind === "city" ? FI.city() : s.kind === "town" ? FI.town() : 0;
  return base === 0 ? 0 : base + (s.calling ? 1 : 0) + (s.prosperity > 65 ? 1 : 0);
}

/** Which trade opens next: what the place's calling asks for, then whatever it has fewest of. */
export function nextTrade(realm: Realm, s: Pick<Settlement, "id" | "calling">, had: readonly FineKind[]): FineKind {
  const mages = !!mageGuildAt(realm, s.id);
  const n = (k: FineKind) => had.filter((x) => x === k).length;
  return FINE_KINDS.filter((k) => k !== "enchanter" || mages)
    .map((k) => ({ k, v: n(k) * 2 - (s.calling && FINE[k].for.includes(s.calling) ? 1 : 0) + fiUnit(realm, "trade", s.id, k) * 0.9 }))
    .sort((a, b) => a.v - b.v || (a.k < b.k ? -1 : 1))[0]!.k;
}

function open(c: CoCtx, t: PlaceFine, only?: FineKind): void {
  const { realm, s, day } = c;
  const map = siteMap(s, "village", realm);
  const taken = new Set([...t.shops.map((x) => x.lot), ...(peekTable(realm, s.id)?.houses.map((x) => x.lot) ?? [])]);
  const rank = (lot: number) => {
    const at = GOOD.indexOf(map.buildings[lot]?.district ?? "");
    return at < 0 ? GOOD.length : at;
  };
  // The trades keep together, as the goldsmiths of Cheapside did: near the shops already there, before a better street far off.
  const off = (lot: number) => {
    const b = map.buildings[lot]!;
    return t.shops.length === 0 ? 0 : Math.min(...t.shops.map((x) => Math.abs(map.buildings[x.lot]!.x - b.x) + Math.abs(map.buildings[x.lot]!.y - b.y))) / 12;
  };
  const worth = new Map<number, number>();
  const score = (lot: number) => worth.get(lot) ?? worth.set(lot, rank(lot) + off(lot) + fiUnit(realm, "opens", s.id, lot) * 2).get(lot)!;
  const h = c.households
    .filter((x) => !taken.has(x.lot) && map.buildings[x.lot]?.kind === "house" && rank(x.lot) < GOOD.length && KEEPS.has(x.head.cls) && x.rows.some((r) => c.adults.includes(r) && !BUSY.has(r.job)))
    .sort((a, b) => score(a.lot) - score(b.lot) || a.lot - b.lot)[0];
  if (!h) return;
  const kind = only ?? nextTrade(realm, s, t.shops.map((x) => x.kind));
  const used = new Set(t.shops.map((x) => x.name));
  const free = FINE[kind].names.filter((n) => !used.has(n));
  if (free.length === 0) return;
  const name = free[Math.floor(fiUnit(realm, "name", s.id, h.lot) * free.length)]!;
  t.shops.push({ lot: h.lot, kind, name, keeper: h.head.id, since: day, took: 0 });
  // Those that were always there are no news.
  if (t.week === 0) return;
  c.evt("fine-opened", h.head.id, `fine:${s.id}:${h.lot}:${day}`, `${h.head.name} has opened ${name}, ${/^[aeiou]/.test(FINE[kind].words) ? "an" : "a"} ${FINE[kind].words}'s, in ${s.name}`, 2);
  beat(realm);
}

function shut(c: CoCtx, t: PlaceFine, x: FineShop, why: string): void {
  t.shops = t.shops.filter((o) => o !== x);
  if (c.byId.has(x.keeper)) c.evt("fine-shut", x.keeper, `fine-shut:${c.s.id}:${x.lot}:${c.day}`, `${x.name} in ${c.s.name} has shut its door for good: ${why}`, 1);
  beat(c.realm);
}

/** A place's week of fine shops: who opens one, who shuts, and what the well-off spend there. */
export function fineWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const all = finePart(realm).places;
  const n = wantedShops(s);
  if (n === 0 && !all[s.id]) return;
  const c = coCtx(realm, store, s, rows, day);
  const t = (all[s.id] ??= { week: 0, shops: [] });
  const mages = !!mageGuildAt(realm, s.id);
  for (const x of [...t.shops]) {
    const h = c.households.find((q) => q.lot === x.lot);
    if (!h) shut(c, t, x, "nobody lives there now");
    else if (x.kind === "enchanter" && !mages) shut(c, t, x, "there are no mages left to work for it");
    else x.keeper = h.head.id;
  }
  if (t.week === 0) for (let k = t.shops.length; k < n; k++) open(c, t);
  else if (mages && n > 0 && t.shops.length <= n && !t.shops.some((x) => x.kind === "enchanter")) open(c, t, "enchanter");
  else if (t.shops.length < n) open(c, t);

  // The well-off buy, as long as there is something fine to be had; what they pay goes from their purse to the keeper's.
  for (const x of t.shops) x.took = 0;
  for (const h of c.households) {
    if (t.shops.length === 0 || !RICH.has(h.head.cls) || fiUnit(realm, "buys", h.key, day) >= FI.buys()) continue;
    if ((c.purseOf(h.key)?.coin ?? 0) < FI.spend() * 3 || stockOf(realm, s.id, "luxuries") < USES) continue;
    const x = t.shops[Math.floor(fiUnit(realm, "where", h.key, day) * t.shops.length)]!;
    if (x.lot === h.lot) continue;
    const paid = purseMove(c, h.key, `hh:${s.id}:${x.lot}`, FI.spend());
    if (paid > 0) {
      x.took += paid;
      takeStock(realm, s.id, "luxuries", USES);
    }
  }
  for (const x of [...t.shops]) {
    if (x.took > 0) delete x.thin;
    else if ((x.thin = (x.thin ?? 0) + 1) > FI.thin()) shut(c, t, x, "nobody here buys such things now");
  }
  t.week = day;
}

/** The realm's day of fine shops: each place on its own day of the week. */
export function fineDay(realm: Realm, store: WorldStore, day: number): void {
  if (!fineOn()) return;
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day) || (wantedShops(s) === 0 && !finePart(realm).places[s.id])) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length > 0) fineWeek(realm, store, s, rows, day);
  }
}

/** The place the player is in has its shops from the first hour. */
export function fineHere(realm: Realm, store: WorldStore, site: string, day: number): void {
  const s = realm.settlements[site];
  if (!fineOn() || !s || s.abandoned || s.fallen || s.way || finePart(realm).places[site] || wantedShops(s) === 0) return;
  const rows = homeRows(realm, store, site, day);
  if (rows.length > 0) fineWeek(realm, store, s, rows, day);
}
