import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { yearOf } from "./heartbeat.js";
import { chronicleLines, type ChronLine } from "./log.js";

/**
 * The year in review (N92 A10): on the first day of each year, a short written review per kingdom of the year just gone: its biggest
 * happenings, who rose and who fell, and the numbers (people, places, births, deaths, weddings). Kept as a record (`yr:<year>:<kingdom>`, kind
 * `year-review`); the admin lists them and the player's journal shows their own kingdom's, with only the happenings they heard of. What the
 * kingdom looked like at the year's start is kept in `realm.society.chronicle` to compare with.
 */
export const YEAR_REVIEW = "year-review";
export const reviewId = (year: number, kingdom: string) => `yr:${year}:${kingdom}`;

interface KingdomMark {
  ruler: string | null;
  people: number;
  places: number;
  /** Figures of the kingdom and their renown at the year's start. */
  renown: Record<string, number>;
}

interface ChronicleState {
  /** The year the marks were taken at the start of. */
  year: number;
  marks: Record<string, KingdomMark>;
}

export interface YearReview {
  year: number;
  kingdom: string;
  name: string;
  /** The review in words, a line each. */
  lines: string[];
  /** The biggest happenings (refs, so the player's copy keeps only those they heard). */
  big: ChronLine[];
  numbers: { people: number; peopleBefore: number; places: number; births: number; deaths: number; weddings: number };
}

const CHRON_KEY = "chronicle";
export const peekChronicle = (realm: Realm) => peekPart<ChronicleState>(realm, CHRON_KEY);

function markOf(realm: Realm, kid: string): KingdomMark {
  const k = realm.kingdoms[kid]!;
  const places = Object.values(realm.settlements).filter((s) => s.kingdom === kid && !s.abandoned);
  const ids = new Set(places.map((s) => s.id));
  const renown: Record<string, number> = {};
  const figs = Object.values(realm.figures)
    .filter((f) => f.alive && f.home && ids.has(f.home) && f.role !== "beast")
    .sort((a, b) => b.renown - a.renown || (a.id < b.id ? -1 : 1))
    .slice(0, 40);
  for (const f of figs) renown[f.id] = f.renown;
  return { ruler: k.ruler, people: places.reduce((a, s) => a + s.population, 0), places: places.length, renown };
}

/** Is today the first day of a new year? */
export const newYearDay = (day: number): boolean => day > 1 && yearOf(day) !== yearOf(day - 1);

/** On the first day of a year: write the reviews of the year gone, then mark the kingdoms as they start the new one. */
export function yearReviewDay(realm: Realm, store: WorldStore, day: number): number {
  const st = societyPart<ChronicleState>(realm, CHRON_KEY, () => ({ year: yearOf(day), marks: {} }));
  const live = Object.keys(realm.kingdoms).filter((k) => !realm.kingdoms[k]!.fallen).sort();
  // The first time: only mark (a review needs a start to compare with).
  if (Object.keys(st.marks).length === 0) {
    st.year = yearOf(day);
    for (const k of live) st.marks[k] = markOf(realm, k);
    return 0;
  }
  if (!newYearDay(day)) return 0;
  const year = yearOf(day - 1);
  const from = (year - 1) * config.daysPerYear + 1;
  const to = day - 1;
  const counts = new Map<string, Record<string, number>>();
  for (const r of store.sql("SELECT kingdom, kind, COUNT(*) AS n FROM events WHERE day >= ? AND day <= ? AND kind IN ('birth', 'death', 'marriage') GROUP BY kingdom, kind").all(from, to) as Array<{ kingdom: string | null; kind: string; n: number }>) {
    if (!r.kingdom) continue;
    const c = counts.get(r.kingdom) ?? {};
    c[r.kind] = Number(r.n);
    counts.set(r.kingdom, c);
  }
  let n = 0;
  for (const kid of [...new Set([...live, ...Object.keys(st.marks)])].sort()) {
    const k = realm.kingdoms[kid];
    if (!k) continue;
    const before = st.marks[kid];
    const now = markOf(realm, kid);
    const c = counts.get(kid) ?? {};
    const big = chronicleLines(realm, store, { from, to, kingdom: kid, minImportance: 6, limit: 60 })
      .sort((a, b) => b.importance - a.importance || a.day - b.day || (a.ref < b.ref ? -1 : 1))
      .slice(0, 5);
    const lines: string[] = [];
    const nameOf = (id: string | null) => (id ? (realm.figures[id]?.name ?? id) : "no one");
    if (k.fallen) lines.push(`${k.name} fell this year.`);
    if (before && before.ruler !== k.ruler) lines.push(`The crown passed from ${nameOf(before.ruler)} to ${nameOf(k.ruler)}.`);
    else if (k.ruler) lines.push(`${nameOf(k.ruler)} reigned all the year.`);
    const pb = before?.people ?? now.people;
    lines.push(`${now.people.toLocaleString("en")} people in ${now.places} places (${now.people >= pb ? "up" : "down"} ${Math.abs(now.people - pb).toLocaleString("en")} on the year); ${c.birth ?? 0} born, ${c.death ?? 0} died, ${c.marriage ?? 0} weddings.`);
    if (before) {
      const moves = Object.keys({ ...before.renown, ...now.renown })
        .map((id) => ({ id, d: (realm.figures[id]?.renown ?? 0) - (before.renown[id] ?? 0), dead: realm.figures[id] ? !realm.figures[id]!.alive : false }))
        .filter((x) => realm.figures[x.id]);
      const rose = moves.filter((x) => !x.dead && x.d > 0).sort((a, b) => b.d - a.d || (a.id < b.id ? -1 : 1)).slice(0, 3);
      const fell = moves.filter((x) => x.dead || x.d < 0).sort((a, b) => Number(b.dead) - Number(a.dead) || a.d - b.d || (a.id < b.id ? -1 : 1)).slice(0, 3);
      if (rose.length) lines.push(`Rose: ${rose.map((x) => `${realm.figures[x.id]!.name} (renown +${x.d})`).join(", ")}.`);
      if (fell.length) lines.push(`Fell: ${fell.map((x) => (x.dead ? `${realm.figures[x.id]!.name} (died)` : `${realm.figures[x.id]!.name} (renown ${x.d})`)).join(", ")}.`);
    }
    for (const b of big) lines.push(`Day ${b.day}: ${b.text}`);
    const data: YearReview = { year, kingdom: kid, name: k.name, lines, big, numbers: { people: now.people, peopleBefore: pb, places: now.places, births: c.birth ?? 0, deaths: c.death ?? 0, weddings: c.marriage ?? 0 } };
    store.records.put<YearReview>({ id: reviewId(year, kid), kind: YEAR_REVIEW, site: k.capital, a: kid, b: null, data, since: day, status: "kept", ended: day });
    n++;
  }
  st.year = yearOf(day);
  st.marks = {};
  for (const k of live) st.marks[k] = markOf(realm, k);
  return n;
}

/** Every review, newest year first. */
export const yearReviews = (store: Pick<WorldStore, "records">): YearReview[] =>
  store.records.list<YearReview>(YEAR_REVIEW).map((r) => r.data).sort((a, b) => b.year - a.year || (a.kingdom < b.kingdom ? -1 : 1));
