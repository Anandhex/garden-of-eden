import type { AdminSection } from "@garden-of-eden/shared";
import { chronicleOf } from "../game/legends/chronicle.js";
import { peekLegends } from "../game/legends/model.js";
import { peekLife } from "../game/life/model.js";
import { formatMoney } from "../game/money.js";
import { axesWords } from "../game/repute/model.js";
import { config } from "../config.js";
import type { AdminContext } from "./context.js";

/**
 * Stage 7 on the admin page (N65–N68), the truth beside what the player knows: legends with their true facts and every song's drift, eras
 * and names, the chronicle; the player's houses, workshop and ledger, hands and what they skimmed; how each place sees the player (the
 * numbers), who is looking for them and where they think the player is; how much of the realm the player knows. Read-only.
 */
type Row = [string, string, string?];

const placeOf = (ctx: AdminContext, id: string | null | undefined) => (id ? (ctx.world().realm?.settlements[id]?.name ?? id) : "nowhere");
const refOf = (ctx: AdminContext, id: string): string | undefined => (ctx.store?.people.get(id) ? `town:${id}` : ctx.world().realm?.figures[id] ? `figure:${id}` : undefined);

/** The Society card's Stage 7 sections. */
export function playerWorldCardSections(ctx: AdminContext): AdminSection[] {
  const world = ctx.world();
  const realm = world.realm;
  if (!realm) return [];
  const out: AdminSection[] = [];
  const st = peekLegends(realm);
  if (st && st.legends.length > 0) {
    out.push({
      title: `Legends (N68): ${st.legends.length}, ${st.songs.length} songs and tales`,
      rows: [...st.legends].reverse().slice(0, 25).map((l): Row => [l.title, `${l.kind}, day ${l.day}${l.last !== l.day ? `–${l.last}` : ""}, weight ${l.weight}: ${l.facts.deed}${l.facts.dead > 0 ? ` (${l.facts.dead} dead)` : ""}${l.facts.outcome ? `; ${l.facts.outcome}` : ""}${l.era ? `; named ${st.eras.find((e) => e.id === l.era)?.name}` : ""}`, l.facts.place ? `place:${l.facts.place}` : undefined]),
    });
    out.push({
      title: "Songs and how they drifted (N68)",
      rows: [...st.songs].reverse().slice(0, 30).map((s): Row => [`${s.form === "tale" ? "Tale" : "Song"} ${s.id}${s.variant > 0 ? ` (variant ${s.variant} of ${s.parent})` : ""}`, `by ${s.byName} at ${placeOf(ctx, s.site)}, day ${s.made}; sung in ${Object.keys(s.sung).length} place${Object.keys(s.sung).length === 1 ? "" : "s"}${s.drift ? `; drifted: ${s.drift}` : ""}: "${s.text}"`, refOf(ctx, s.by)]),
    });
    if (st.eras.length > 0) out.push({ title: "Eras (N68)", rows: st.eras.map((e): Row => [e.name, `from day ${e.start}${e.end !== undefined ? ` to day ${e.end}` : ", still open"}; ${e.kind}`]) });
    const names = Object.entries(st.names);
    if (names.length > 0) out.push({ title: "Names from legends (N68)", rows: names.map(([k, n]): Row => [n.name, `${placeOf(ctx, k.slice(5))}, day ${n.day}, after ${st.legends.find((l) => l.id === n.legend)?.title ?? n.legend}`, `place:${k.slice(5)}`]) });
    const ch = chronicleOf(realm, "truth", undefined, config.daysPerYear);
    out.push({ title: "The chronicle, the truth (N68)", rows: ch.slice(-20).map((l): Row => [`Year ${l.year}${l.era ? `, ${l.era}` : ""}`, `${l.title}: ${l.text}`]) });
  }
  const p = world.player;
  const life = peekLife(p);
  if (life && (life.holdings.length > 0 || life.business)) {
    const rows: Row[] = life.holdings.map((h) => [h.kind === "house" ? "House" : "Workshop lot", `${placeOf(ctx, h.site)}${h.building !== null ? `, building ${h.building}` : ""}: ${h.how} since day ${h.since}, ${formatMoney(h.price)}${h.how === "rented" ? ` a week, paid to day ${h.paidTo}${h.warned !== undefined ? `, warned day ${h.warned}` : ""}` : ""}`, `place:${h.site}`]);
    const bz = life.business;
    if (bz) {
      rows.push(["Workshop", `${bz.trade}'s at ${placeOf(ctx, bz.site)} since day ${bz.since}: takings ${formatMoney(bz.totals.takings)}, wages ${formatMoney(bz.totals.wages)}, tax ${formatMoney(bz.totals.tax)}, skimmed ${formatMoney(bz.totals.short)}`, `place:${bz.site}`]);
      for (const e of bz.employees) rows.push([`  ${e.name}`, `${e.role}, ${formatMoney(e.wage)} a day, loyalty ${e.loyalty}, owed ${e.owed} days, skimmed ${formatMoney(e.stolen)}`, refOf(ctx, e.id)]);
      for (const l of bz.ledger.slice(-5)) rows.push([`  Day ${l.day}${l.away ? " (away)" : ""}`, `made ${l.made}, sold ${l.sold} for ${formatMoney(l.takings)}; wages ${formatMoney(l.wages)}; tax ${formatMoney(l.tax)}${l.short ? `; short ${formatMoney(l.short)}` : ""}`]);
    }
    if (life.will) rows.push(["Will", `names ${life.will.name} (day ${life.will.day})`, refOf(ctx, life.will.heir)]);
    out.push({ title: "The player's life (N66)", rows });
  }
  const r = p.repute;
  if (r) {
    const views = Object.entries(r.view).sort((a, b) => Math.abs(b[1].trust) + b[1].fear - (Math.abs(a[1].trust) + a[1].fear));
    if (views.length > 0) out.push({ title: `The player's name by place (N67): ${views.length} places have word of them`, rows: views.slice(0, 20).map(([site, v]): Row => [placeOf(ctx, site), `trust ${v.trust}, fear ${v.fear}, respect ${v.respect}, liking ${v.affection}${r.at[site] ? " (deeds done here)" : " (word from elsewhere)"}${axesWords(v) ? `: ${axesWords(v)}` : ""}`, `place:${site}`]) });
    if (r.seekers.length > 0) out.push({ title: `Seeking the player (N67): ${r.seekers.filter((s) => s.status === "travelling").length} on the way`, rows: [...r.seekers].reverse().slice(0, 15).map((s): Row => [s.name, `${s.why} for deed ${s.deed}, from ${placeOf(ctx, s.from)} on day ${s.day}; ${s.status === "travelling" ? `bound for ${placeOf(ctx, s.to)} (where they think the player is), due day ${s.due}, try ${s.tries + 1}` : `${s.status} on day ${s.ended}${s.reward ? `, gave ${formatMoney(s.reward)}` : ""}`}`, refOf(ctx, s.who)]) });
    if (r.trail.length > 0) out.push({ title: "The player's trail (N67)", rows: r.trail.slice(-10).reverse().map((t): Row => [`Day ${t.day}`, placeOf(ctx, t.site), `place:${t.site}`]) });
  }
  const places = Object.values(p.places ?? {});
  if (places.length > 0 || p.people) {
    out.push({
      title: "What the player knows (N65)",
      rows: [
        ["Places", `${places.filter((x) => x.visited !== undefined).length} visited, ${places.filter((x) => x.visited === undefined && x.heard).length} heard of, of ${Object.keys(realm.settlements).length}`],
        ["People", `${Object.values(p.people ?? {}).filter((x) => x.met !== undefined).length} met, ${Object.values(p.people ?? {}).filter((x) => x.met === undefined).length} only heard of`],
        ["News heard", `${Object.keys(p.known ?? {}).length}`],
        ["Songs heard", `${Object.keys(p.songs ?? {}).length}`],
      ],
    });
  }
  return out;
}

