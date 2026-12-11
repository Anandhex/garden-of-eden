import type { AdminCard, AdminCauseNode, AdminCauseTree, AdminChart, AdminMapLayer, AdminSection } from "@garden-of-eden/shared";
import { config } from "../config.js";
import { heartbeatBoard, heartbeatDefs, yearlyRates, yearOf, type BeatStatus } from "../game/chronicle/heartbeat.js";
import { chronicleKinds, chronicleLines, keptNews, newsLine, notableEvents, type ChronLine } from "../game/chronicle/log.js";
import { placeSeries } from "../game/chronicle/places.js";
import { yearReviews } from "../game/chronicle/review.js";
import type { GameEvent } from "../game/events.js";
import { deathWords, parseDeath } from "../game/people/death.js";
import { lineageOf } from "../game/people/index.js";
import { ageFrom } from "../game/people/rules.js";
import { asEventId } from "../game/stories/graph.js";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { refOfId } from "./refs.js";

/**
 * Reading the world (N92) on the admin page. Read-only: nothing here writes, and it calls only the game's read helpers (chronicle/,
 * the event log, the records). A1 the chronicle, A2 a life on one page, A3 a place's history with charts, A4 the cause tree, A5 the stuck
 * alarms and A11 the bounds card, A8 the followed feed, A9 the heat layer, A10 the years in review.
 */
type Row = [string, string, string?];

const placeName = (ctx: AdminContext, id: string | null | undefined) => (id ? (ctx.world().realm?.settlements[id]?.name ?? id) : "the realm");
const realmCard = (ref: string, kind: AdminCard["kind"], name: string, subtitle: string, day: number, sections: AdminSection[]): AdminCard => ({ ref, kind, name, subtitle, alive: true, site: null, siteName: null, doing: `day ${day}`, sections });

// ---------- A1 the daily chronicle ----------

export interface ChronicleFilter {
  kingdom?: string;
  site?: string;
  kind?: string;
  /** Days back from today (default 7, at most a year). */
  days?: number;
  minImportance?: number;
}

/** A line's link: the place it happened, else the first person in it. */
function lineRef(ctx: AdminContext, l: ChronLine): string | undefined {
  if (l.site && ctx.world().realm?.settlements[l.site]) return `place:${l.site}`;
  for (const p of l.people ?? []) {
    const r = refOfId(ctx, p);
    if (r) return r;
  }
  return undefined;
}

/** One readable feed of each day's notable happenings across the realm, a line each, filtered by kingdom, place and kind. */
export function chronicleCard(ctx: AdminContext, f: ChronicleFilter = {}): AdminCard {
  const world = ctx.world();
  const realm = world.realm;
  const day = world.day;
  const days = Math.max(1, Math.min(config.daysPerYear, Math.floor(f.days ?? 7)));
  if (!realm || !ctx.store) return realmCard("chronicle", "chronicle", "Chronicle", "N92 A1", day, [{ title: "Chronicle", unavailable: "no realm or no database" }]);
  const from = Math.max(1, day - days + 1);
  const all = chronicleLines(realm, ctx.store, { from, to: day, ...(f.kingdom ? { kingdom: f.kingdom } : {}), ...(f.site ? { site: f.site } : {}), ...(f.minImportance !== undefined ? { minImportance: f.minImportance } : {}) });
  const lines = f.kind ? all.filter((l) => l.kind === f.kind) : all;
  const byDay = new Map<number, ChronLine[]>();
  for (const l of lines) byDay.set(l.day, [...(byDay.get(l.day) ?? []), l]);
  const sections: AdminSection[] = [...byDay].map(([d, ls]) => ({
    title: `Day ${d} (year ${yearOf(d)}): ${ls.length} ${ls.length === 1 ? "happening" : "happenings"}`,
    rows: ls.slice(0, 80).map((l): Row => [`${l.kind}${l.site ? `, ${placeName(ctx, l.site)}` : ""}`, l.text, lineRef(ctx, l)]),
  }));
  if (sections.length === 0) sections.push({ title: "Nothing of note", unavailable: `nothing of note in the last ${days} days${f.kingdom || f.site || f.kind ? " with these filters" : ""}` });
  const kingdoms = Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k): [string, string] => [k.id, k.name]).sort((a, b) => (a[1] < b[1] ? -1 : 1));
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned && (!f.kingdom || s.kingdom === f.kingdom)).map((s): [string, string] => [s.id, s.name]).sort((a, b) => (a[1] < b[1] ? -1 : 1));
  return {
    ...realmCard("chronicle", "chronicle", "Chronicle", `N92 A1: the realm's notable happenings, the last ${days} days${f.kingdom ? ` in ${realm.kingdoms[f.kingdom]?.name ?? f.kingdom}` : ""}${f.site ? ` at ${placeName(ctx, f.site)}` : ""}${f.kind ? `, ${f.kind} only` : ""}${config.society.chronicle ? "" : " (CHRONICLE=off: only the realm's latest news and the event log)"}`, day, sections),
    filters: { kingdoms, places, kinds: chronicleKinds(all) },
  };
}

