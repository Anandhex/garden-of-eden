import type { AdminSection } from "@garden-of-eden/shared";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { dreamCounts, dreamOf, DREAM_WORDS, type DreamData } from "../game/dreams/day.js";
import { peekInspire } from "../game/legends/inspire.js";
import { rivalriesOf, rivalryCounts, type RivalryData } from "../game/rivals/day.js";
import { peekReports } from "../game/reports/model.js";
import { peekTribes } from "../game/tribes/day.js";
import { characterAt, characterWords, peekSeasons } from "../game/seasons/day.js";
import { FEAST_NAMES, nextFeast, peekFeasts, pilgrimsOnRoad } from "../game/feasts/day.js";
import { seasonOf } from "../game/weather.js";
import { FOUNDING, foundingsMade, peekFounding } from "../game/founding/day.js";
import { gangCounts, openWanted, type GangData, type WantedData } from "../game/gangs/day.js";

/**
 * A world that runs itself (N82–N90) on the admin page: the Society card's sections, a person's rows and a place's rows. Read-only: only
 * peek helpers (nothing here may fill in a missing part of the realm).
 */
type Row = [string, string, string?];

const refOf = (ctx: AdminContext, id: string | null | undefined): string | undefined => {
  if (!id) return undefined;
  if (ctx.store?.people.get(id)) return `town:${id}`;
  if (ctx.world().realm?.figures[id]) return `figure:${id}`;
  return undefined;
};
const nameOf = (ctx: AdminContext, id: string | null | undefined): string => {
  if (!id) return "nobody";
  if (id.startsWith("f:")) return ctx.world().realm?.factions[id.slice(2)]?.name ?? id;
  return ctx.store?.people.get(id)?.name ?? ctx.world().realm?.figures[id]?.name ?? id;
};
const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

