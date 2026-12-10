import type { PersonRow } from "../../store/peopleStore.js";
import { modifier } from "../dice.js";
import { ITEM_TIERS, type ItemTier } from "../items.js";
import { mayEnter } from "../leisure/contests.js";
import type { GameDef } from "../leisure/games.js";
import { rowEntrant } from "../leisure/people.js";
import { policyOf } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";

/**
 * How hard a board job is, as the guild's grade (G → SSS), and what it should pay for that grade. A job's rank comes from what it asks of
 * whoever takes it, not from a fixed letter:
 *
 * - **A champion's job**: how big the festival is (a city's or a capital's draws more and better rivals from more people) and how good the
 *   best of the place's own people is at that game (a hunter who shoots every day at the archery, a strong labourer at the wrestling).
 * - **A runaway's bounty**: how far the runaway is making for (days on the road to get there first), whether the refuge's crown shelters
 *   them (its guards stand with the runaway, not the catcher), and whether the runaway can fight.
 *
 * Every rank has a least pay (`PAY_FLOOR`): a board job is topped up to it where the place can afford it, and a champion's job a place
 * can't pay for at its rank is not posted (a poor town doesn't hire a champion for 5 copper).
 */

/** The least a job of each grade pays: twice the grade below. */
export const PAY_FLOOR: Record<ItemTier, number> = { G: 10, F: 20, E: 40, D: 80, C: 160, B: 320, A: 640, S: 1280, SS: 2560, SSS: 5120 };

export const RANK = {
  /** A champion's festival: the place's size, in grade steps. */
  festival: { town: 0, city: 1, capital: 2 } as Record<string, number>,
  /** The best rival's edge at the game (attribute modifier + twice the skill): one step at this, two at the second. */
  rival: [5, 9] as const,
  /** Days on the road to the refuge: one step at this, two at the second. */
  roadDays: [5, 9] as const,
  /** Share of the place's coffers a champion's pay may take. */
  championPurse: 0.06,
  /** Share of the place's coffers it tops another job up from, to its grade's least pay. */
  topUpPurse: 0.1,
} as const;

/** A grade so many steps above F (G is a step below). */
export const stepsAboveF = (steps: number): ItemTier => ITEM_TIERS[Math.max(0, Math.min(ITEM_TIERS.length - 1, 1 + steps))]!;

const stepsFor = (x: number, at: readonly [number, number]): number => (x >= at[1] ? 2 : x >= at[0] ? 1 : 0);

/** The best edge any of the place's people would bring to the game (0 with nobody who may enter). */
export function bestRival(rows: PersonRow[], g: GameDef, day: number): number {
  let best = 0;
  for (const r of rows) {
    if (!mayEnter(g, r, day)) continue;
    const e = rowEntrant(r, day);
    const edge = modifier(e.attrs[g.resolve.attribute] ?? 10) + 2 * (g.resolve.skill ? (e.skills[g.resolve.skill] ?? 0) : 0);
    if (edge > best) best = edge;
  }
  return best;
}

/** A champion's job's grade: the festival's size and the best rival there. */
export function championTier(s: Pick<Settlement, "kind">, rival: number): ItemTier {
  return stepsAboveF((RANK.festival[s.kind] ?? 0) + stepsFor(rival, RANK.rival));
}

/** The road to the refuge, in days (as the runaway goes it). */
export const roadDays = (from: Pick<Settlement, "pos">, to: Pick<Settlement, "pos">): number => Math.max(2, Math.ceil(Math.hypot(from.pos.x - to.pos.x, from.pos.y - to.pos.y) / 120));

/** A runaway's bounty's grade: the road, the refuge's law, the runaway's own fight. */
export function runawayTier(realm: Realm, o: { from: Settlement; to?: Settlement; kingdom: string; runaway: PersonRow; day: number }): ItemTier {
  let steps = 0;
  if (o.to) {
    steps += stepsFor(roadDays(o.from, o.to), RANK.roadDays);
    if (o.to.kingdom && policyOf(realm, o.to.kingdom, `runaways:${o.kingdom}`, o.day) === "shelter") steps += 1;
  }
  const e = rowEntrant(o.runaway, o.day);
  if (modifier(e.attrs.strength ?? 10) + 2 * Math.max(e.skills.one_handed ?? 0, e.skills.unarmed ?? 0) >= 5) steps += 1;
  return stepsAboveF(steps);
}

/** A job's pay for its grade: what it would pay, topped up to the grade's least where the place's coffers allow. */
export function payForTier(tier: string, wanted: number, treasury: number): number {
  const floor = PAY_FLOOR[tier as ItemTier] ?? 0;
  return Math.max(wanted, Math.min(floor, Math.floor(Math.max(0, treasury) * RANK.topUpPurse)));
}