// ---------- A5 stuck alarms and A11 the bounds card ----------

const STATUS_WORDS: Record<BeatStatus, string> = { ok: "green", quiet: "RED: quiet", runaway: "RED: runaway", high: "amber: high", low: "amber: low", off: "grey: off", waiting: "grey: waiting", new: "grey: new" };

export function alarmsCard(ctx: AdminContext): AdminCard {
  const world = ctx.world();
  const realm = world.realm;
  const day = world.day;
  if (!realm) return realmCard("alarms", "alarms", "Stuck alarms", "N92 A5, A11", day, [{ title: "Stuck alarms", unavailable: "no realm" }]);
  if (!config.society.heartbeats) return realmCard("alarms", "alarms", "Stuck alarms", "N92 A5, A11", day, [{ title: "Stuck alarms", unavailable: "HEARTBEATS=off" }]);
  const board = heartbeatBoard(realm, day);
  const red = board.filter((b) => b.status === "quiet" || b.status === "runaway").length;
  const amber = board.filter((b) => b.status === "high" || b.status === "low").length;
  const sections: AdminSection[] = [
    {
      title: `Heartbeats (A5): ${red} red, ${amber} amber, ${board.filter((b) => b.status === "ok").length} green`,
      rows: board.map((b): Row => [`${b.label} (${b.phase})`, `${STATUS_WORDS[b.status]}: ${b.why}; ${b.window} in the last days (${b.windowYear} a year at that pace), ${b.thisYear} this year`]),
    },
  ];
  // A11: each system's yearly rates against its bounds, a column a year.
  const years = yearlyRates(realm).slice(-6);
  const defs = heartbeatDefs();
  const keys = [...new Set([...defs.map((d) => d.key), ...years.flatMap((y) => Object.keys(y.counts))])];
  const boundOf = new Map(board.map((b) => [b.key, b.bounds]));
  sections.push({
    title: `Bounds card (A11): each system's beats a year${years.length ? `, years ${years[0]!.year} to ${years.at(-1)!.year}` : ""}`,
    rows: keys.map((k): Row => {
      const def = defs.find((d) => d.key === k);
      const b = boundOf.get(k);
      const cells = years.map((y) => {
        const n = y.counts[k] ?? 0;
        const mark = b && y.year < yearOf(day - 1) ? (n > b[1] ? " (high)" : n < b[0] ? " (low)" : "") : y.year === yearOf(day - 1) ? " so far" : "";
        return `year ${y.year}: ${n}${mark}`;
      });
      return [`${def?.label ?? k}`, `${b ? `bounds ${b[0]}–${b[1]} a year${def?.perPeople ? " (for these people)" : ""}` : "no bounds (unregistered)"}; ${cells.join(", ") || "nothing counted yet"}`];
    }),
  });
  return realmCard("alarms", "alarms", "Stuck alarms", "N92 A5 and A11: each system's heartbeat, red when it went quiet or runs away, and its yearly rates against its bounds", day, sections);
}

// ---------- A10 years in review ----------

export function yearsCard(ctx: AdminContext): AdminCard {
  const day = ctx.world().day;
  if (!ctx.store) return realmCard("years", "years", "Years in review", "N92 A10", day, [{ title: "Years in review", unavailable: "no database" }]);
  const reviews = yearReviews(ctx.store).slice(0, 40);
  const sections: AdminSection[] = reviews.map((r) => ({ title: `Year ${r.year}: ${r.name}`, rows: r.lines.map((l): Row => ["", l]) }));
  if (sections.length === 0) sections.push({ title: "No year has ended yet", unavailable: config.society.chronicle ? `the first review is written on the first day of year ${yearOf(day) + 1}` : "CHRONICLE=off" });
  return realmCard("years", "years", "Years in review", "N92 A10: each kingdom's year, written on New Year's day", day, sections);
}

