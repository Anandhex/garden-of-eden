import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { makeNotable } from "../items/notable.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { config } from "../../config.js";
import { ageOf, capList, diceFor, dueToday, homeRows, livedIn, peekPart, societyPart } from "../liveness/common.js";
import { giveDream } from "../dreams/day.js";
import { legendOfSong, peekLegends, type Legend } from "./model.js";

/**
 * Legends that move people (N89). The past changes what the young do:
 *
 * 1. **Relics:** a heavy legend of a war, a fallen city, a dragon, a revolt or a hero leaves a relic lost at its place: a notable item
 *    (N43) lying there (`site:<place>`), named for the legend ("the Sword of the Burning of Ashby"). Kept in `realm.society.relics`.
 * 2. **Inspired:** on a place's weekday, a young person (16–25) of a place where a song is sung may be stirred by it, weighted by their
 *    nerve and by how little their life holds (their N40 frustration): they take a dream (N82): to seek the song's relic where it has one,
 *    or to make a name (and they join the adventurers' guild where it keeps a hall). At most `PER_YEAR` a realm year.
 * 3. A relic found (N82's delve) is big news, so N68 grows a legend of the finding, and ruins come back into the songs.
 */
export const INSPIRE = {
  /** Legends at or over this weight leave a relic. */
  relicWeight: 10,
  /** Inspired a realm year at most. */
  perYear: 24,
  /** A young person hearing a song is stirred about this often a week, times their nerve and frustration. */
  chance: 0.04,
  minAge: 16,
  maxAge: 25,
  relicsKept: 60,
} as const;

const RELIC_KINDS: ReadonlySet<Legend["kind"]> = new Set(["war", "fall", "dragon", "revolt", "hero", "crown"]);
const RELIC_BASES = [
  ["iron sword", "Sword"],
  ["wooden shield", "Shield"],
  ["chain mail", "Mail"],
] as const;

export interface Relic {
  id: string;
  /** The notable item. */
  item: string;
  name: string;
  legend: string;
  legendTitle: string;
  /** Where it lies (the legend's place). */
  site: string;
  placeName: string;
  lostHow: string;
  /** How hard it is to win: added against a party's strength. */
  danger: number;
  made: number;
  found?: { by: string; name: string; day: number };
}

interface InspireState {
  relics: Relic[];
  /** Inspired by year: `year` → count. */
  inspired: Record<string, number>;
  last: Array<{ day: number; who: string; name: string; site: string; song: string; dream: string }>;
}

const stateOf = (realm: Realm): InspireState => societyPart(realm, "inspire", () => ({ relics: [], inspired: {}, last: [] }));
export const peekInspire = (realm: Realm): InspireState | undefined => peekPart<InspireState>(realm, "inspire");
export const relicsOf = (realm: Realm): Relic[] => peekInspire(realm)?.relics ?? [];

/** The realm's day: relics left by new heavy legends (weekly), then the young stirred, each place on its weekday. */
export function inspireDay(realm: Realm, store: WorldStore, day: number): void {
  const lg = peekLegends(realm);
  if (!lg) return;
  const st = stateOf(realm);
  if (day % 7 === 5) leaveRelics(realm, store, st, lg.legends, day);
  const year = String(Math.floor(day / config.daysPerYear));
  for (const s of livedIn(realm)) {
    if ((st.inspired[year] ?? 0) >= INSPIRE.perYear) break;
    if (!dueToday(s.id, day)) continue;
    const songs = lg.songs.filter((x) => x.sung[s.id] !== undefined).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (songs.length === 0) continue;
    const rows = homeRows(realm, store, s.id, day);
    const young = rows.filter((r) => ageOf(r, day) >= INSPIRE.minAge && ageOf(r, day) <= INSPIRE.maxAge && !r.figure);
    for (const r of young) {
      if ((st.inspired[year] ?? 0) >= INSPIRE.perYear) break;
      const song = songs[Math.floor(unitFor(realm.seed, "inspire-song", r.id, day) * songs.length)]!;
      const amb = store.careers.ambitionOf(r.id);
      const tr = traitsOfRow(r);
      const w = INSPIRE.chance * (0.4 + tr.bravery) * (0.6 + (amb?.frustration ?? 0.2)) * (song.form === "song" ? 1.2 : 0.8);
      if (diceFor(realm, "inspire", r.id, day)() >= w) continue;
      if (inspire(realm, store, st, r, song.legend, day)) {
        st.inspired[year] = (st.inspired[year] ?? 0) + 1;
      }
    }
  }
}

