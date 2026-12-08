import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { neighbours } from "../realm/generate.js";
import { sink } from "../realm/ledger.js";
import { stories } from "../stories/detect.js";
import { siteMap } from "../../web/sites.js";
import type { Realm, RealmNews } from "../realm/types.js";
import { legendId, legendsOf, type Era, type Facts, type Legend, type LegendKind, type LegendsState, type Song } from "./model.js";

/**
 * The realm remembers (N68 steps 1–5), a day at a time, in code and with the realm's own dice (hashed by id, so nothing else's rolls move):
 *
 * 1. **Legends** from the day's biggest news: importance 8 or more, or a revolt of 7 or more. More news of the same kind at the same place
 *    within a season grows the legend instead of making a new one (a dragon that burns the same town again).
 * 2. **Songs:** within a season of a legend, the innkeeper of the biggest inn town at or next to the place makes a song of it (a tale for
 *    a death or a plague), from the facts, in template words. It is sung at that inn.
 * 3. **Spreading and drift:** a song sung at a place is taken up at the next places along the roads, less as it ages; each time it is taken
 *    up it may drift (more dead, a better-known place, a better-known name), which makes a variant song. The legend keeps the truth.
 * 4. **Eras:** at most one a year, named by the biggest legend past `ERA_AT` that has none.
 * 5. **Names:** a legend with many dead at a place names a feature of it ("the Burnt Quarter").
 */
export const LEGENDS = {
  /** News this important makes a legend; revolts from REVOLT_AT. */
  at: 8,
  revoltAt: 7,
  /** Grown by further news of the same kind at the same place within this many days. */
  mergeDays: 48,
  /** A song a day's chance: base, and per point of weight. */
  songBase: 0.12,
  songPerWeight: 0.01,
  /** Taking up a song at a road neighbour, per day, while the song is new; halved every `halfLife` days of its age. */
  spread: 0.12,
  halfLife: 16,
  /** A place stops singing a song this long after it took it up. */
  sungFor: 60,
  /** A taken-up song drifts (a variant) this often; variants go no deeper than `maxVariant`, and a legend has at most `maxSongs`. */
  drift: 0.35,
  maxVariant: 3,
  maxSongs: 8,
  /** An era is named past this weight, at most one every `eraGap` days. */
  eraAt: 18,
  /** Places sung that count to a legend's weight. */
  placesCount: 10,
  /** Dead at a place that name a feature of it. */
  nameDead: 8,
  /** An N20 story this well scored (and closed) becomes a legend. */
  storyAt: 24,
  /** A legend this heavy gets a monument from its crown, at most one every `monumentGap` days in the realm. */
  monumentAt: 20,
  monumentGap: 24,
  /** Once a year an unsung legend older than a year loses this share of its weight; under `at` and two years old, it fades. */
  fade: 0.2,
  /** A bard takes their place's songs on the road every this many days. */
  tourEvery: 14,
} as const;

const KIND_OF: Record<string, LegendKind> = { revolt: "revolt", breakaway: "revolt", uprising: "revolt", dragon: "dragon", war: "war", peace: "war", siege: "war", politics: "crown", crown: "crown", death: "hero", fallen: "fall", outbreak: "plague", plague: "plague", epidemic: "plague", fire: "disaster", flood: "disaster", drought: "disaster", collapse: "disaster" };

const VERB: Record<LegendKind, string> = { revolt: "rose against", dragon: "burned", war: "made war on", crown: "took the crown of", fall: "brought down", hero: "fell at", plague: "was struck down in", disaster: "was laid waste in", deed: "was done at" };

const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);