// ---------- A2 a life on one page ----------

/** A townsperson's life as one timeline: birth, family, jobs, homes, memories, deeds, wounds, death, each with the people in it. */
export function lifeOnOnePage(ctx: AdminContext, row: PersonRow): AdminSection {
  const store = ctx.store;
  const world = ctx.world();
  if (!store) return { title: "A life on one page", unavailable: "no database" };
  type Step = { day: number; what: string; text: string; ref?: string; order: number };
  const steps: Step[] = [];
  const kin = lineageOf(store.people, row);
  const parents = [kin.mother, kin.father].filter((p): p is PersonRow => !!p);
  steps.push({ day: row.born_day, what: "Born", text: `${row.name}${parents.length ? `, to ${parents.map((p) => p.name).join(" and ")}` : row.mother ? "" : " (one of the first people)"}${row.site ? ` (now of ${placeName(ctx, row.site)})` : ""}`, ...(parents[0] ? { ref: `town:${parents[0].id}` } : {}), order: 0 });
  for (const c of kin.children) steps.push({ day: c.born_day, what: "Child born", text: c.name, ref: `town:${c.id}`, order: 2 });
  for (const j of store.careers.history(row.id)) {
    steps.push({ day: j.from_day, what: "Took up", text: `${j.job.replace(/_/g, " ")} at ${placeName(ctx, j.site)}${j.to_day !== null ? `, until day ${j.to_day}` : ""}`, ref: `place:${j.site}`, order: 3 });
  }
  const WORDS: Partial<Record<GameEvent["kind"], string>> = { marriage: "Married", migration: "Moved", injury: "Wounded", illness: "Fell ill", birth: "Child born", death: "Died" };
  for (const e of store.eventsAbout(row.id, 120)) {
    if (e.kind === "birth" && e.target === row.id) continue;
    if (e.kind === "death" && e.actor === row.id) continue;
    if (e.kind === "birth" && kin.children.some((c) => c.id === e.target)) continue;
    const other = e.actor === row.id ? e.target : e.actor;
    const ref = other ? refOfId(ctx, other) : null;
    if (e.importance < 3 && !WORDS[e.kind]) continue;
    steps.push({ day: e.day, what: WORDS[e.kind] ?? e.kind.replace(/-/g, " "), text: e.details, ...(ref ? { ref } : {}), order: 4 });
  }
  for (const m of store.book.of(row.id).filter((m) => m.importance >= 6).slice(-15)) steps.push({ day: m.day, what: "Remembers", text: m.text, order: 5 });
  const rec = parseDeath(row.death);
  if (rec) steps.push({ day: rec.day, what: "Died", text: `${deathWords(rec)}, aged ${ageFrom(row.born_day, rec.day)}${rec.site ? ` in ${placeName(ctx, rec.site)}` : ""}${rec.killer ? `, by ${rec.killer}` : ""}`, ...(rec.site ? { ref: `place:${rec.site}` } : {}), order: 9 });
  steps.sort((a, b) => a.day - b.day || a.order - b.order || (a.text < b.text ? -1 : 1));
  const age = (d: number) => Math.max(0, ageFrom(row.born_day, d));
  return { title: `A life on one page (N92 A2): ${steps.length} steps over ${age(rec?.day ?? world.day)} years`, rows: steps.slice(0, 120).map((s): Row => [`Day ${s.day} (age ${age(s.day)}): ${s.what}`, s.text, s.ref]) };
}