/** The Society card's sections, one per phase. */
export function livenessSections(ctx: AdminContext): AdminSection[] {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!store || !realm) return [{ title: "A world that runs itself (N82–N90)", unavailable: "no realm or no database" }];
  const place = (id: string | null | undefined) => (id ? (realm.settlements[id]?.name ?? id) : "?");
  const out: AdminSection[] = [];

  // N90 rivalries
  const rc = rivalryCounts(store);
  const hot = store.records.open<RivalryData>("rivalry").sort((a, b) => b.data.heat - a.data.heat || (a.id < b.id ? -1 : 1));
  out.push({
    title: `Rivalries (N90): ${hot.length} open`,
    rows: [
      ["Open by kind", counts(rc.open)],
      ["Ended", counts(rc.ended)],
      ...hot.slice(0, 25).map((r): Row => [`${nameOf(ctx, r.a)} and ${nameOf(ctx, r.b)}`, `${place(r.site)}, ${r.data.kind}, heat ${Math.round(r.data.heat * 100)}%: ${r.data.why}${r.data.acts.length ? `; last: ${r.data.acts.at(-1)!.what} (day ${r.data.acts.at(-1)!.day})` : ""}`, refOf(ctx, r.a)]),
    ],
  });

  // N82 dreams
  const dc = dreamCounts(store);
  const dreams = store.records.list<DreamData>("dream");
  const open = dreams.filter((d) => d.status === "open");
  const ended = dreams.filter((d) => d.status !== "open").sort((a, b) => (b.ended ?? 0) - (a.ended ?? 0));
  out.push({
    title: `Dreams and daring (N82): ${open.length} dreaming`,
    rows: [
      ["Dreaming (kind, step)", counts(dc.open)],
      ["Come to an end", counts(dc.ended)],
      ...open.slice(0, 20).map((d): Row => [nameOf(ctx, d.a), `${place(d.site)}: ${d.data.kind === "found" ? DREAM_WORDS.found : `${DREAM_WORDS[d.data.kind]} ${d.data.targetName}`} (${d.data.why}); ${d.data.step}, week ${d.data.weeks}${d.data.companions.length ? `, with ${d.data.companions.map((c) => nameOf(ctx, c)).join(" and ")}` : ""}`, refOf(ctx, d.a)]),
      ...ended.slice(0, 15).map((d): Row => [nameOf(ctx, d.a), `${d.status} day ${d.ended}: ${(d.data as DreamData & { outcome?: string }).outcome ?? d.data.why}`, refOf(ctx, d.a)]),
    ],
  });

  // N89 legends that move people
  const ins = peekInspire(realm);
  if (!ins) out.push({ title: "Legends that move people (N89)", unavailable: "no legend has stirred anyone yet (LEGENDS=off or INSPIRE=off, or no songs sung)" });
  else
    out.push({
      title: `Legends that move people (N89): ${ins.relics.length} relics, ${ins.relics.filter((r) => r.found).length} found, ${Object.values(ins.inspired).reduce((a, n) => a + n, 0)} stirred`,
      rows: [
        ...ins.relics.slice(-20).map((r): Row => [r.name, `lying at ${r.placeName} since ${r.lostHow}${r.found ? `; found by ${r.found.name} on day ${r.found.day}` : `; sought by ${store.records.open<DreamData>("dream", (d) => d.data.kind === "relic" && d.data.target === r.id).length}`}`, `place:${r.site}`]),
        ...ins.last.slice(-15).reverse().map((x): Row => [x.name, `day ${x.day} at ${place(x.site)}: heard ${x.song}, means to ${x.dream}`, refOf(ctx, x.who)]),
      ],
    });
  // N85 tribes and warlords
  const tr = peekTribes(realm);
  if (!tr) out.push({ title: "Monster tribes (N85)", unavailable: "no tribe has been read from the bands yet (TRIBES=off, WILD=off, or the bands not placed)" });
  else {
    const list = Object.values(tr.list).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));
    const chiefOf = (band: string) => {
      const p = realm.packs[band];
      const f = p?.alpha ? realm.figures[p.alpha] : undefined;
      return f?.alive ? f.name : "no named chief";
    };
    const w = tr.warlord;
    out.push({
      title: `Monster tribes (N85): ${list.length} tribes${w ? `; ${w.name} is warlord` : ""}`,
      rows: [
        ...(w ? [[`Warlord: ${w.name}`, `of the ${w.people}, risen day ${w.rose} over ${w.tribes.length} tribes; marches on ${place(w.target)} on day ${w.marches}`, w.leader ? `figure:${w.leader}` : undefined] as Row] : []),
        ...tr.past.slice(-5).reverse().map((x): Row => [`Warlord (past): ${x.name}`, `rose day ${x.rose} against ${place(x.target)}; ${x.ended?.how ?? "?"} (day ${x.ended?.day ?? "?"})`]),
        ...list.slice(0, 30).map((t): Row => [t.name, `${t.people} at ${t.home}: ${t.bands.length} bands, strength ${t.strength}, hunger ${Math.round(t.hunger * 100)}%; chief ${chiefOf(t.chief)}${t.from ? `; split from ${tr.list[t.from]?.name ?? t.from}` : ""}${t.moves ? `; moved ${t.moves} times` : ""}${Object.keys(t.grudges).length ? `; hates ${Object.entries(t.grudges).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([sid]) => place(sid)).join(", ")}` : ""}`]),
        ...tr.log.slice(-12).reverse().map((x): Row => [`day ${x.day}`, x.what]),
      ],
    });
  }

  // N84 reports that can be wrong
  const rp = peekReports(realm);
  if (!rp) out.push({ title: "Reports of the wild (N84)", unavailable: "no report has reached any place yet (REPORTS=off or WILD=off)" });
  else {
    const beliefs = Object.entries(rp.at).flatMap(([site, m]) => Object.entries(m).map(([key, r]) => ({ site, key, r })));
    const truthOf = (key: string) => (key.startsWith("scare:") ? 0 : (realm.packs[key]?.count ?? 0));
    const far = beliefs.filter((b) => !b.r.corrected).sort((a, b) => Math.abs(b.r.count - truthOf(b.key)) - Math.abs(a.r.count - truthOf(a.key)) || (a.key < b.key ? -1 : 1));
    out.push({
      title: `Reports of the wild (N84): ${beliefs.length} beliefs in ${Object.keys(rp.at).length} places, ${Object.keys(rp.panic).length} in a panic`,
      rows: [
        ["Panics now", Object.entries(rp.panic).map(([sid, p]) => `${place(sid)} (believes ${p.believed}, to day ${p.until})`).join("; ") || "none"],
        ...far.slice(0, 20).map((b): Row => [place(b.site), `believes ${b.r.count} ${b.r.kind} (${b.key.startsWith("scare:") ? "a scare: nothing is there" : `truly ${truthOf(b.key)}`}), ${Math.round(b.r.sure * 100)}% sure, ${b.r.hops} tellings, from ${b.r.source.startsWith("told:") ? place(b.r.source.slice(5)) : b.r.source}, day ${b.r.day}`, `place:${b.site}`]),
        ...rp.hunts.slice(-10).reverse().map((h): Row => [`Hunt from ${place(h.site)}`, `day ${h.day}: ${h.men} men after ${h.believed} believed, ${h.truth} there; ${h.won ? "came home" : "beaten"}; cost ${h.cost}`]),
        ...rp.wrong.slice(-10).reverse().map((x): Row => [`Wrong at ${place(x.site)}`, `day ${x.day}: believed ${x.believed}, truly ${x.truth} (${x.how})`]),
      ],
    });
  }
  // N86 years with their own weather
  const sn = peekSeasons(realm);
  const day = ctx.world().day;
  const now = Object.values(realm.settlements)
    .filter((x) => !x.abandoned && !x.way)
    .map((x) => ({ x, ch: characterAt(realm, x, day) }))
    .filter((y) => y.ch !== "ordinary");
  out.push({
    title: `Years with their own weather (N86): this ${seasonOf(day)}, ${now.length} places out of the ordinary`,
    rows: [
      ["This season", Object.entries(now.reduce<Record<string, string[]>>((m, y) => ((m[characterWords(y.ch, seasonOf(day))] ??= []).push(y.x.name), m), {})).map(([w, l]) => `${w}: ${l.slice(0, 6).join(", ")}${l.length > 6 ? ` and ${l.length - 6} more` : ""}`).join("; ") || "ordinary everywhere"],
      ...(sn?.list ?? []).slice(-15).reverse().map((r): Row => [`Year ${r.year}, ${r.season}`, `${characterWords(r.character, r.season)} round ${r.places.slice(0, 4).join(", ")}: ${r.dead} died of the cold, ${r.herdLost} head of game lost, ${r.foodLost} food lost${r.remembered ? " (remembered)" : ""}`]),
    ],
  });

  // N87 feasts and pilgrimages
  const fs = peekFeasts(realm);
  const nf = nextFeast(day);
  const road = pilgrimsOnRoad(realm, day);
  out.push({
    title: `Feasts and pilgrimages (N87)${nf ? `: next ${FEAST_NAMES[nf.kind]} on day ${nf.day}` : ""}`,
    rows: [
      ["Pilgrims on the road", road.length ? road.map((p) => `${p.names.join(", ")} from ${place(p.from)} to ${place(p.to)} (${p.faithName})${p.robbed.length ? `, ${p.robbed.length} robbed` : ""}`).join("; ") : "none"],
      ...(fs?.last ?? []).filter((f) => f.how !== "full" || f.came > 0 || f.champion).slice(-20).reverse().map((f): Row => [`${FEAST_NAMES[f.kind]} at ${place(f.site)}`, `day ${f.day}: ${f.how}${f.why ? ` (${f.why})` : ""}; ${f.came} came in${f.champion ? `; ${f.champion.name} won ${f.champion.game}` : ""}; ${f.met} met, ${f.quarrels} quarrels; cost ${f.cost}`, `place:${f.site}`]),
    ],
  });
  // N83 founding parties
  const fm = foundingsMade(realm);
  const fs83 = peekFounding(realm);
  out.push({
    title: `Founding parties (N83): ${fm.length} founded`,
    rows: [
      ["This year", `${fs83?.count ?? 0} of ${FOUNDING.perYear}`],
      ["Waiting to lead", String(open.filter((d) => d.data.kind === "found" && d.data.step === "leading").length)],
      ...fm.slice().reverse().map((f): Row => [`${f.name}`, `day ${f.day}: ${f.leaderName} led ${f.went} out of ${place(f.from)} (${f.why})${realm.settlements[f.site]?.abandoned ? "; since given up" : `; now ${realm.settlements[f.site]?.population ?? 0} people`}`, `place:${f.site}`]),
    ],
  });

  // N88 gangs and the hunted
  const gc = gangCounts(store);
  const gangs = store.records.open<GangData>("gang").sort((a, b) => b.data.heat - a.data.heat || (a.id < b.id ? -1 : 1));
  const wanted = openWanted(store);
  out.push({
    title: `Gangs and the hunted (N88): ${gc.gangs} gangs, ${gc.wanted} wanted`,
    rows: [
      ["Gangs", `${gc.gangs} with ${gc.members} members`],
      ["Wanted", `${gc.wanted} now, ${gc.taken} taken, ${gc.fled} runs from the watch`],
      ...gangs.slice(0, 20).map((g): Row => [`${g.data.name} of ${place(g.site)}`, `led by ${nameOf(ctx, g.data.leader)}, ${g.data.members.length} strong, ${g.data.turf}; ${g.data.jobs} jobs, heat ${Math.round(g.data.heat * 100)}%, ${g.data.wins}/${g.data.fights} fights won${g.data.from ? `; ran here from ${place(g.data.from)}` : ""}`, refOf(ctx, g.data.leader)]),
      ...wanted.slice(0, 20).map((w): Row => [`Wanted: ${w.data.name}`, `${w.data.price} copper; at ${place(w.data.at)}, ran ${w.data.fled} time${w.data.fled === 1 ? "" : "s"}; name known in ${w.data.knownAt.length} place${w.data.knownAt.length === 1 ? "" : "s"}`, refOf(ctx, w.data.who)]),
    ],
  });

  return out;
}