/** The facts of a piece of news, in code: who, what, where, how many dead, how it ended. */
export function factsOf(realm: Realm, n: RealmNews): Facts {
  const kind = KIND_OF[n.kind] ?? "deed";
  const fig = (n.people ?? []).map((id) => realm.figures[id]).find((f) => !!f);
  const place = n.at && realm.settlements[n.at] ? n.at : null;
  const placeName = place ? realm.settlements[place]!.name : null;
  const named = (n.names ?? []).filter((x) => x !== placeName);
  const dead = Number(/(\d+) (?:died|dead|were killed|lay dead|fell)/.exec(n.text)?.[1] ?? 0);
  const outcome =
    kind === "revolt"
      ? /\b(won|held|broken away|threw|free)\b/i.test(n.text)
        ? "the people won"
        : /\b(put down|crushed|failed|hanged)\b/i.test(n.text)
          ? "it was put down"
          : null
      : kind === "dragon" && dead > 0
        ? "the town burned"
        : null;
  return { actor: fig?.name ?? named[0] ?? null, deed: n.text, target: kind === "revolt" ? (named.find((x) => x !== fig?.name) ?? null) : (named[1] ?? null), place, placeName, dead, outcome };
}

/** A legend's title, in template words. */
export function titleOf(kind: LegendKind, f: Facts, n?: Pick<RealmNews, "names" | "kind">): string {
  const at = f.placeName ?? "the realm";
  switch (kind) {
    case "revolt":
      return `the ${at} Revolt`;
    case "dragon":
      return `${f.actor ?? "the dragon"}'s burning of ${at}`;
    case "war":
      return n?.names && n.names.length >= 2 ? `the war of ${n.names[0]} and ${n.names[1]}` : `the war at ${at}`;
    case "crown":
      return `the crowning at ${at}`;
    case "hero":
      return `the death of ${f.actor ?? "a great one"}`;
    case "fall":
      return `the fall of ${at}`;
    case "plague":
      return `the ${at} sickness`;
    case "disaster":
      return `the ruin of ${at}`;
    default:
      return `what happened at ${at}`;
  }
}

/** An era's name for a legend (N68 decision 4: from templates). */
export function eraName(l: Legend): string {
  const at = l.facts.placeName ?? "the Realm";
  switch (l.kind) {
    case "revolt":
      return `the ${at} Revolt`;
    case "dragon":
      return `the Years of ${l.facts.actor ?? "the Dragon"}`;
    case "war":
      return `the ${at} War`;
    case "crown":
      return `the Founding of ${l.facts.target ?? at}`;
    case "hero":
      return `the Age of ${l.facts.actor ?? at}`;
    case "fall":
      return `the Fall of ${at}`;
    case "plague":
      return `the ${at} Plague`;
    case "disaster":
      return `the Ruin of ${at}`;
    default:
      return `the Days of ${at}`;
  }
}

/** A song's words from facts (the template ballad; the model's `song` kind may word it later). */
export function songText(l: Pick<Legend, "kind" | "title">, f: Facts, form: Song["form"]): string {
  const who = f.actor ?? (l.kind === "revolt" ? "the common folk" : "they");
  const where = f.placeName ?? "the realm";
  const what = l.kind === "revolt" || l.kind === "war" || l.kind === "dragon" || l.kind === "crown" || l.kind === "fall" ? `${who} ${VERB[l.kind]} ${l.kind === "revolt" || l.kind === "war" ? (f.target ?? where) : where}` : `${who} ${VERB[l.kind]} ${where}`;
  const dead = f.dead > 0 ? `${f.dead} lay dead by nightfall` : "and none who saw it will forget";
  const end = f.outcome ? `, and ${f.outcome}` : "";
  if (form === "tale") return `They tell how ${what}; ${dead}${end}.`;
  return `Come hear of ${cap(l.title)}: how ${what}, ${dead}${end}. Raise a cup to ${where}!`;
}

/** Big enough to be a legend? */
const isLegendary = (n: RealmNews) => n.importance >= LEGENDS.at || ((KIND_OF[n.kind] ?? "") === "revolt" && n.importance >= LEGENDS.revoltAt);

