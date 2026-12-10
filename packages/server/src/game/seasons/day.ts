import { regionOf, seasonCharacter, seasonDay, seasonNumber, setSeasonYears, type SeasonCharacter } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { killPerson } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import { speciesOf } from "../../world/species.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonDays, seasonOf, yearNo, type Season } from "../weather.js";
import { peekWild, note } from "../wild/state.js";
import { ageOf, capList, diceFor, dueToday, homeRows, livedIn, peekPart, societyPart } from "../liveness/common.js";

/**
 * Years with their own weather (N86). Each season, each region of the realm (shared/weather.ts's 4×3 grid) has a character rolled from the
 * seed: mostly ordinary, now and then mild, hard, wet, dry or stormy. It leans every day's weather there (shared `weatherAt`), so N62's
 * drought follows a dry spring and summer by itself, and the browser draws the same snow and rain. This step does what the character
 * does to the land and its people, and remembers it:
 *
 * - **At a season's start** the regions with a character are news (a hard winter, a wet autumn), once each.
 * - **A hard winter**, weekly on a place's weekday: the old and the frail of a poor or hungry place may die of the cold; the place burns
 *   and eats more of its stores; the herds of the wild round it lose head to the cold (N79, each loss noted with its cause); a household
 *   that lost someone has a hard time to remember (`hardship`).
 * - **A wet autumn** rots part of the harvest in the fields (the place's food), once, at mid-autumn.
 * - **A stormy season** breaks roofs: the place's upkeep (N71 `care`) falls, once.
 * - **At the season's end** a hard one that killed many is kept in the chronicle ("the hard winter of year 4"), as weighty news (legends
 *   may take it up) and in the list the admin shows.
 */
export const SEASONS_N86 = {
  /** Weekly chance an old or frail person of a poor place dies in a hard winter. */
  coldDeath: 0.012,
  /** A place is poor for the cold under this prosperity, or this much food. */
  poor: 40,
  hungry: 30,
  /** Extra food burned and eaten a week in a hard winter, a share of the place's food. */
  stores: 0.04,
  /** Head a herd loses a week in a hard winter (share), herds over this many only. */
  herdLoss: 0.03,
  herdMin: 6,
  /** Share of food rotted in a wet autumn. */
  rot: 0.15,
  /** Care lost to a stormy season's roofs. */
  roofs: 4,
  /** A hard season with this many dead is kept in the chronicle as weighty news. */
  remembered: 8,
  kept: 40,
} as const;

export interface SeasonRecord {
  /** The season's number since the world began, its name and year. */
  n: number;
  season: Season;
  year: number;
  region: number;
  character: SeasonCharacter;
  /** The places in that region (names). */
  places: string[];
  dead: number;
  herdLost: number;
  foodLost: number;
  remembered?: boolean;
}

export interface SeasonsState {
  /** Seasons with a character, newest last. */
  list: SeasonRecord[];
  /** The season number last announced. */
  announced: number;
}

export const seasonsOf = (realm: Realm): SeasonsState => societyPart(realm, "seasons", () => ({ list: [], announced: -1 }));
export const peekSeasons = (realm: Realm): SeasonsState | undefined => peekPart<SeasonsState>(realm, "seasons");

/** The character of the season at a place today. */
export const characterAt = (realm: Realm, s: Settlement, day: number): SeasonCharacter => seasonCharacter(realm.seed, day, s.pos, config.daysPerYear);

const WORDS: Record<SeasonCharacter, (season: Season) => string> = {
  ordinary: (s) => `an ordinary ${s}`,
  mild: (s) => `a mild ${s}`,
  hard: (s) => (s === "winter" ? "a hard winter" : s === "summer" ? "a summer of burning heat" : `a hard ${s}`),
  wet: (s) => `a wet ${s}`,
  dry: (s) => `a dry ${s}`,
  stormy: (s) => `a stormy ${s}`,
};
export const characterWords = (ch: SeasonCharacter, season: Season): string => WORDS[ch](season);

/** The realm's day. */
export function seasonsDay(realm: Realm, store: WorldStore | undefined, day: number): void {
  setSeasonYears(config.society.seasonYears);
  if (!config.society.seasonYears) return;
  const st = seasonsOf(realm);
  const n = seasonNumber(day, config.daysPerYear);
  const season = seasonOf(day);
  if (st.announced !== n) announce(realm, st, n, season, day);
  const sd = seasonDay(day, config.daysPerYear);
  const mid = Math.ceil(seasonDays() / 2);
  for (const s of livedIn(realm)) {
    const ch = characterAt(realm, s, day);
    if (ch === "ordinary" || ch === "mild") continue;
    const rec = st.list.find((r) => r.n === n && r.region === regionOf(s.pos));
    if (ch === "wet" && season === "autumn" && sd === mid) rot(realm, s, rec, day);
    if (ch === "stormy" && sd === 2) roofs(realm, s);
    if (ch === "hard" && season === "winter" && dueToday(s.id, day)) cold(realm, store, s, rec, day);
  }
  // The season's end: a hard one that killed many is kept in the chronicle.
  if (sd === seasonDays()) for (const r of st.list.filter((x) => x.n === n && !x.remembered && x.dead >= SEASONS_N86.remembered)) remember(realm, r, day);
}

