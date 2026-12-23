import { foodAtHome } from "../game/table/larder.js";
import type { AdminSection } from "@garden-of-eden/shared";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { peekEstates } from "../game/estates/state.js";
import { estatesTalkLines } from "../game/estates/view.js";
import { policyOf } from "../game/realm/policy.js";

/**
 * Land, money and class (N97) on the admin page: the Society card's sections (counts; crowns' coin, debts, census and charters; merchant
 * houses; the family firms page (F7); rises and falls; the newest happenings), a person's rows (household purse, rank) and a place's rows
 * (land, collectors, the moneylender, the laws). Read-only: only peeks at the realm.
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function estatesSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Land, money and class (N97)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.estates) return [{ title, unavailable: "ESTATES=off" }];
  const e = peekEstates(realm);
  if (!e) return [{ title, unavailable: "no week of rents and taxes has run yet" }];
  const day = realm.day;
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const purses = Object.values(e.purses);
  const indebted = purses.filter((p) => p.debt > 0);
  const rows: Row[] = [
    ["Counts", counts(e.counts)],
    ["Households weighed (E23)", `${purses.length}; mean purse ${purses.length ? Math.round(purses.reduce((n, p) => n + p.coin, 0) / purses.length) : 0}c; in debt ${indebted.length} (owing ${indebted.reduce((n, p) => n + p.debt, 0)}c); behind on payments ${purses.filter((p) => p.missed > 0).length}; with an ox ${purses.filter((p) => p.ox).length}`],
    ["Dowries owed (F3)", `${Object.keys(e.dowries).length}`],
  ];
  for (const [k, c] of Object.entries(e.crowns).sort()) {
    const kn = realm.kingdoms[k]?.name ?? k;
    const debts = Object.entries(c.debts).map(([id, n]) => `${realm.figures[id]?.name ?? id} ${n}c`).join(", ");
    rows.push([`Crown of ${kn}`, `coin ${Math.round(c.purity * 100)}% silver (E14); debts ${debts || "none"} (E6)${c.defaulted ? `; defaulted day ${c.defaulted}` : ""}${c.denied && c.denied > day ? `; denied credit to day ${c.denied}` : ""}${c.census ? `; census day ${c.census.day}: ${c.census.hearths} hearths written of ${c.census.real} (G2)` : ""}${c.charter ? `; ${c.charter.good} by charter to ${c.charter.name} since day ${c.charter.since} (E21)` : ""}`]);
  }
  for (const [id, h] of Object.entries(e.houses)) rows.push([`Merchant house (E6)`, `${h.name} of ${place(h.site)}: lent ${h.lent}c${h.fallen ? `, fell day ${h.fallen}` : ""}`, id]);
  const farmed = Object.entries(e.places).filter(([, p]) => p.farmed).map(([s]) => place(s));
  if (farmed.length) rows.push(["Taxes farmed out (G1)", farmed.join(", ")]);
  const funds = Object.entries(e.funds).map(([id, f]) => `${realm.factions[id]?.name ?? id}: ${f.set}c set by, ${f.paid}c paid${f.robbed ? `, robbed day ${f.robbed}` : ""}`);
  if (funds.length) rows.push(["Burial funds (E19)", funds.join("; ")]);
  const ranks: Row[] = Object.entries(e.ranks)
    .sort((a, b) => b[1].day - a[1].day)
    .slice(0, 20)
    .map(([id, r]): Row => [`Day ${r.day}`, `${ctx.store?.people.get(id)?.name ?? id}: ${r.from} to ${r.to}, ${r.why}`, id]);
  const firms: Row[] = Object.values(e.firms)
    .sort((a, b) => b.gens - a.gens || b.fortune - a.fortune)
    .slice(0, 40)
    .map((f): Row => [`The ${f.family}s of ${place(f.site)}`, `${f.kind}, ${f.gens} generation${f.gens === 1 ? "" : "s"} since day ${f.since}; head ${f.headName}; fortune ${f.fortune}c (peak ${f.peak}c)`, f.head]);
  return [
    { title, rows },
    { title: "Family firms and seats (N97 F7)", rows: firms.length ? firms : [["None", "no family holds a shop, farm or manor yet"]] },
    { title: "Rising and falling in class (N97 P8)", rows: ranks.length ? ranks : [["None", "nobody has risen or fallen yet"]] },
    { title: "Land, money and class: the newest (N97)", rows: e.last.slice(-15).reverse().map((l): Row => [`Day ${l.day}, ${place(l.site)}`, l.text]) },
  ];
}

export function estatesPersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const realm = ctx.world().realm;
  if (!realm || !peekEstates(realm)) return [];
  const days = foodAtHome(realm, row.site, row.home, realm.day);
  return [...estatesTalkLines(realm, row, realm.day).map((t): Row => ["Purse and rank (N97)", t]), ...(days !== undefined ? [["Larder (N128)", days < 0.5 ? "bare" : `food for ${days} days`] as Row] : [])];
}

export function estatesPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const pl = peekEstates(realm)?.places[site];
  if (!realm || !pl) return [];
  const s = realm.settlements[site];
  const out: Row[] = [];
  out.push(["Land (N97 E12)", `${Object.keys(pl.owners).length} plots changed hands; ${pl.enclosed} of the commons enclosed; ${pl.evicted.length} families on the road`]);
  out.push(["Collectors (N97 G1)", `rent at ${pl.rent.length} doors, tax at ${pl.tax.length}; ${pl.hid} hid goods; ${Math.round(pl.take * 100)}% of earnings reach the coffers${pl.farmed ? `; taxes farmed to ${realm.figures[pl.farmed]?.name ?? pl.farmed}` : ""}${(pl.revolt ?? 0) > realm.day ? "; a tax revolt" : ""}`]);
  out.push(["Laws (N97)", `usury: ${policyOf(realm, s?.kingdom, "usury")}; debt bondage: ${policyOf(realm, s?.kingdom, "debt_bondage")}; the woods: ${policyOf(realm, s?.kingdom, "forest_law")}`]);
  if (pl.lender !== undefined) out.push(["Moneylender (N97 E5)", `house ${pl.lender}`]);
  return out;
}