/** Step 1: the day's big news made into legends, or grown into the ones they belong to. */
export function legendsFromNews(realm: Realm, st: LegendsState, day: number): Legend[] {
  const made: Legend[] = [];
  for (const n of realm.news) {
    if (n.day < st.scanned || n.day > day || !isLegendary(n)) continue;
    const ref = `n:${n.id}`;
    if (st.legends.some((l) => l.refs.includes(ref))) continue;
    const kind = KIND_OF[n.kind] ?? "deed";
    const facts = factsOf(realm, n);
    const same = st.legends.find((l) => l.kind === kind && l.facts.place === facts.place && facts.place !== null && n.day - l.last <= LEGENDS.mergeDays);
    if (same) {
      same.refs.push(ref);
      same.last = n.day;
      same.base += Math.ceil(n.importance / 2);
      same.weight = Math.max(same.weight, same.base);
      same.facts.dead += facts.dead;
      if (facts.outcome) same.facts.outcome = facts.outcome;
      continue;
    }
    const l: Legend = { id: legendId(st, "lg"), kind, title: titleOf(kind, facts, n), facts, refs: [ref], people: [...(n.people ?? [])], day: n.day, last: n.day, base: n.importance, weight: n.importance };
    st.legends.push(l);
    made.push(l);
  }
  st.scanned = day + 1;
  return made;
}

/** The inn town at or next to a place that would make the song (the biggest with an inn), and its innkeeper. */
function bardFor(realm: Realm, store: WorldStore | undefined, place: string): { site: string; by: string; name: string } | null {
  const s = realm.settlements[place];
  if (!s) return null;
  const towns = [s, ...neighbours(realm, place)].filter((x) => !x.abandoned && (x.buildings.inn ?? 0) > 0).sort((a, b) => b.population - a.population || a.id.localeCompare(b.id));
  for (const t of towns) {
    if (store) {
      const keeper = (store.people.loadSite(t.id, "full") as PersonRow[]).filter((r) => r.death === null && r.job === "innkeeper" && !r.away).sort((a, b) => a.id.localeCompare(b.id))[0];
      if (keeper) return { site: t.id, by: keeper.id, name: keeper.name };
    }
    // Without the people's rows (a bare realm): a figure of the place who tells tales, never someone made up.
    const teller = Object.values(realm.figures).filter((f) => f.alive && f.home === t.id && !f.away && f.role !== "beast").sort((a, b) => b.renown - a.renown || a.id.localeCompare(b.id))[0];
    if (teller) return { site: t.id, by: teller.id, name: teller.name };
  }
  return null;
}

/** Step 2: legends without a song get one, by chance a day, within a season. */
export function composeSongs(realm: Realm, st: LegendsState, day: number, store?: WorldStore): Song[] {
  const season = Math.max(4, Math.floor(config.daysPerYear / 4));
  const out: Song[] = [];
  for (const l of st.legends) {
    if (day - l.day > season || st.songs.some((s) => s.legend === l.id) || !l.facts.place) continue;
    if (unitFor(realm.seed, "legend-song", l.id, day) >= LEGENDS.songBase + LEGENDS.songPerWeight * l.weight) continue;
    const bard = bardFor(realm, store, l.facts.place);
    if (!bard) continue;
    const form: Song["form"] = l.kind === "hero" || l.kind === "plague" ? "tale" : "song";
    const s: Song = { id: legendId(st, "sg"), legend: l.id, form, by: bard.by, byName: bard.name, site: bard.site, made: day, variant: 0, facts: { ...l.facts }, text: songText(l, l.facts, form), sung: { [bard.site]: day } };
    st.songs.push(s);
    out.push(s);
  }
  return out;
}

/** How a retelling drifts one fact (N68 decision 3): more dead, a better-known place, or a better-known name. */
function drifted(realm: Realm, f: Facts, roll: number, site: string): { facts: Facts; drift: string } | null {
  const pick = Math.floor(roll * 3);
  if (pick === 0 || !f.place) {
    const dead = f.dead > 0 ? f.dead + Math.max(1, Math.round(f.dead / 2)) : 3;
    return { facts: { ...f, dead }, drift: `${f.dead} dead became ${dead}` };
  }
  if (pick === 1) {
    const bigger = [realm.settlements[f.place]!, ...neighbours(realm, f.place)].filter((x) => !!x).sort((a, b) => b.population - a.population || a.id.localeCompare(b.id))[0];
    if (bigger && bigger.id !== f.place) return { facts: { ...f, place: bigger.id, placeName: bigger.name }, drift: `${f.placeName} became ${bigger.name}` };
    return null;
  }
  const lord = realm.settlements[site]?.leader ? realm.figures[realm.settlements[site]!.leader!] : undefined;
  if (lord && lord.name !== f.actor && f.actor) return { facts: { ...f, actor: lord.name }, drift: `${f.actor} became ${lord.name}` };
  return null;
}

