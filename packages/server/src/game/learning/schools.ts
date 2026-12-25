import { config } from "../../config.js";
import { peekDevotion } from "../devotion/state.js";
import { ageOf } from "../liveness/common.js";
import { lettersOf } from "../people/traits.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { byIdOrder, HIGH, setLetters, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit, note, r2 } from "./state.js";

/** Guilds and associations with a hall at a place (any trade), by id. */
export const guildsAt = (realm: Realm, site: string) =>
  Object.values(realm.factions)
    .filter((f) => f.dissolved === undefined && (f.kind === "guild" || f.kind === "association") && (f.seat === site || f.branches.includes(site)))
    .sort((a, b) => a.id.localeCompare(b.id));

/** Can this person read a notice (K1)? */
export const reads = (r: Parameters<typeof lettersOf>[0]): boolean => lettersOf(r) >= 1;

/**
 * K1 reading and schools (N103). A share of people read, by class (people/traits.ts `lettersOf`: most of the high-born and clergy, some
 * merchants, few labourers). A place with a religious house (N99 H2: its `pupils`), a temple or a guild hall keeps a school: the children of
 * the high-born, clergy and merchants go from seven, and common children as far as there is room (more where a house teaches). A child
 * leaving at twelve reads, and the better-born write too (set on their row). Readers keep accounts and read notices (R9) and letters (R6),
 * and do better at their trade for it (skill up now and then: they rise faster). Shown: a schoolroom with children at benches and the
 * master at the front; a reader in the square reading a notice aloud.
 */
/** Those of school age: the ones whose families always send them, and the rest in the order there is room for them. */
function byStanding(realm: Realm, ofAge: readonly PersonRow[]): { high: PersonRow[]; common: PersonRow[] } {
  const high = ofAge.filter((r) => HIGH.has(r.cls) || r.cls === "merchant");
  return { high, common: ofAge.filter((r) => !high.includes(r)).sort((a, b) => leUnit(realm, "pupil", a.id) - leUnit(realm, "pupil", b.id)) };
}

/** Who of the children of school age is at a school with so many pupils. */
export function pupilsOf(realm: Realm, ofAge: readonly PersonRow[], n: number): PersonRow[] {
  const { high, common } = byStanding(realm, ofAge);
  return [...high, ...common].slice(0, n);
}

export function schoolsWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const house = peekDevotion(realm)?.houses[s.id];
  const guilds = guildsAt(realm, s.id);
  const kind: "house" | "church" | "guild" | null = house && house.members.length > 0 ? "house" : (s.buildings.temple ?? 0) > 0 ? "church" : guilds.length > 0 ? "guild" : null;
  const ofAge = c.children.filter((r) => ageOf(r, day) >= LEARN.schoolAge() && ageOf(r, day) < LEARN.schoolEnd()).sort(byIdOrder);
  if (kind) {
    // An academy town teaches far more of its own children (N135).
    const room = s.calling === "academy" ? Math.ceil(ofAge.length * Math.min(1, LEARN.commonSchool() * 3)) : kind === "house" ? Math.max(house!.pupils, Math.ceil(ofAge.length * LEARN.commonSchool() * 1.5)) : Math.ceil(ofAge.length * LEARN.commonSchool());
    const { high, common } = byStanding(realm, ofAge);
    const pupils = [...high, ...common.slice(0, Math.max(0, room))];
    const master = kind === "guild" ? c.adults.filter((r) => r.job === "clerk" || r.job === "scholar").sort(byIdOrder)[0] : c.adults.filter((r) => r.job === "priest" || r.job === "acolyte" || r.cls === "clergy").sort(byIdOrder)[0];
    pl.school = { kind, pupils: pupils.length, ...(master ? { master: master.name } : {}) };
    // Leaving school: the week they turn twelve (born in the last week of their twelfth year), set to read (or write).
    const end = LEARN.schoolEnd() * config.daysPerYear;
    const leaving = c.children.filter((r) => day - r.born_day >= end && day - r.born_day < end + 7 && lettersOf(r) < 2);
    const inSchool = new Set([...high, ...common.slice(0, Math.max(0, room + 2))].map((r) => r.id));
    for (const r of leaving.sort(byIdOrder)) {
      // They were at school last week if they were of the sort that goes, or among the commons that had room.
      const went = HIGH.has(r.cls) || r.cls === "merchant" || leUnit(realm, "pupil", r.id) < LEARN.commonSchool() * (kind === "house" ? 1.5 : 1) || inSchool.has(r.id);
      if (!went) continue;
      const n = HIGH.has(r.cls) || r.cls === "merchant" || leUnit(realm, "write", r.id) < 0.3 ? 2 : 1;
      setLetters(c, r, n);
      pl.schooled++;
      count(realm, "schooled");
      c.evt("left-school", r.id, `school:${r.id}`, `${r.name} left the ${kind === "guild" ? "guild" : "church"} school at ${s.name} able to ${n >= 2 ? "read and write" : "read"}`, 2);
    }
  } else delete pl.school;
  // Readers among the grown (the share, for the view and the talk).
  const readers = c.adults.filter((r) => reads(r));
  pl.readers = c.adults.length > 0 ? r2(readers.length / c.adults.length) : 0;
  // A reader at work keeps the accounts and reads the guild's papers: now and then the better at their trade for it.
  const working = readers.filter((r) => r.skill !== null && r.skill < 5 && !["child", "beggar", "slave"].includes(r.job)).sort(byIdOrder);
  for (const r of working.slice(0, 40)) {
    if (leUnit(realm, "rise", r.id, day) >= LEARN.readerRise()) continue;
    const skill = Math.min(5, (r.skill ?? 0) + 1);
    c.store.people.update(r.id, { skill });
    r.skill = skill;
    count(realm, "readers-rose");
    if (skill >= 4) note(realm, day, s.id, `${r.name}, who keeps good accounts, is a master of their trade now`);
  }
  // A new school's first pupils are news in a small way (once).
  if (pl.school && pl.schooled === 1 && pl.week === day) realmNews(realm, day, s.id, "life", `The first children of ${s.name} have left its school reading.`, 1, [s.name]);
}