/** A place card's Stage 7 rows: songs sung there, a name from a legend, how it sees the player, what the player knows of it. */
export function playerWorldPlaceRows(ctx: AdminContext, site: string): Row[] {
  const world = ctx.world();
  const realm = world.realm;
  if (!realm) return [];
  const rows: Row[] = [];
  const st = peekLegends(realm);
  for (const s of (st?.songs ?? []).filter((x) => x.sung[site] !== undefined).slice(0, 6)) rows.push([`Sung here (N68)`, `${st!.legends.find((l) => l.id === s.legend)?.title ?? s.legend}${s.variant > 0 ? `, variant ${s.variant} (${s.drift})` : ""}, since day ${s.sung[site]}`]);
  const named = st?.names[`site:${site}`];
  if (named) rows.push(["Named (N68)", `${named.name}, day ${named.day}`]);
  const v = world.player.repute?.view[site];
  if (v) rows.push(["The player here (N67)", `trust ${v.trust}, fear ${v.fear}, respect ${v.respect}, liking ${v.affection}`]);
  const k = world.player.places?.[site];
  rows.push(["The player knows it (N65)", k ? (k.visited !== undefined ? `visited, last on day ${k.visited}` : `heard of on day ${k.heard?.day} (${k.heard?.from})`) : "not at all"]);
  return rows;
}
