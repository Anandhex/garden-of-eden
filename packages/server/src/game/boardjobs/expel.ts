import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { ITEM_TIERS } from "../items.js";
import { recordLifeEvent } from "../people/events.js";
import { gradeIndex, gradeRecord, marketOf, saveGrade, type GradeRecord } from "../market/grades.js";
import { reopen } from "../market/jobs.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Expulsion from the guild for crimes (N42's promise, waiting on N48): a member of the adventurers' guild sentenced for a serious crime
 * (one of weight EXPEL_WEIGHT or more: assault, breaking in, arson, murder and the like) is put out for a year and comes back a grade
 * down. While out they take no job off any board and go in no party; the jobs they held go back on the board; a party they were in goes
 * on without them. The player is struck off the guild's roll too, and may join again when the year is up.
 *
 * Who is a member: the player in the guild or with a grade on record; a realm adventurer or hunter (a figure, or a row risen to one);
 * a townsperson who has a grade on their row (they took jobs). Called from the sentence (law/justice.ts), so every sentence by N26J's
 * rough justice or N48's trials counts the same.
 */

export const EXPEL_WEIGHT = knob("boardjobs.expel_weight", 3, [0, 12], "Expulsion from the guild for crimes (N42's promise, waiting on N48): a member of the adventurers' guild sentenced for a serious crime (one of weight EXPEL_WEIGHT or more: assault, breaking in, arson, murder and the like) is put out for...", { int: true });
/** Days out: a year. */
export const expelDays = (): number => config.daysPerYear;

export interface Expulsion {
  day: number;
  until: number;
  crime: string;
  place: string;
}
type WithExpulsion = GradeRecord & { expelled?: Expulsion };

/** The expulsion on a grade record that is still running, if any. */
export function expulsionOf(rec: GradeRecord | undefined, day: number): Expulsion | null {
  const e = (rec as WithExpulsion | undefined)?.expelled;
  return e && e.until > day ? e : null;
}

/** Is this one (a figure id, a row id, or "player" with the player) out of the guild today? Reads without making a record. */
export function expelledNow(realm: Realm, ref: string, day: number, opts: { player?: PlayerState; store?: Pick<WorldStore, "people"> } = {}): boolean {
  if (ref === "player") return !!expulsionOf(opts.player?.grade, day);
  const kept = (realm.market as ReturnType<typeof marketOf> | undefined)?.grades?.[ref];
  if (kept) return !!expulsionOf(kept, day);
  const row = opts.store?.people.get(ref);
  return row?.grade ? !!expulsionOf(JSON.parse(row.grade) as GradeRecord, day) : false;
}

const ADVENTURING = new Set(["adventurer", "hunter"]);

/** Put one out: a grade down, out until a year from now. Returns the record. */
function strike(rec: GradeRecord, crime: string, place: string, day: number): void {
  const w = rec as WithExpulsion;
  if (gradeIndex(rec.g) > 1) rec.g = ITEM_TIERS[gradeIndex(rec.g) - 1]!;
  rec.done = 0;
  rec.fail = 0;
  delete rec.trial;
  rec.since = day;
  w.expelled = { day, until: day + expelDays(), crime, place };
}

/** The jobs someone held go back on the board; the parties they were in go on without them. */
function letGo(realm: Realm, store: WorldStore | undefined, ref: string, day: number): void {
  if (!store) return;
  for (const j of store.jobs.list((x) => x.status === "held" && x.holder === ref)) reopen(store, j.id, day, "failed", "the guild put them out");
  for (const p of store.jobs.partyList((x) => x.disbanded === null && (JSON.parse(x.members) as string[]).includes(ref))) {
    const left = (JSON.parse(p.members) as string[]).filter((id) => id !== ref);
    store.jobs.putParty({ ...p, members: JSON.stringify(left), ...(left.length === 0 ? { disbanded: day } : {}), ...(p.leader === ref && left.length > 0 ? { leader: left[0]! } : {}) });
    if (left.length === 0) for (const j of store.jobs.list((x) => x.status === "held" && x.holder === p.id)) reopen(store, j.id, day, "failed", "the party was gone");
  }
}

/** The guild hears that a townsperson was sentenced: if they are one of its own and the crime is serious, they are put out. */
export function guildHearsOfRow(realm: Realm, store: WorldStore, given: PersonRow, crime: string, weight: number, place: string, day: number): boolean {
  if (!config.market || weight < EXPEL_WEIGHT()) return false;
  // As the row stands now (the caller's copy may be older than its grade).
  const row = store.people.get(given.id) ?? given;
  const fig = row.figure ? realm.figures[row.figure] : undefined;
  const ref = fig?.alive && ADVENTURING.has(fig.role) ? fig.id : row.grade ? row.id : null;
  if (!ref) return false;
  const rec = gradeRecord(realm, ref, { store, day });
  if (expulsionOf(rec, day)) return false;
  strike(rec, crime, place, day);
  saveGrade(realm, ref, rec, store);
  letGo(realm, store, ref, day);
  recordLifeEvent(realm, store, { kind: "expelled", actor: row.id, site: place, day, key: `expelled:${ref}:${day}`, details: `The adventurers' guild put ${row.name} out for a year, a grade down, for ${crime.replace(/_/g, " ")}`, importance: 4 });
  tally(realm, "guild_expelled");
  return true;
}

/** The guild hears the player was sentenced: struck off for a year, a grade down, their board jobs given back. Returns lines. */
export function guildHearsOfPlayer(realm: Realm, store: WorldStore | undefined, p: PlayerState, crime: string, weight: number, place: string, day: number, guild: string): string[] {
  if (!config.market || weight < EXPEL_WEIGHT()) return [];
  const member = (p.factions ?? []).includes(guild) || !!p.grade;
  if (!member) return [];
  const rec = gradeRecord(realm, "player", { player: p, day });
  if (expulsionOf(rec, day)) return [];
  strike(rec, crime, place, day);
  p.factions = (p.factions ?? []).filter((f) => f !== guild);
  const held = store?.jobs.list((x) => x.status === "held" && x.holder === "player") ?? [];
  letGo(realm, store, "player", day);
  if (held.length > 0) p.quests.active = p.quests.active.filter((q) => !held.some((j) => j.id === q.id || j.ref === q.id));
  tally(realm, "guild_expelled");
  realmNews(realm, day, place, "adventurers", `The adventurers' guild has struck ${p.name} off its roll for ${crime.replace(/_/g, " ")}.`, 3, [p.name]);
  return [`The adventurers' guild strikes you off its roll for a year, and you'll be grade ${rec.g} if they have you back.${held.length > 0 ? " The jobs you held go back on the board." : ""}`];
}
