import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";
import { cultureAt } from "../culture/model.js";
import { unitFor } from "../dice.js";
import type { Realm } from "../realm/types.js";

/**
 * K10 lucky and unlucky days (N103). Each culture has its black day, a day of ill omen that comes round every few weeks (its own, from its
 * tongue), and people delay what they can for it: a party of townsfolk will mostly not set out on a journey that day (road/journeys.ts
 * `launch` asks here), and a wedding waits. Kept apart from the rest of the phase (only the culture and the dice) so the road can ask it.
 * Shown: NPCs at the gate who will not travel "on the black day", and their talk.
 */
export const BLACK_EVERY = knob("learning.black_every", 24, [2, 96], "K10 unlucky days: Days between a culture's black days (each culture has its own).", { int: true });
export const REFUSE = knob("learning.refuse", 0.6, [0, 1], "K10 unlucky days: Chance a party will not set out on its culture's black day.");

/** Kinds of journey that ordinary people would put off (not the crown's riders, refugees or patrols). */
const PUT_OFF: ReadonlySet<string> = new Set(["market", "kin", "work", "pilgrims", "migrants", "caravan", "tourney"]);

/** Is this day a black day at a place (its culture's)? */
export function blackDay(realm: Realm, site: string, day: number): boolean {
  if (!config.society.learning) return false;
  const c = cultureAt(realm, site);
  if (!c) return false;
  const every = BLACK_EVERY();
  return day % every === Math.floor(unitFor(realm.seed, "black-day", c.id) * every);
}

/** The name a culture gives its black day. */
export function blackName(realm: Realm, site: string): string {
  const c = cultureAt(realm, site);
  const names = ["the black day", "the crow's day", "the day of the broken wheel", "the widow's day", "the day the well went dry"];
  return names[Math.floor(unitFor(realm.seed, "black-name", c?.id ?? site) * names.length)]!;
}

/**
 * Will a party not set out today (K10)? Asked by `launch`: on its place's black day, a party of ordinary folk mostly stays home. Counted on
 * the place (`stayed`, `black`) for the view and the talk.
 */
export function staysForOmen(realm: Realm, kind: string, from: string, leader: string, day: number): boolean {
  if (!PUT_OFF.has(kind) || !blackDay(realm, from, day)) return false;
  if (unitFor(realm.seed, "omen-refuse", leader, day) >= REFUSE()) return false;
  const soc = (realm.society ??= {}) as Record<string, unknown>;
  const st = soc.learning as { places?: Record<string, { stayed?: number; black?: number }>; counts?: Record<string, number> } | undefined;
  const pl = st?.places?.[from];
  if (pl) {
    if (pl.black !== day) pl.stayed = 0;
    pl.black = day;
    pl.stayed = (pl.stayed ?? 0) + 1;
  }
  if (st?.counts) st.counts["stayed-for-omen"] = (st.counts["stayed-for-omen"] ?? 0) + 1;
  realm.stats["omen_stayed"] = (realm.stats["omen_stayed"] ?? 0) + 1;
  return true;
}