/** A realm figure's life as one timeline: what the realm keeps of them, with their deeds and the realm's news of them. */
export function figureLifeOnOnePage(ctx: AdminContext, id: string): AdminSection {
  const realm = ctx.world().realm;
  const f = realm?.figures[id];
  if (!realm || !f) return { title: "A life on one page", unavailable: "no such figure" };
  const rows: Array<{ day: number; row: Row }> = [];
  if (f.life) rows.push({ day: f.life.bornOnDay, row: [`Day ${f.life.bornOnDay}`, `Born${f.parents?.length ? ` to ${f.parents.map((p) => realm.figures[p]?.name ?? p).join(" and ")}` : ""}`, f.parents?.[0] && realm.figures[f.parents[0]] ? `figure:${f.parents[0]}` : undefined] });
  for (const c of Object.values(realm.figures).filter((c) => c.parents?.includes(id))) rows.push({ day: c.life?.bornOnDay ?? 0, row: [`Day ${c.life?.bornOnDay ?? "?"}`, `Child born: ${c.name}`, `figure:${c.id}`] });
  for (const e of ctx.store?.eventsAbout(id, 80) ?? []) {
    const other = e.actor === id ? e.target : e.actor;
    rows.push({ day: e.day, row: [`Day ${e.day}: ${e.kind.replace(/-/g, " ")}`, e.details, (other && refOfId(ctx, other)) || undefined] });
  }
  for (const n of realm.news.filter((n) => n.people?.includes(id))) rows.push({ day: n.day, row: [`Day ${n.day}: ${n.kind}`, n.text, n.at ? `place:${n.at}` : undefined] });
  if (!f.alive) rows.push({ day: f.deathDay ?? 1e9, row: [`Day ${f.deathDay ?? "?"}`, `Died (${f.deathCause ?? "unknown"})`] });
  rows.sort((a, b) => a.day - b.day);
  return { title: `A life on one page (N92 A2): ${rows.length} steps`, rows: rows.slice(-120).map((r) => r.row) };
}

// ---------- A3 a place's history ----------

/** A place's years: founding, heads, its happenings of note by year, and the charts of its people, food, coin and care. */
export function placeHistory(ctx: AdminContext, site: string): { sections: AdminSection[]; charts: AdminChart[] } {
  const realm = ctx.world().realm;
  const store = ctx.store;
  const s = realm?.settlements[site];
  if (!realm || !store || !s) return { sections: [{ title: "Its history (N92 A3)", unavailable: "no realm or no database" }], charts: [] };
  const series = placeSeries(store, site);
  const rows: Row[] = [];
  rows.push(["Founded", s.founded ? `day ${s.founded.day}, ${s.founded.how}${s.founded.from ? ` from ${placeName(ctx, s.founded.from)}` : ""}` : "before the realm's records begin", s.founded?.from ? `place:${s.founded.from}` : undefined]);
  const heads: Array<[number, string | null]> = series.flatMap((y) => y.heads);
  let last: string | null | undefined;
  for (const [d, h] of heads) {
    if (h === last) continue;
    last = h;
    rows.push([`Head from day ${d}`, h ? (realm.figures[h]?.name ?? h) : "no one", h && realm.figures[h] ? `figure:${h}` : undefined]);
  }
  const sections: AdminSection[] = [{ title: `Its history (N92 A3): ${series.length} years sampled`, rows }];
  // Happenings of note at the place, by year: the kept news (disasters, wars, feasts, buildings) and the event log's notable events.
  const day = ctx.world().day;
  const from = series[0]?.days[0] ?? Math.max(1, day - config.daysPerYear);
  const kept: ChronLine[] = [];
  for (let d = from; d <= day; d++) for (const l of keptNews(store, d)) if (l.site === site && l.importance >= 4) kept.push(l);
  for (const n of realm.news) if (n.at === site && n.importance >= 4 && !kept.some((k) => k.ref === `n:${n.id}`)) kept.push(newsLine(realm, undefined, n.id)!);
  kept.push(...notableEvents(store, from, day, 6, site));
  const byYear = new Map<number, ChronLine[]>();
  for (const l of kept.sort((a, b) => a.day - b.day || (a.ref < b.ref ? -1 : 1))) byYear.set(yearOf(l.day), [...(byYear.get(yearOf(l.day)) ?? []), l]);
  for (const [y, ls] of [...byYear].sort((a, b) => b[0] - a[0]).slice(0, 12)) sections.push({ title: `Year ${y} at ${s.name}: ${ls.length} of note`, rows: ls.slice(-40).map((l): Row => [`Day ${l.day}: ${l.kind}`, l.text]) });
  const x = series.flatMap((y) => y.days);
  const flat = (k: "pop" | "food" | "coin" | "care" | "prosperity") => series.flatMap((y) => y[k]);
  const charts: AdminChart[] = x.length < 2 ? [] : [
    { title: "People", x, series: [{ name: "people", values: flat("pop") }] },
    { title: "Food and prosperity (0–100)", x, series: [{ name: "food", values: flat("food") }, { name: "prosperity", values: flat("prosperity") }] },
    { title: "Coin in its coffers", x, series: [{ name: "coin", values: flat("coin") }] },
    { title: "Care (N71, 0–100)", x, series: [{ name: "care", values: flat("care") }] },
  ];
  if (x.length < 2) sections.push({ title: "Charts", unavailable: config.society.chronicle ? "a place is sampled a dozen times a year: the charts come after two samples" : "CHRONICLE=off: places are not sampled" });
  return { sections, charts };
}

