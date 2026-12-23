import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { shortToday } from "../game/table/larder.js";
import { EATERY_WORDS, peekTable } from "../game/table/state.js";
import { peekCommons } from "../game/commons/state.js";

/**
 * Neighbours, streets and daily life (N104) on the admin page: the Society card's section (counts, quarters, ruins, bynames, fashions,
 * the neighbours' standing, gates and camps, embargoes, servants, immunity and diet, the last happenings) and a place's rows.
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function commonsSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Neighbours, streets and daily life (N104)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.commons) return [{ title, unavailable: "COMMONS=off" }];
  const d = peekCommons(realm);
  if (!d) return [{ title, unavailable: "no week of the commons has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const crown = (id: string) => realm.kingdoms[id]?.name ?? id;
  const places = Object.entries(d.places);
  const pairs = Object.entries(d.pairs).sort((a, b) => a[1].standing - b[1].standing);
  const servants = Object.values(d.servants).filter((x) => x.left === undefined);
  const lean = places.filter(([, p]) => (p.diet?.lean ?? 0) >= 0.3);
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Quarters (B4)", places.filter(([, p]) => p.quarters.length > 0).slice(0, 8).map(([id, p]) => `${place(id)}: ${p.quarters.map((q) => `${q.district.replace(/^d:/, "")} ${q.kind}${q.trade ? ` (${q.trade})` : ""}`).join(", ")}`).join("; ") || "none"],
    ["Ruins (B8)", places.filter(([, p]) => p.ruin).map(([id, p]) => `${place(id)}: ${p.ruin!.state}, ${p.ruin!.stones} stones${p.ruin!.found ? `, found ${p.ruin!.found}` : ""}`).join("; ") || "none"],
    ["Bynames (B9)", places.filter(([, p]) => p.known).map(([id, p]) => `${place(id)} of ${p.known!.by}`).join("; ") || "none"],
    ["Fashions (E15)", Object.entries(d.fashions).map(([k, f]) => `${crown(k)}: the ${f.cut}`).join("; ") || "none"],
    ["Neighbours (V1)", `${pairs.length} pairs; most bitter: ${pairs.slice(0, 3).map(([k, p]) => `${k.split("|").map(place).join(" and ")} ${p.standing} (${p.why})`).join("; ") || "none"}; friendliest: ${pairs.slice(-3).reverse().map(([k, p]) => `${k.split("|").map(place).join(" and ")} ${p.standing}`).join("; ") || "none"}`],
    ["Gates and camps (V4)", places.filter(([, p]) => !p.gate.open || p.camp).map(([id, p]) => `${place(id)}: ${p.gate.open ? "open" : `shut (${p.gate.why})`}${p.camp ? `, ${p.camp.n} camped from ${place(p.camp.from)}` : ""}`).join("; ") || "all open"],
    ["Embargoes (V5)", Object.entries(d.embargoes).map(([k, e]) => `${crown(k.split(">")[0]!)} ${e.kind === "ban" ? "bans" : "tolls"} the ${e.good} of ${crown(k.split(">")[1]!)} till day ${e.until}`).join("; ") || "none"],
    ["Border piles (V5)", places.filter(([, p]) => p.pile).map(([id, p]) => `${place(id)}: ${Math.round(p.pile!.units)} ${p.pile!.good}`).join("; ") || "none"],
    ["Servants (D7)", `${servants.length} taken on (${servants.filter((x) => x.cruel).length} at cruel masters, ${servants.filter((x) => x.loyal !== undefined).length} loyal for life); in houses: ${places.reduce((n, [, p]) => n + p.servants, 0)}`],
    ["Immunity (M3)", places.filter(([, p]) => Object.keys(p.immune).length > 0).slice(0, 8).map(([id, p]) => `${place(id)}: ${Object.entries(p.immune).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ")}${p.scarred ? `, ${p.scarred} scarred` : ""}`).join("; ") || "none"],
    ["Diet (M4)", `${lean.length} places living lean${lean.length ? `: ${lean.slice(0, 6).map(([id, p]) => `${place(id)} ${Math.round(p.diet!.lean * 100)}%`).join(", ")}` : ""}`],
    ["Food (N127)", (() => {
      const ts = Object.keys(realm.settlements).flatMap((id) => { const t = peekTable(realm, id); return t ? [{ id, t }] : []; });
      return `${ts.reduce((n, x) => n + x.t.houses.length, 0)} eating places in ${ts.length} places; famous for food: ${ts.filter((x) => x.t.love === 2).map((x) => `${place(x.id)} (${x.t.dish})`).join(", ") || "none"}; fond of it: ${ts.filter((x) => x.t.love === 1).map((x) => place(x.id)).join(", ") || "none"}`;
    })()],
    ["Realm history (A6)", `${d.history.length} years kept${d.history.length ? ` (years ${d.history[0]!.year} to ${d.history.at(-1)!.year})` : ""}`],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${pairs.length} neighbour pairs, ${Object.keys(d.embargoes).length} embargoes, ${servants.length} servants taken on`, rows }];
}

export function commonsPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const d = peekCommons(realm);
  if (!realm || !d) return [];
  const pl = d.places[site];
  if (!pl) return [];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const bits: string[] = [];
  if (pl.quarters.length > 0) bits.push(`streets: ${pl.quarters.map((q) => `${q.district.replace(/^d:/, "")} ${q.kind}`).join(", ")}`);
  if (pl.known) bits.push(`known for ${pl.known.by}`);
  if (pl.fashion) bits.push(`fashion: the ${pl.fashion.cut}${pl.fashion.commons ? " (commons too)" : ""}`);
  bits.push(`gate ${pl.gate.open ? "open" : `shut: ${pl.gate.why}`}`);
  if (pl.camp) bits.push(`${pl.camp.n} camped outside from ${place(pl.camp.from)}`);
  if (pl.pile) bits.push(`${Math.round(pl.pile.units)} ${pl.pile.good} piled at the border`);
  if (pl.quarrel) bits.push(`last quarrel with ${place(pl.quarrel.with)} over the ${pl.quarrel.over} (${pl.quarrel.how})`);
  if (pl.game) bits.push(`last game with ${place(pl.game.with)} (${pl.game.won ? "won" : "lost"})`);
  bits.push(`servants ${pl.servants} (${pl.cruel} at cruel masters)`);
  if (Object.keys(pl.immune).length > 0) bits.push(`immune: ${Object.entries(pl.immune).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ")}`);
  const t = peekTable(realm, site);
  if (t) bits.push(`eating places: ${t.houses.map((h) => `${h.name} (${EATERY_WORDS[h.kind]}${h.shut !== undefined ? `, shut since day ${h.shut}` : `, took ${h.took}c`})`).join(", ") || "none"}; ${["eats like anywhere", "fond of its food", "famous for its food"][t.love]} (${Math.round(t.renown)}), known for ${t.dish}`);
  const short = shortToday(realm, site, realm.day);
  if (short) bits.push(`larders bare in ${Object.values(short).filter((h) => h.bare).length} houses, no coin in ${Object.values(short).filter((h) => h.broke).length}, no fire in ${Object.values(short).filter((h) => h.cold).length}`);
  if (pl.diet) bits.push(`the poor eat ${pl.diet.poor}, the rich ${pl.diet.rich}; lean ${Math.round(pl.diet.lean * 100)}%`);
  const neighbours = Object.entries(d.pairs).filter(([k]) => k.split("|").includes(site)).map(([k, p]) => `${place(k.split("|").find((x) => x !== site)!)} ${p.standing}`);
  if (neighbours.length > 0) bits.push(`neighbours: ${neighbours.join(", ")}`);
  return [["Neighbours and daily life (N104)", bits.join("; ")]];
}