/** Step 3: songs taken up along the roads, drifting as they go; places that have sung a song long enough stop. */
export function spreadSongs(realm: Realm, st: LegendsState, day: number): number {
  let moved = 0;
  for (const s of [...st.songs]) {
    const l = st.legends.find((x) => x.id === s.legend);
    for (const [site, since] of Object.entries(s.sung)) if (day - since > LEGENDS.sungFor) delete s.sung[site];
    const age = day - s.made;
    const chance = LEGENDS.spread * Math.pow(0.5, age / LEGENDS.halfLife);
    if (chance < 0.005) continue;
    for (const site of Object.keys(s.sung).sort()) {
      if (s.sung[site]! >= day) continue;
      for (const nb of neighbours(realm, site)) {
        if (nb.abandoned || s.sung[nb.id] !== undefined || st.songs.some((x) => x.legend === s.legend && x.sung[nb.id] !== undefined)) continue;
        if (unitFor(realm.seed, "song-spread", s.id, nb.id, day) >= chance) continue;
        moved++;
        const legendSongs = st.songs.filter((x) => x.legend === s.legend).length;
        const d = s.variant < LEGENDS.maxVariant && legendSongs < LEGENDS.maxSongs && unitFor(realm.seed, "song-drift", s.id, nb.id, day) < LEGENDS.drift ? drifted(realm, s.facts, unitFor(realm.seed, "song-drift-kind", s.id, nb.id, day), nb.id) : null;
        if (d && l) {
          const v: Song = { id: legendId(st, "sg"), legend: s.legend, form: s.form, by: s.by, byName: s.byName, site: nb.id, made: day, variant: s.variant + 1, parent: s.id, facts: d.facts, drift: d.drift, text: songText(l, d.facts, s.form), sung: { [nb.id]: day } };
          st.songs.push(v);
        } else s.sung[nb.id] = day;
      }
    }
  }
  // A legend weighs as much as its news and the places that sing it (up to a few).
  for (const l of st.legends) {
    const places = new Set(st.songs.filter((s) => s.legend === l.id).flatMap((s) => Object.keys(s.sung)));
    l.weight = Math.max(l.weight, l.base + Math.min(LEGENDS.placesCount, places.size));
  }
  return moved;
}

/** Step 4: at most one era a year, named by the biggest legend past ERA_AT; an era ends a year after its legend last grew. */
export function nameEras(realm: Realm, st: LegendsState, day: number): Era | null {
  for (const e of st.eras) {
    if (e.end !== undefined) continue;
    const last = Math.max(...e.legends.map((id) => st.legends.find((l) => l.id === id)?.last ?? e.start));
    if (day - last > config.daysPerYear) e.end = day;
  }
  // A year between namings, counted from the day the last era was named: an era starts on its legend's day, which can be
  // years back, so counting from `start` let a new era be named every day that an old legend was the biggest unnamed one.
  const latest = st.eras.reduce((m, e) => Math.max(m, e.named ?? e.start), -Infinity);
  if (day - latest < config.daysPerYear) return null;
  const best = st.legends.filter((l) => !l.era && l.faded === undefined && l.weight >= LEGENDS.eraAt).sort((a, b) => b.weight - a.weight || a.day - b.day)[0];
  if (!best) return null;
  const era: Era = { id: legendId(st, "er"), name: eraName(best), start: best.day, named: day, legends: [best.id], kind: best.kind };
  best.era = era.id;
  st.eras.push(era);
  return era;
}