// ---------- A4 the cause tree ----------

function nodeOf(ctx: AdminContext, ref: string): Omit<AdminCauseNode, "children"> {
  const realm = ctx.world().realm;
  if (ref.startsWith("n:")) {
    const n = realm ? newsLine(realm, ctx.store ?? undefined, ref) : null;
    return { ref, day: n?.day ?? null, text: n?.text ?? "a piece of news no longer kept", kind: n?.kind ?? "news" };
  }
  const id = asEventId(ref);
  const e = ctx.store?.eventById(id) ?? ctx.world().events?.find((x) => x.id === id);
  if (e) return { ref: `e:${e.id}`, day: e.day, text: e.details, kind: e.kind };
  return { ref, day: null, text: ref.replace(/^[a-z]+:/, "").replace(/[-_]/g, " "), kind: ref.split(":")[0] ?? "ref" };
}

/** An event's chain of causes back several links, and forward to what it set off (N20 keeps the links), as two trees. */
export function causeTree(ctx: AdminContext, ref: string, depth = 4, breadth = 6): AdminCauseTree | null {
  const store = ctx.store;
  if (!store || !ref) return null;
  const realm = ctx.world().realm;
  const back = (r: string): string[] => {
    const own = store.causesOf(asEventId(r));
    const fromNews = r.startsWith("n:") ? (realm?.news.find((n) => `n:${n.id}` === r)?.causedBy ?? []) : [];
    return [...new Set([...own, ...fromNews])].map((c) => (/^[a-z]+:/.test(c) ? c : `e:${c}`));
  };
  const fwd = (r: string): string[] => [...new Set([...store.effectsOf(r), ...store.effectsOf(asEventId(r)), ...(r.startsWith("e:") ? [] : store.effectsOf(`e:${r}`))])].map((c) => (/^[a-z]+:/.test(c) ? c : `e:${c}`));
  const grow = (r: string, next: (r: string) => string[], d: number, seen: Set<string>): AdminCauseNode => {
    const node: AdminCauseNode = { ...nodeOf(ctx, r), children: [] };
    if (d <= 0) return node;
    for (const c of next(r).sort().slice(0, breadth)) {
      if (seen.has(c)) continue;
      seen.add(c);
      node.children.push(grow(c, next, d - 1, seen));
    }
    return node;
  };
  const start = /^[a-z]+:/.test(ref) ? ref : `e:${ref}`;
  return { ref: start, back: grow(start, back, depth, new Set([start])), forward: grow(start, fwd, depth, new Set([start])) };
}

// ---------- A8 follow a person, family or place ----------

