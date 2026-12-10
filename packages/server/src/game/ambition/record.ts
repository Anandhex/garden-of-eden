import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { gradeIndex, gradeRecord } from "../market/grades.js";
import type { Realm } from "../realm/types.js";

/**
 * An adventurers' guild's seats and posts go by its members' record (grade and jobs done), not only by their years and skill: an officer
 * has done jobs at grade E or better, its master more at D or better. On a place's first day, when its seats were held before the story
 * began, a veteran's grade alone stands for the jobs done before it (D for an officer, C for the master).
 */
export const GUILD_RECORD = {
  officer: { grade: "E", done: 3, veteran: "D" },
  master: { grade: "D", done: 6, veteran: "C" },
} as const;

export type GuildRung = keyof typeof GUILD_RECORD;

/** Is this faction an adventurers' guild? */
export const adventurersGuild = (realm: Realm, fac: string | null | undefined): boolean => {
  const f = fac ? realm.factions[fac] : undefined;
  return !!f && f.kind === "guild" && f.trade === "adventurers";
};

/** Someone's grade and jobs done, ever: a risen townsperson's by their figure, else their row's. Reads without writing. */
export function recordOf(realm: Realm, store: Pick<WorldStore, "people"> | undefined, r: Pick<PersonRow, "id" | "figure">): { g: string; done: number } {
  const g = r.figure && realm.figures[r.figure] ? gradeRecord(realm, r.figure, { peek: true }) : gradeRecord(realm, r.id, { store, peek: true });
  return { g: g.g, done: g.total.done };
}

/** Does a record qualify for a rung (`first`: a place's first day, when a veteran's grade stands for their past jobs)? */
export function recordQualifies(rec: { g: string; done: number }, rung: GuildRung, first = false): boolean {
  const need = GUILD_RECORD[rung];
  if (first && gradeIndex(rec.g) >= gradeIndex(need.veteran)) return true;
  return gradeIndex(rec.g) >= gradeIndex(need.grade) && rec.done >= need.done;
}

/** Progress of a record toward a rung, 0..1: the jobs done, held at most at 90% while the grade is short. */
export function recordProgress(rec: { g: string; done: number }, rung: GuildRung): number {
  const need = GUILD_RECORD[rung];
  const jobs = Math.min(1, rec.done / need.done);
  return gradeIndex(rec.g) >= gradeIndex(need.grade) ? jobs : Math.min(0.9, jobs);
}
