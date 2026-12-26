import { unwell, type CrowdDay, type CrowdTask } from "@garden-of-eden/shared";
import { illShare } from "../events-calendar.js";
import { seasonOf } from "../weather.js";
import { ageFrom } from "../people/rules.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { minuteFor } from "../hours.js";
import type { Realm, Settlement } from "../realm/types.js";

/**
 * Occasions (N122): what the world asks of a place's people on a day. Everything here is read off the state of the world and changes nothing:
 * a feast three days off, a stall to put up, a burned house to clear, a grave to dig. It becomes part of people's own days (shared crowd.ts
 * `CrowdTask`), so preparing, building, travelling, being there and clearing up all take the place of their usual work.
 */
export const H = 60;

/** What a day in a place asks, as the parts of it are gathered. */
export interface Occasions {
  tasks: CrowdTask[];
  structures: Structure[];
  say: Array<[string, string]>;
  farm?: CrowdDay["farm"];
  shut: NonNullable<CrowdDay["shut"]>;
  /** Where people sit down to eat (N127). */
  tables?: CrowdDay["tables"];
  /** The fine shops the well-off visit (N135). */
  fine?: CrowdDay["fine"];
  /** What each house is short of (N128). */
  homes?: CrowdDay["homes"];
}

/** Everything the parts read: the place, its people at home (empty where they are only a number), and the day. */
export interface OccCtx {
  realm: Realm;
  store: WorldStore | undefined;
  s: Settlement;
  day: number;
  rows: readonly PersonRow[];
  out: Occasions;
}

export type StructureKind = "stalls" | "feast" | "tents" | "lists" | "platform" | "barricade" | "trestles";

/** Hours of work on a day. */
export interface Shift {
  day: number;
  from: number;
  to: number;
}

/**
 * Something put up for an occasion and taken down after it: by whom, and when they are at it. How far up it is follows from the hours its
 * crew have worked, so with few hands it goes slowly, and with nobody to put it up there is none.
 */
export interface Structure {
  id: string;
  kind: StructureKind;
  /** Of what sort: which feast. */
  what?: string;
  /** Its ground on the stage, or a building's door. */
  spot: string;
  crew: string[];
  up: Shift[];
  down: Shift[];
}

const worked = (l: readonly Shift[], day: number, minute: number): number => {
  const all = l.reduce((a, s) => a + s.to - s.from, 0);
  const done = l.reduce((a, s) => a + (s.day < day ? s.to - s.from : s.day > day ? 0 : Math.max(0, Math.min(s.to, minute) - s.from)), 0);
  return all > 0 ? done / all : 0;
};

/** How much of it stands at a minute of a day: 0 (nothing) to 1. */
export function standing(t: Structure, day: number, minute: number): number {
  return Math.max(0, Math.min(1, worked(t.up, day, minute)) - worked(t.down, day, minute));
}

/** The hours a job takes a crew: from the first day on, a working day at a time, done by the last. */
export function shifts(realm: Realm, key: string, first: number, last: number, minutes: number, start: readonly [number, number] = [8 * H, 10.5 * H], end = 17.5 * H): Shift[] {
  const out: Shift[] = [];
  let left = minutes;
  for (let d = first; d <= last && left > 10; d++) {
    const from = minuteFor(realm.seed, start[0], start[1], key, d);
    const to = Math.round(Math.min(from + left, d === last ? Math.max(end, 20 * H) : end));
    if (to <= from) continue;
    out.push({ day: d, from, to });
    left -= to - from;
  }
  return out;
}

export const years = (r: Pick<PersonRow, "born_day">, day: number): number => ageFrom(r.born_day, day);
const BUILDERS = new Set(["carpenter", "labourer", "porter", "apprentice"]);
/** Those who can be spared to put things up: carpenters and labourers first, then whoever has two hands and no post to keep. */
export function crewFrom(c: OccCtx, key: string, n: number): string[] {
  const keeps = new Set(["guard", "priest", "innkeeper", "server", "noble", "royal", "courtier", "beggar", "child", "elder", "slave", "knight"]);
  const ill = illShare(c.realm, c.s.id, seasonOf(c.day));
  return c.rows
    // Not those who are ill in bed today.
    .filter((r) => !unwell({ id: r.id, age: years(r, c.day) }, c.day, { ill }))
    .filter((r) => years(r, c.day) >= 14 && years(r, c.day) < 60 && !keeps.has(r.job) && !["noble", "royal", "gentry", "clergy"].includes(r.cls))
    .map((r) => ({ id: r.id, k: (BUILDERS.has(r.job) ? 0 : 1) + unitFor(c.realm.seed, "crew", key, r.id) }))
    .sort((a, b) => a.k - b.k || (a.id < b.id ? -1 : 1))
    .slice(0, n)
    .map((x) => x.id)
    .sort();
}

const NAMES: Record<StructureKind, string> = { stalls: "the market stalls", feast: "the trestles and bunting", tents: "the fair's tents", lists: "the lists and the stands", platform: "the platform", barricade: "a barricade at the gate", trestles: "the wedding tables" };

/** Put a structure on the day: it stands as far as it has got, and its crew spend their hours on it. */
export function raise(c: OccCtx, t: Structure): void {
  if (t.crew.length === 0) return;
  c.out.structures.push(t);
  const at = (doing: string, l: readonly Shift[], hold: [string, string]) => {
    for (const s of l) if (s.day === c.day) [0, 1].forEach((k) => {
      const ids = t.crew.filter((_, i) => i % 2 === k);
      if (ids.length > 0) c.out.tasks.push({ key: `${t.id}:${doing}:${k}`, doing: `${doing} ${NAMES[t.kind]}`, at: t.spot.startsWith("b:") ? t.spot : `stage:${t.spot}`, hold: hold[k]!, ids, from: s.from, to: Math.min(s.to, s.from + 25), stay: [Math.max(20, s.to - s.from - 25), Math.max(20, s.to - s.from)], post: true });
    });
  };
  at("putting up", t.up, ["hammer", "plank"]);
  at("taking down", t.down, ["plank", "sack"]);
}

/** Add something people do today. */
export const task = (c: OccCtx, t: CrowdTask): void => void c.out.tasks.push(t);
export const say = (c: OccCtx, ...lines: Array<[string, string]>): void => void c.out.say.push(...lines);
/** One roll in [0, 1) for a place and a thing. */
export const unit = (c: OccCtx, ...key: Array<string | number>): number => unitFor(c.realm.seed, "occasion", c.s.id, ...key);
/** Those at home who are kin (by blood or marriage) of someone, grown. */
export function kinHere(c: OccCtx, id: string): PersonRow[] {
  const who = c.store?.people.get(id);
  if (!who) return [];
  return c.rows.filter((r) => r.id !== id && years(r, c.day) >= 10 && (r.id === who.spouse || r.id === who.mother || r.id === who.father || r.mother === id || r.father === id || (!!who.mother && r.mother === who.mother) || (!!who.father && r.father === who.father)));
}