/** Every happening about the pinned people (and their nearest family) and places, in one feed, newest first. */
export function followedCard(ctx: AdminContext, refs: string[]): AdminCard {
  const world = ctx.world();
  const realm = world.realm;
  const store = ctx.store;
  const day = world.day;
  if (!realm || !store) return realmCard("followed", "followed", "Followed", "N92 A8", day, [{ title: "Followed", unavailable: "no realm or no database" }]);
  const since = Math.max(1, day - 2 * config.daysPerYear);
  type Item = { day: number; who: string; text: string; ref?: string; key: string };
  const items: Item[] = [];
  const seen = new Set<string>();
  const add = (i: Item) => {
    if (seen.has(i.key) || i.day < since) return;
    seen.add(i.key);
    items.push(i);
  };
  const fromEvent = (who: string, e: GameEvent, self: string) => {
    const other = e.actor === self ? e.target : e.actor;
    add({ day: e.day, who, text: e.details, key: `e:${e.id}`, ...((other && refOfId(ctx, other)) ? { ref: refOfId(ctx, other)! } : {}) });
  };
  const followed: string[] = [];
  for (const ref of refs.slice(0, 20)) {
    if (ref.startsWith("town:")) {
      const row = store.people.get(ref.slice(5));
      if (!row) continue;
      followed.push(row.name);
      for (const e of store.eventsAbout(row.id, 40)) fromEvent(row.name, e, row.id);
      const kin = lineageOf(store.people, row);
      for (const k of [kin.mother, kin.father, kin.spouse, ...kin.children].filter((p): p is PersonRow => !!p).slice(0, 10))
        for (const e of store.eventsAbout(k.id, 8)) fromEvent(`${row.name}'s family (${k.name})`, e, k.id);
    } else if (ref.startsWith("figure:")) {
      const id = ref.slice(7);
      const f = realm.figures[id];
      if (!f) continue;
      followed.push(f.name);
      for (const e of store.eventsAbout(id, 40)) fromEvent(f.name, e, id);
      for (const c of [...(f.parents ?? []), ...Object.values(realm.figures).filter((x) => x.parents?.includes(id)).map((x) => x.id)].slice(0, 8))
        for (const e of store.eventsAbout(c, 6)) fromEvent(`${f.name}'s family (${realm.figures[c]?.name ?? c})`, e, c);
      for (let d = day; d >= Math.max(since, day - config.daysPerYear); d--) for (const l of keptNews(store, d)) if (l.people?.includes(id)) add({ day: l.day, who: f.name, text: l.text, key: l.ref, ...(l.site ? { ref: `place:${l.site}` } : {}) });
      for (const n of realm.news) if (n.people?.includes(id)) add({ day: n.day, who: f.name, text: n.text, key: `n:${n.id}`, ...(n.at ? { ref: `place:${n.at}` } : {}) });
    } else if (ref.startsWith("place:")) {
      const site = ref.slice(6);
      const s = realm.settlements[site];
      if (!s) continue;
      followed.push(s.name);
      for (const l of chronicleLines(realm, store, { from: Math.max(since, day - config.daysPerYear / 2), to: day, site, minImportance: 4, limit: 60 })) add({ day: l.day, who: s.name, text: l.text, key: l.ref, ...(lineRef(ctx, l) ? { ref: lineRef(ctx, l)! } : {}) });
    }
  }
  items.sort((a, b) => b.day - a.day || (a.key < b.key ? 1 : -1));
  const byDay = new Map<number, Item[]>();
  for (const i of items.slice(0, 300)) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);
  const sections: AdminSection[] = [...byDay].map(([d, is]) => ({ title: `Day ${d}`, rows: is.map((i): Row => [i.who, i.text, i.ref]) }));
  if (sections.length === 0) sections.push({ title: "Nothing yet", unavailable: refs.length ? "nothing has happened to them lately" : "pin a person, a family's member or a place (its card's Pin button) to follow it here" });
  return realmCard("followed", "followed", "Followed", `N92 A8: every happening about ${followed.length ? followed.join(", ") : "what you pin"} (people with their nearest family), newest first`, day, sections);
}

// ---------- A9 liveness by place ----------

/** Days the heat layer looks back over (a month of a 48-day year is too short to read: a quarter, at least a week). */
export const heatDays = (): number => Math.max(7, Math.round(config.daysPerYear / 4));

const heatCache = new WeakMap<object, { key: string; heat: NonNullable<AdminMapLayer["heat"]> }>();

/** How many different kinds of thing happened at each place lately (events and the realm's news), for the map's heat layer. */
export function heatLayer(ctx: AdminContext): NonNullable<AdminMapLayer["heat"]> {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm) return [];
  const day = ctx.world().day;
  const key = `${day}:${realm.news.length}:${realm.news.at(-1)?.id ?? ""}:${Object.keys(realm.settlements).length}`;
  const hit = heatCache.get(realm);
  if (hit?.key === key) return hit.heat;
  const from = day - heatDays();
  const kinds = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  const note = (site: string, kind: string, n: number) => {
    let s = kinds.get(site);
    if (!s) kinds.set(site, (s = new Set()));
    s.add(kind);
    counts.set(site, (counts.get(site) ?? 0) + n);
  };
  if (store) for (const r of store.sql("SELECT site, kind, COUNT(*) AS n FROM events WHERE day > ? AND site IS NOT NULL GROUP BY site, kind").all(from) as Array<{ site: string; kind: string; n: number }>) note(r.site, r.kind, Number(r.n));
  for (const n of realm.news) if (n.at && n.day > from) note(n.at, `news:${n.kind}`, 1);
  const heat = Object.values(realm.settlements)
    .filter((s) => !s.abandoned)
    .map((s) => ({ site: s.id, x: s.pos.x, y: s.pos.y, kinds: kinds.get(s.id)?.size ?? 0, events: counts.get(s.id) ?? 0 }));
  heatCache.set(realm, { key, heat });
  return heat;
}