/** A person's rows: their rivalries and their dream. */
export function livenessPersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const store = ctx.store;
  if (!store) return [];
  const rows: Row[] = [];
  for (const r of rivalriesOf(store, row.id)) {
    const other = r.a === row.id ? r.b : r.a;
    rows.push(["Rival (N90)", `${nameOf(ctx, other)}: ${r.data.why}; heat ${Math.round(r.data.heat * 100)}%${r.data.acts.length ? `; last: ${r.data.acts.at(-1)!.what}` : ""}`, refOf(ctx, other)]);
  }
  const d = dreamOf(store, row.id);
  const g = store.records.open<GangData>("gang").find((x) => x.data.members.includes(row.id));
  if (g) rows.push(["Gang (N88)", `${g.data.name}${g.data.leader === row.id ? ", its leader" : ""}, ${g.data.turf} of ${ctx.world().realm?.settlements[g.site ?? ""]?.name ?? g.site}`]);
  const w = store.records.get<WantedData>(`wanted:${row.id}`);
  if (w && w.ended === null) rows.push(["Wanted (N88)", `${w.data.price} copper on their head; ran ${w.data.fled} time${w.data.fled === 1 ? "" : "s"}`]);
  if (d) rows.push(["Dream (N82)", `${d.data.kind === "found" ? DREAM_WORDS.found : `${DREAM_WORDS[d.data.kind]} ${d.data.targetName}`} (${d.data.why}); ${d.data.step}, since day ${d.since}`]);
  return rows;
}