/** A season's first day: every region with a character is news, once. */
function announce(realm: Realm, st: SeasonsState, n: number, season: Season, day: number): void {
  st.announced = n;
  const byRegion = new Map<number, Settlement[]>();
  for (const s of livedIn(realm)) {
    const r = regionOf(s.pos);
    (byRegion.get(r) ?? byRegion.set(r, []).get(r)!).push(s);
  }
  for (const [region, places] of [...byRegion].sort((a, b) => a[0] - b[0])) {
    const ch = characterAt(realm, places[0]!, day);
    if (ch === "ordinary") continue;
    st.list.push({ n, season, year: yearNo(day), region, character: ch, places: places.map((p) => p.name).slice(0, 8), dead: 0, herdLost: 0, foodLost: 0 });
    tally(realm, `seasons_${ch}`);
    const biggest = [...places].sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0]!;
    realmNews(realm, day, biggest.id, "weather", `${cap(characterWords(ch, season))} has come to the country round ${biggest.name}${places.length > 1 ? ` and ${places.length - 1} other places` : ""}.`, ch === "hard" ? 4 : 2, [biggest.name], { why: "the season's weather" });
  }
  capList(st.list, SEASONS_N86.kept);
}

/** A hard winter's week at a place: the frail of a poor place die of the cold, stores go faster, the wild's herds lose head. */
function cold(realm: Realm, store: WorldStore | undefined, s: Settlement, rec: SeasonRecord | undefined, day: number): void {
  const rng = diceFor(realm, "cold", s.id, day);
  const lost = Math.floor(s.food * SEASONS_N86.stores);
  s.food = Math.max(0, s.food - lost);
  if (rec) rec.foodLost += lost;
  // The herds of the wild in the place's region.
  const w = peekWild(realm);
  if (w) {
    for (const h of Object.values(w.herds)) {
      const c = w.cells[h.cell];
      if (!c || c.region !== s.id || h.n < SEASONS_N86.herdMin) continue;
      const k = Math.max(1, Math.floor(h.n * SEASONS_N86.herdLoss));
      h.n -= k;
      note(w, { day, ref: h.id, kind: h.kind, n: -k, how: "died in the hard winter", by: "the cold" });
      if (rec) rec.herdLost += k;
    }
  }
  if (!store) return;
  const poor = s.prosperity < SEASONS_N86.poor || s.food < SEASONS_N86.hungry;
  if (!poor) return;
  const rows = homeRows(realm, store, s.id, day);
  for (const r of rows) {
    const elder = ageOf(r, day) >= speciesOf(r.species).elderAge;
    if (!elder) continue;
    if (rng() >= SEASONS_N86.coldDeath) continue;
    if (!killPerson(realm, store, r.id, { cause: "illness", day, site: s.id, note: "the cold of the hard winter" })) continue;
    if (rec) rec.dead++;
    tally(realm, "cold_deaths");
    // Their household remembers the winter.
    const kin = [r.spouse, ...store.people.childrenOf(r.id).map((c) => c.id)].filter((x): x is string => !!x && store.people.get(x)?.death === null && store.people.get(x)?.site === s.id);
    if (kin[0]) recordLifeEvent(realm, store, { kind: "hardship", actor: kin[0], target: r.id, site: s.id, day, key: `cold:${r.id}`, details: `${r.name} died in the cold of the hard winter`, importance: 4, witnesses: kin.slice(1, 5), why: "a hard winter in a poor place" });
  }
}

/** A wet autumn: part of the harvest rots in the fields. */
function rot(realm: Realm, s: Settlement, rec: SeasonRecord | undefined, day: number): void {
  const lost = Math.floor(s.food * SEASONS_N86.rot);
  if (lost <= 0) return;
  s.food -= lost;
  if (rec) rec.foodLost += lost;
  tally(realm, "harvests_rotted");
  if (s.population >= 300) realmNews(realm, day, s.id, "harvest", `The wet has rotted part of ${s.name}'s harvest in the fields.`, 2, [s.name], { why: "a wet autumn" });
}

/** A stormy season: roofs broken, the streets worse kept. */
function roofs(realm: Realm, s: Settlement): void {
  if (s.care === undefined) return;
  s.care = Math.max(0, s.care - SEASONS_N86.roofs);
  tally(realm, "storm_roofs");
}

/** A hard season that killed many: weighty news (a legend may take it up), named by its year. */
function remember(realm: Realm, r: SeasonRecord, day: number): void {
  r.remembered = true;
  const words = characterWords(r.character, r.season);
  realmNews(realm, day, null, "disaster", `They will speak of ${words.replace(/^an? /, "the ")} of year ${r.year}: ${r.dead} died of the cold round ${r.places.slice(0, 3).join(", ")}${r.herdLost ? `, and ${r.herdLost} head of game` : ""}.`, r.dead >= 2 * SEASONS_N86.remembered ? 8 : 6, r.places.slice(0, 3), { why: words });
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
