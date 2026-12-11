import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { GOOD_DEFS, GOODS } from "../game/trade/goods.js";
import { peekTrade, priceFactorAt, priceOf } from "../game/trade/model.js";
import { loadWords } from "../game/trade/ship.js";

/**
 * The living economy (N94) on the admin page: on the Society card the loads on the roads, the dearest markets, merchants' books, mills,
 * riots and the economy's log; on a place's card its prices, stock, wage, hoard, larder, mill, shops' books and boarded fronts. Read-only.
 */
type Row = [string, string, string?];

export function tradeSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const st = realm ? peekTrade(realm) : undefined;
  if (!realm || !st) return [];
  const name = (id: string) => realm.settlements[id]?.name ?? id;
  const road = st.ships.filter((x) => x.status === "road");
  const raided = st.ships.filter((x) => x.status === "raided");
  const rows: Row[] = [];
  for (const x of road.slice(0, 20)) rows.push([`${x.kind} ${x.id}`, `${loadWords(x)} from ${name(x.from)} to ${name(x.to)}, day ${x.depart} to ${x.arrive}${x.merchantName ? `, ${x.merchantName}` : ""}${x.guards.length ? `, ${x.guards.length} guards` : ""}${x.hands ? `, ${x.hands.length} hands` : ""}`, `place:${x.from}`]);
  for (const x of raided) rows.push([`Raided ${x.id}`, `${loadWords(x)} from ${name(x.from)} to ${name(x.to)} taken by ${x.raider ?? "?"} on day ${x.ended}`, `place:${x.from}`]);
  const dear = Object.keys(st.places)
    .flatMap((site) => GOODS.map((g) => ({ site, g, f: priceFactorAt(realm, site, g) })))
    .filter((x) => x.f >= 1.8)
    .sort((a, b) => b.f - a.f)
    .slice(0, 12);
  for (const d of dear) rows.push([`${name(d.site)}: ${GOOD_DEFS[d.g].word} dear`, `${priceOf(realm, d.site, d.g).toFixed(1)} copper (x${d.f.toFixed(2)})`, `place:${d.site}`]);
  for (const [id, b] of Object.entries(st.merchants).sort((a, b) => b[1].profit - a[1].profit).slice(0, 12)) rows.push([`Merchant ${b.name}`, `${b.trips} trips, book ${b.profit} copper, robbed ${b.robbed}${b.broke !== undefined && b.broke >= realm.day ? ", broke" : ""}${b.rich ? ", rich" : ""} (${id})`, `place:${b.site}`]);
  rows.push(["Mills", Object.entries(st.mills).map(([id, m]) => `${name(id)} (${m.kind}${m.lord ? ", lord's" : ""})`).join(", ") || "none"]);
  for (const l of [...st.log].reverse().slice(0, 20)) rows.push([`Day ${l.day}${l.site ? `, ${name(l.site)}` : ""}`, l.text]);
  return [{ title: `Living economy (N94): ${road.length} loads on the road, ${raided.length} raided lately, ${Object.keys(st.merchants).length} merchants, ${Object.keys(st.mills).length} mills`, rows }];
}

export function tradePlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const st = realm ? peekTrade(realm) : undefined;
  const m = st?.places[site];
  if (!realm || !st || !m) return [];
  const rows: Row[] = [["Prices (N94)", GOODS.map((g) => `${GOOD_DEFS[g].word} ${priceOf(realm, site, g).toFixed(1)}`).join(", ")]];
  rows.push(["Stock (N94)", GOODS.filter((g) => g !== "grain").map((g) => `${GOOD_DEFS[g].word} ${Math.round(m.stock[g] ?? 0)}`).join(", ")]);
  rows.push(["Wage and need (N94)", `${m.wage} copper a day (peak people ${m.peak}); need ${(m.need ?? 0).toFixed(2)}`]);
  if (m.hoard) rows.push(["Hoarded (N94)", Object.entries(m.hoard).map(([g, n]) => `${g} ${Math.round(n)}`).join(", ")]);
  if (m.larder) rows.push(["Larders (N94)", Object.entries(m.larder).map(([g, n]) => `${g} ${Math.round(n ?? 0)}`).join(", ")]);
  if (m.riot !== undefined) rows.push(["Last bread riot (N94)", `day ${m.riot}`]);
  const mill = st.mills[site];
  if (mill) rows.push(["Mill (N94)", `${mill.kind} mill since day ${mill.built}${mill.lord ? ", the lord's" : ""}`]);
  for (const [id, b] of Object.entries(st.shops).filter(([, b]) => b.site === site)) rows.push([`Shop book: ${b.name}`, `${b.trade}, ${b.book} copper after ${b.weeks} weeks (${id})`]);
  for (const b of st.boarded[site] ?? []) rows.push(["Boarded up (N94)", `${b.name}'s ${b.trade} shop (lot ${b.lot}), day ${b.day}`]);
  return rows;
}