/** A place's rows: how many rivalries and dreams it holds. */
export function livenessPlaceRows(ctx: AdminContext, site: string): Row[] {
  const store = ctx.store;
  if (!store) return [];
  const rows: Row[] = [];
  const rv = store.records.openAt<RivalryData>("rivalry", site);
  if (rv.length) rows.push(["Rivalries (N90)", rv.map((r) => `${nameOf(ctx, r.a)} and ${nameOf(ctx, r.b)} (${Math.round(r.data.heat * 100)}%)`).join("; ")]);
  const dr = store.records.openAt<DreamData>("dream", site);
  if (dr.length) rows.push(["Dreamers (N82)", dr.map((d) => `${nameOf(ctx, d.a)} (${d.data.kind})`).join(", ")]);
  const gs = store.records.openAt<GangData>("gang", site);
  if (gs.length) rows.push(["Gangs (N88)", gs.map((g) => `${g.data.name} (${g.data.members.length}, ${g.data.turf})`).join("; ")]);
  const s = ctx.world().realm?.settlements[site];
  if (s?.founded?.by) rows.push(["Founded by a party (N83)", `${nameOf(ctx, s.founded.by)}, day ${s.founded.day}, ${s.founded.how}`, refOf(ctx, s.founded.by)]);
  return rows;
}
