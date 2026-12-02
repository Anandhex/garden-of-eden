import type { AdminSection } from "@garden-of-eden/shared";
import { chronicleOf } from "../game/legends/chronicle.js";
import { peekLegends } from "../game/legends/model.js";
import { businessesOf, kindOf, peekLife } from "../game/life/model.js";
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
    const fromStories = st.legends.filter((l) => l.story);
    if (fromStories.length > 0) out.push({ title: `Legends from stories (N68): ${fromStories.length}`, rows: fromStories.slice(-10).reverse().map((l): Row => [l.title, `from story ${l.story}, weight ${l.weight}${l.faded !== undefined ? `; faded day ${l.faded}` : ""}`, l.facts.place ? `place:${l.facts.place}` : undefined]) });
    const mons = Object.entries(st.monuments ?? {});
    if (mons.length > 0) out.push({ title: "Monuments (N68)", rows: mons.map(([lid, m]): Row => [st.legends.find((l) => l.id === lid)?.title ?? lid, `at ${placeOf(ctx, m.site)}, day ${m.day}, paid by ${m.by.startsWith("k:") ? (realm.kingdoms[m.by.slice(2)]?.name ?? m.by) : placeOf(ctx, m.by.slice(2))} (${formatMoney(m.cost)})`, `place:${m.site}`]) });
    if ((st.tours ?? []).length > 0) out.push({ title: "Bards on the road (N68)", rows: [...st.tours!].reverse().slice(0, 8).map((t): Row => [t.name, `from ${placeOf(ctx, t.from)} to ${placeOf(ctx, t.to)} on day ${t.day}, with ${t.songs.length} song${t.songs.length === 1 ? "" : "s"}`, refOf(ctx, t.who)]) });
    const faded = st.legends.filter((l) => l.faded !== undefined);
    if (faded.length > 0) out.push({ title: `Faded legends (N68): ${faded.length}`, rows: faded.slice(-8).map((l): Row => [l.title, `forgotten on day ${l.faded}, weight ${l.weight}`]) });
    const worded = st.songs.filter((x) => x.worded === "model").length;
    if (worded > 0) out.push({ title: "Songs the model worded (N68)", rows: [["Worded", `${worded} of ${st.songs.length}`]] });
    const ch = chronicleOf(realm, "truth", undefined, config.daysPerYear);
    out.push({ title: "The chronicle, the truth (N68)", rows: ch.slice(-20).map((l): Row => [`Year ${l.year}${l.era ? `, ${l.era}` : ""}`, `${l.title}: ${l.text}`]) });
  }
  const p = world.player;
  const life = peekLife(p);
  if (life && (life.holdings.length > 0 || life.business || (life.others ?? []).length > 0 || (life.given ?? []).length > 0)) {
    const rows: Row[] = life.holdings.map((h) => [h.kind === "house" ? "House" : h.kind === "land" ? "Field lot" : h.kind === "shop" ? "Shop" : "Workshop lot", `${placeOf(ctx, h.site)}${h.building !== null ? `, building ${h.building}` : ""}: ${h.how} since day ${h.since}, ${formatMoney(h.price)}${h.how === "rented" ? ` a week, paid to day ${h.paidTo}${h.warned !== undefined ? `, warned day ${h.warned}` : ""}` : ""}`, `place:${h.site}`]);
    for (const bz of businessesOf(life)) {
      const kind = kindOf(bz);
      rows.push([kind === "workshop" ? "Workshop" : kind === "farm" ? "Farm" : "Shop", `${kind === "workshop" ? `${bz.trade}'s ` : ""}at ${placeOf(ctx, bz.site)} since day ${bz.since}: takings ${formatMoney(bz.totals.takings)}, wages ${formatMoney(bz.totals.wages)}, tax ${formatMoney(bz.totals.tax)}, skimmed ${formatMoney(bz.totals.short)}; ${bz.stock ?? 0} lots in stock`, `place:${bz.site}`]);
      for (const e of bz.employees) rows.push([`  ${e.name}`, `${e.talker ? "the player's child, " : ""}${e.role}, ${formatMoney(e.wage)} a day, loyalty ${e.loyalty}, owed ${e.owed} days, skimmed ${formatMoney(e.stolen)}`, refOf(ctx, e.id)]);
      for (const l of bz.ledger.slice(-5)) rows.push([`  Day ${l.day}${l.away ? " (away)" : ""}`, `made ${l.made}, sold ${l.sold} for ${formatMoney(l.takings)}; raw stock ${formatMoney(l.inputs ?? 0)}; wages ${formatMoney(l.wages)}; tax ${formatMoney(l.tax)}${l.short ? `; short ${formatMoney(l.short)}` : ""}; ${l.stock ?? 0} unsold`]);
    }
    for (const g of life.given ?? []) rows.push(["Handed on", `day ${g.day}: ${g.what.join(", ")} to ${g.name} (${g.by === "will" ? "by the will" : "by the law"})`, refOf(ctx, g.to)]);
    if (life.will) rows.push(["Will", `names ${life.will.name} (day ${life.will.day})`, refOf(ctx, life.will.heir)]);
    out.push({ title: "The player's life (N66)", rows });
  }
  const r = p.repute;
  if (r) {
    const views = Object.entries(r.view).sort((a, b) => Math.abs(b[1].trust) + b[1].fear - (Math.abs(a[1].trust) + a[1].fear));
    if (views.length > 0) out.push({ title: `The player's name by place (N67): ${views.length} places have word of them`, rows: views.slice(0, 20).map(([site, v]): Row => [placeOf(ctx, site), `trust ${v.trust}, fear ${v.fear}, respect ${v.respect}, liking ${v.affection}${r.at[site] ? " (deeds done here)" : " (word from elsewhere)"}${axesWords(v) ? `: ${axesWords(v)}` : ""}`, `place:${site}`]) });
    if (r.seekers.length > 0) out.push({ title: `Seeking the player (N67): ${r.seekers.filter((s) => s.status === "travelling").length} on the way`, rows: [...r.seekers].reverse().slice(0, 15).map((s): Row => [s.name, `${s.why} for ${s.deed}, from ${placeOf(ctx, s.from)} on day ${s.day}; ${s.status === "travelling" ? `bound for ${placeOf(ctx, s.to)} (where they think the player is), now at ${placeOf(ctx, s.at ?? s.from)}${s.route ? ` on the road ${s.route.map((x) => placeOf(ctx, x)).join(" → ")}` : ""}, due day ${s.due}, try ${s.tries + 1}` : `${s.status} on day ${s.ended}${s.reward ? `, gave ${formatMoney(s.reward)}` : ""}`}`, refOf(ctx, s.who)]) });
    const fs = Object.entries(r.factions ?? {});
    const ks = Object.entries(r.kingdoms ?? {});
    if (fs.length + ks.length > 0) out.push({ title: "The player's name with factions and crowns (N67)", rows: [...fs.map(([id, v]): Row => [realm.factions[id]?.name ?? id, `trust ${v.trust}, fear ${v.fear}, respect ${v.respect}, liking ${v.affection}${axesWords(v) ? `: ${axesWords(v)}` : ""}`]), ...ks.map(([id, v]): Row => [realm.kingdoms[id]?.name ?? id, `trust ${v.trust}, fear ${v.fear}, respect ${v.respect}, liking ${v.affection}${axesWords(v) ? `: ${axesWords(v)}` : ""}`])] });
    const bs = Object.entries(r.bounties ?? {});
    if (bs.length > 0) out.push({ title: "Bounties on the player (N67)", rows: bs.map(([site, b]): Row => [placeOf(ctx, site), `${formatMoney(b.reward)} since day ${b.day}${b.cleared !== undefined ? `, lifted day ${b.cleared}` : ""}; posted on ${b.jobs.length} board${b.jobs.length === 1 ? "" : "s"}`, `place:${site}`]) });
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
        ["Wars heard of", `${Object.keys(p.warsHeard ?? {}).length} (${Object.values(p.warsHeard ?? {}).filter((w) => w.ended !== undefined).length} heard to be over), of ${realm.wars.length}`],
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
  if (k?.told) rows.push(["Last heard of its crown and wars (N65)", `day ${k.told.day}: ${k.told.kingdom !== undefined ? (k.told.kingdom ? (realm.kingdoms[k.told.kingdom]?.name ?? k.told.kingdom) : "no crown") : "crown not told"}, ${k.told.war === undefined ? "war not told" : k.told.war ? "at war" : "at peace"}`]);
  if (k?.seen?.prices) rows.push(["Prices the player saw (N65)", `day ${k.seen.day}: ${Object.entries(k.seen.prices).map(([n, c]) => `${n} ${c}c`).join(", ")}`]);
  const mon = Object.entries(st?.monuments ?? {}).find(([, m]) => m.site === site);
  if (mon) rows.push(["Monument (N68)", `to ${st!.legends.find((l) => l.id === mon[0])?.title ?? mon[0]}, day ${mon[1].day}`]);
  return rows;
}