function inspire(realm: Realm, store: WorldStore, st: InspireState, r: PersonRow, legendId: string, day: number): boolean {
  const legend = peekLegends(realm)?.legends.find((l) => l.id === legendId);
  if (!legend) return false;
  const relic = st.relics.find((x) => x.legend === legend.id && !x.found);
  const d = relic
    ? giveDream(realm, store, r, "relic", relic.id, relic.name, `the song of ${legend.title}`, day)
    : giveDream(realm, store, r, "renown", null, "a name of their own", `the song of ${legend.title}`, day);
  if (!d) return false;
  // To make a name: the adventurers' guild, where it keeps a hall here and they belong to nothing.
  if (!relic && !r.faction) {
    const guild = Object.values(realm.factions).find((f) => f.trade === "adventurers" && f.dissolved === undefined && (f.seat === r.site || f.branches.includes(r.site)));
    if (guild) {
      store.people.update(r.id, { faction: guild.id });
      recordLifeEvent(realm, store, { kind: "joined-guild", actor: r.id, target: guild.id, site: r.site, day, key: `inspired-join:${r.id}`, details: `${r.name} joined ${guild.name}, set on making a name`, importance: 3 });
    }
  }
  recordLifeEvent(realm, store, { kind: "inspired", actor: r.id, site: r.site, day, key: `inspired:${r.id}:${day}`, details: `${r.name} heard the song of ${legend.title} and means ${relic ? `to find ${relic.name}` : "to make a name of their own"}`, importance: 3, why: legend.title });
  st.last.push({ day, who: r.id, name: r.name, site: r.site, song: legend.title, dream: relic ? `seek ${relic.name}` : "make a name" });
  capList(st.last, 40);
  tally(realm, "inspired");
  return true;
}

/** Heavy legends of the right kind, with a place, that have no relic yet: one is left at its place. */
function leaveRelics(realm: Realm, store: WorldStore, st: InspireState, legends: readonly Legend[], day: number): void {
  for (const l of legends) {
    if (l.weight < INSPIRE.relicWeight || !RELIC_KINDS.has(l.kind) || !l.facts.place || l.faded !== undefined) continue;
    if (st.relics.some((x) => x.legend === l.id)) continue;
    const site = l.facts.place;
    const [base, word] = RELIC_BASES[Math.floor(unitFor(realm.seed, "relic-base", l.id) * RELIC_BASES.length)]!;
    const name = `the ${word} of ${l.title.replace(/^the /i, "")}`;
    const row = makeNotable(realm, store, { base, tier: "B", holder: `site:${site}`, day, site, how: "lost", name, fame: 30, ref: l.id });
    store.notables.put({ ...row, named_by: "legend", lost: JSON.stringify({ day, where: site, how: `lost in ${l.title}` }) });
    st.relics.push({ id: `rl${l.id}`, item: row.id, name, legend: l.id, legendTitle: l.title, site, placeName: l.facts.placeName ?? realm.settlements[site]?.name ?? site, lostHow: l.title, danger: 20 + Math.min(60, l.facts.dead), made: day });
    tally(realm, "relics");
  }
  if (st.relics.length > INSPIRE.relicsKept) st.relics.splice(0, st.relics.findIndex((x) => !x.found) > 0 ? 1 : 0);
}

/** The song a legend lives in, for the admin. */
export const songOfLegend = (realm: Realm, legend: string) => peekLegends(realm)?.songs.find((s) => legendOfSong(peekLegends(realm)!, s)?.id === legend);