const FEATURE: Partial<Record<LegendKind, (l: Legend) => string>> = {
  dragon: () => "the Burnt Quarter",
  disaster: () => "the Burnt Quarter",
  war: () => "the Widows' Field",
  revolt: () => "the Rebels' Square",
  plague: () => "the Weeping Lane",
  fall: () => "the Ashen Gate",
  hero: (l) => `${l.facts.actor ?? "the Hero"}'s Rest`,
};

/** Step 5: a legend with many dead at a place names a feature of it (the first to do so keeps it). */
export function nameFeatures(st: LegendsState, day: number): number {
  let n = 0;
  for (const l of st.legends) {
    if (!l.facts.place || l.facts.dead < LEGENDS.nameDead) continue;
    const key = `site:${l.facts.place}`;
    if (st.names[key]) continue;
    const f = FEATURE[l.kind];
    if (!f) continue;
    st.names[key] = { name: f(l), day, legend: l.id };
    n++;
  }
  return n;
}

/** A story's title as a legend's: "The quarrel between A and B: an insult, …" → "the quarrel between A and B". */
const storyTitle = (t: string): string => {
  const head = t.split(":")[0]!.replace(/\.$/, "").trim();
  return head ? head.charAt(0).toLowerCase() + head.slice(1) : "an old story";
};

/** Step 1 (stories): the best of N20's stories, once they have ended, become legends too (decision 1). */
export function legendsFromStories(realm: Realm, st: LegendsState, store: WorldStore | undefined): Legend[] {
  if (!store) return [];
  const seen = new Set(st.stories ?? []);
  const made: Legend[] = [];
  for (const story of stories(store, 20)) {
    if (story.score < LEGENDS.storyAt || story.open || seen.has(story.id)) continue;
    seen.add(story.id);
    const nameOf = (id: string) => store.people.get(id)?.name ?? realm.figures[id]?.name ?? null;
    const actor = story.people.filter((x) => x !== "player").map(nameOf).find((x) => !!x) ?? null;
    const place = story.places.find((x) => !!realm.settlements[x]) ?? null;
    const kind: LegendKind = story.deaths > 0 ? "hero" : "deed";
    const facts: Facts = { actor, deed: story.summary, target: story.people.filter((x) => x !== "player").map(nameOf).filter((x) => !!x && x !== actor)[0] ?? null, place, placeName: place ? realm.settlements[place]!.name : null, dead: story.deaths, outcome: null };
    const weight = Math.round(story.score / 2);
    const l: Legend = { id: legendId(st, "lg"), kind, title: storyTitle(story.title), facts, refs: story.refs.slice(0, 6).map((r) => `e:${r}`), people: story.people.filter((x) => !!realm.figures[x]), day: story.lastDay, last: story.lastDay, base: weight, weight, story: story.id };
    st.legends.push(l);
    made.push(l);
  }
  st.stories = [...seen].slice(-200);
  return made;
}

/** Step 5 (monuments): a legend heavy enough gets a stone at its place, paid for by its crown's seat (decision 6). */
export function raiseMonuments(realm: Realm, st: LegendsState, day: number, store?: WorldStore): string[] {
  if (!store) return [];
  const mons = (st.monuments ??= {});
  const last = Object.values(mons).reduce((m, x) => Math.max(m, x.day), -Infinity);
  if (day - last < LEGENDS.monumentGap) return [];
  const l = st.legends.filter((x) => !x.faded && !mons[x.id] && x.weight >= LEGENDS.monumentAt && x.facts.place && ["hero", "war", "revolt", "dragon", "fall"].includes(x.kind)).sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))[0];
  if (!l) return [];
  const s = realm.settlements[l.facts.place!];
  if (!s || s.abandoned || s.way) return [];
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const seat = k ? realm.settlements[k.capital] : s;
  if (!seat) return [];
  const cost = Math.min(300, Math.floor(seat.treasury * 0.1));
  if (cost < 20) return [];
  const m = siteMap(s, "village", realm);
  const z = m.zones.find((x) => x.id === "square") ?? m.zones[0];
  if (!z) return [];
  sink(realm, `s:${seat.id}`, cost, `a monument to ${l.title}`, undefined, day);
  const id = `monument:${l.id}`;
  store.marks.add({ id, site: s.id, kind: "memorial", x: z.x0 + 1, y: z.y0, w: 1, h: 1, building: null, ref: l.id, label: `a monument to ${l.title}${k ? `, raised by the crown of ${k.name}` : ""}`, since: day, ends: null, data: JSON.stringify({ legend: l.id }) });
  mons[l.id] = { site: s.id, day, by: k ? `k:${k.id}` : `s:${s.id}`, cost };
  return [id];
}

