import { knob } from "../../catalog/tuning.js";
import type { Settlement } from "../realm/types.js";

/**
 * Places that build their defences and grow (N91). A place that feels threatened digs a ditch, raises a palisade and, if the danger stays,
 * builds stone walls (the old `walls` building); each needs hands (its people, by id) and coin, takes days, wears out when it is not kept,
 * and stands in the fight. The day is works/day.ts; growth and land are works/growth.ts; how afraid a place is, works/threat.ts.
 */
export type Works = NonNullable<Settlement["works"]>;
export type WorkKind = NonNullable<Works["job"]>["kind"];

export const WORKS = {
  /** Fear keeps this much of itself a day (halved in about two seasons). */
  fade: 0.97,
  /** Fear at which a place digs a ditch, raises a palisade, mends what it has. */
  ditchAt: 0.3,
  palisadeAt: 0.4,
  mendAt: 0.25,
  /** Fear held this high, for this many seasons, turns a place to stone. */
  highAt: 0.5,
  highSeasons: 2,
  /** Raids in a year that turn a place to stone. */
  raidsForStone: 2,
  /** People a place needs for a palisade, and for stone walls. */
  palisadePeople: 20,
  stonePeople: 80,
  /** Condition lost a day (a year is 48 days): a ditch silts up in about a year and a half, a palisade rots in about three. */
  ditchWear: 1.5,
  palisadeWear: 0.7,
  /** What a raid does to them. */
  raidPalisade: 20,
  raidDitch: 8,
  /** Below this condition a place mends them, while it is afraid. */
  mendBelow: 50,
  /** In the fight: a full ditch and a full palisade, as a share of the defence. */
  ditchBonus: 0.1,
  palisadeBonus: 0.2,
  /** Works protect the heads they were built round and half as many again. */
  ringSlack: 1.5,
  /** Food from each wild cell taken in. */
  landFood: 0.02,
} as const;

/** Labour (man-days) a work needs for a place of this many people. */
export function labourOf(kind: WorkKind, people: number): number {
  const p = Math.max(10, people);
  switch (kind) {
    case "ditch":
      return Math.round(10 + p * 0.3);
    case "palisade":
      return Math.round(20 + p * 0.4);
    case "stone":
      return Math.round(60 + p * 0.8);
    case "mend_ditch":
      return Math.round(4 + p * 0.1);
    case "mend_palisade":
      return Math.round(6 + p * 0.15);
  }
}

/** The crew a place sends to a work: a share of its people, within bounds. */
export function crewSize(kind: WorkKind, people: number): number {
  const share = kind === "stone" ? 0.05 : kind === "ditch" ? 0.08 : 0.06;
  const max = kind === "stone" ? 16 : 12;
  return Math.max(Math.min(3, people), Math.min(max, Math.round(people * share)));
}

/** Who the hands are picked from, best first. */
export const WORK_JOBS: Record<WorkKind, readonly string[]> = {
  ditch: ["labourer", "farmer", "porter", "miner"],
  mend_ditch: ["labourer", "farmer", "porter"],
  palisade: ["carpenter", "labourer", "porter", "farmer"],
  mend_palisade: ["carpenter", "labourer", "porter"],
  stone: ["miner", "smith", "labourer", "carpenter", "porter"],
};

/** What a hand on the work is hired as. */
export const WORK_ROLE: Record<WorkKind, string> = {
  ditch: "ditch digger",
  mend_ditch: "ditch digger",
  palisade: "palisade builder",
  mend_palisade: "palisade builder",
  stone: "mason's hand",
};

/** The work in words, for news and the admin. */
export const WORK_WORDS: Record<WorkKind, string> = {
  ditch: "digging a ditch round",
  mend_ditch: "clearing the ditch of",
  palisade: "raising a palisade round",
  mend_palisade: "mending the palisade of",
  stone: "building stone walls round",
};

/** How well its works cover a place: 1 while it has not outgrown the ring they were built round. */
export function coverage(s: Pick<Settlement, "population" | "works">): number {
  const ring = s.works?.ring;
  if (!ring || s.population <= 0) return 1;
  return Math.min(1, (ring * WORKS.ringSlack) / s.population);
}

/** What a place's ditch and palisade add to its defence (0 to 0.3), by their condition and how far they reach round it. */
export function earthworksBonus(s: Pick<Settlement, "population" | "works">): number {
  const w = s.works;
  if (!w) return 0;
  const b = (WORKS.ditchBonus * (w.ditch ?? 0)) / 100 + (WORKS.palisadeBonus * (w.palisade ?? 0)) / 100;
  return b * coverage(s);
}

/** A fortress's wet moat (N135), round walls that still stand. */
export const moated = (s: Pick<Settlement, "calling" | "buildings">): boolean => s.calling === "fortress" && (s.buildings.walls ?? 0) >= 1;
export const MOAT = knob("callings.moat", 0.35, [0, 2], "N135 callings: What a fortress's moat adds to its defence (a level of stone wall adds 0.3).");
export const moatBonus = (s: Pick<Settlement, "calling" | "buildings">): number => (moated(s) ? MOAT() : 0);

/** Has the place a defensive ring: a palisade over half kept, or stone walls. */
export const hasRing = (s: Pick<Settlement, "works" | "buildings">): boolean => (s.buildings.walls ?? 0) >= 1 || (s.works?.palisade ?? 0) >= 50;

/** The place's defences in words ("a ditch (80), a palisade (65), stone walls 1"), or null. */
export function defencesLine(s: Pick<Settlement, "works" | "buildings" | "population">): string | null {
  const w = s.works;
  const parts: string[] = [];
  if (w?.ditch !== undefined) parts.push(`a ditch (${Math.round(w.ditch)})`);
  if (w?.palisade !== undefined) parts.push(`a palisade (${Math.round(w.palisade)})`);
  if ((s.buildings.walls ?? 0) > 0) parts.push(`stone walls ${s.buildings.walls}`);
  if (moated(s as Settlement)) parts.push("a wet moat");
  if (parts.length === 0) return null;
  const cov = coverage(s as Settlement);
  return `${parts.join(", ")}${cov < 1 ? `; the place has outgrown them (they cover ${Math.round(cov * 100)}%)` : ""}`;
}

/** Keep a line in the place's works log (the last eight). */
export function logWork(w: Works, day: number, text: string): void {
  const log = (w.log ??= []);
  log.push({ day, text });
  if (log.length > 8) log.splice(0, log.length - 8);
}

/** The place's works, made on first need. */
export const worksOf = (s: Settlement): Works => (s.works ??= { fear: 0 });