/** Legends fade (decision 7): once a year, one nobody sings and that hasn't grown in a year loses weight; light and old, it is forgotten. */
export function fadeLegends(st: LegendsState, day: number): number {
  if (day % config.daysPerYear !== 0) return 0;
  let n = 0;
  for (const l of st.legends) {
    if (l.faded !== undefined || day - l.last <= config.daysPerYear) continue;
    const sung = st.songs.some((s) => s.legend === l.id && Object.keys(s.sung).length > 0);
    if (sung) continue;
    l.weight = Math.round(l.weight * (1 - LEGENDS.fade) * 10) / 10;
    if (l.weight < LEGENDS.at && day - l.last > 2 * config.daysPerYear) {
      l.faded = day;
      n++;
    }
  }
  return n;
}

/**
 * Bards on the road (decision 3): every fortnight the innkeeper of a place that sings songs walks to the biggest inn town within two
 * roads that sings none of them, and sings them there. A real person by id; one a fortnight in the realm.
 */
export function bardTours(realm: Realm, st: LegendsState, day: number, store?: WorldStore): string[] {
  if (!store || day % LEGENDS.tourEvery !== 0) return [];
  const singing = [...new Set(st.songs.flatMap((s) => Object.keys(s.sung)))].sort();
  for (const from of singing) {
    const s = realm.settlements[from];
    if (!s || s.abandoned) continue;
    const songs = st.songs.filter((x) => x.sung[from] !== undefined);
    const legends = new Set(songs.map((x) => x.legend));
    const near = new Set<string>();
    for (const a of neighbours(realm, from)) {
      near.add(a.id);
      for (const b of neighbours(realm, a.id)) if (b.id !== from) near.add(b.id);
    }
    const to = [...near]
      .map((id) => realm.settlements[id]!)
      .filter((x) => !!x && !x.abandoned && (x.buildings.inn ?? 0) > 0 && !st.songs.some((y) => legends.has(y.legend) && y.sung[x.id] !== undefined))
      .sort((a, b) => b.population - a.population || a.id.localeCompare(b.id))[0];
    if (!to) continue;
    const bard = (store.people.loadSite(from, "full") as PersonRow[]).filter((r) => r.death === null && r.job === "innkeeper" && !r.away).sort((a, b) => a.id.localeCompare(b.id))[0];
    if (!bard) continue;
    for (const song of songs) song.sung[to.id] ??= day;
    (st.tours ??= []).push({ who: bard.id, name: bard.name, from, to: to.id, day, songs: songs.map((x) => x.id) });
    if (st.tours.length > 20) st.tours.splice(0, st.tours.length - 20);
    return [bard.id];
  }
  return [];
}

/** The realm's day for N68. Reads the realm's news and people; writes only `realm.society.legends`. */
export function legendsDay(realm: Realm, day: number, opts: { store?: WorldStore } = {}): void {
  const st = legendsOf(realm);
  legendsFromNews(realm, st, day);
  legendsFromStories(realm, st, opts.store);
  composeSongs(realm, st, day, opts.store);
  spreadSongs(realm, st, day);
  bardTours(realm, st, day, opts.store);
  nameEras(realm, st, day);
  nameFeatures(st, day);
  raiseMonuments(realm, st, day, opts.store);
  fadeLegends(st, day);
}
