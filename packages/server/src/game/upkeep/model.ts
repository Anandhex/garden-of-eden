import type { Settlement } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Upkeep and neglect (N71): how well a place is kept, one number on the settlement (`care`, 0..100): swept streets, mended
 * roofs, clear drains, lit lanes. Whoever runs the place spends on it from the treasury (a greedy head less), its well-off
 * residents now and then pay for a street or a drain, and its people sweep their own doorsteps (more when they are doing well);
 * crowding, winter, raids and war wear it down. Below the squalid line a place grows dirty, and that is read by:
 *
 * - its prosperity (realm/economy.ts) and its mood (an uneasy place, mood/model.ts);
 * - crime: the thieves' guild works more and is seen less (thieves/crime.ts), and in its back lanes the desperate rob their
 *   neighbours (upkeep/day.ts);
 * - grievances against the head who let it go (upkeep/day.ts), which N56's bands count;
 * - sickness: more illness deaths now (people/step.ts), and N61's outbreaks read `squalorOf` for their spread and starts.
 *
 * Kept on the settlement, so a place lived in by rows and one where people are a number are kept and worn the same way.
 */

/** Where every place starts: worn in places, but nobody's ashamed of it. */
export const CARE_START = knob("upkeep.care_start", 65, [0, 260], "Upkeep and neglect (N71): how well a place is kept, one number on the settlement (`care`, 0..100): swept streets, mended roofs, clear drains, lit lanes. Whoever runs the place spends on it from the treasury (a greedy head less), its...", { int: true });
/** Under this a place is dirty: squalor rises from 0 here to 1 at 0. */
export const SQUALID = knob("upkeep.squalid", 50, [0, 200], "Under this a place is dirty: squalor rises from 0 here to 1 at 0.", { int: true });
/** Under this it is filthy, and that is news. */
export const FILTHY = knob("upkeep.filthy", 30, [0, 120], "Under this it is filthy, and that is news.", { int: true });

/** How well the place is kept, 0..100. */
export const careOf = (s: Pick<Settlement, "care">): number => s.care ?? CARE_START();

/** How dirty a place is, 0 (kept) to 1 (filthy and falling down). */
export function squalorOf(s: Pick<Settlement, "care">): number {
  const c = careOf(s);
  return c >= SQUALID() ? 0 : Math.min(1, (SQUALID() - c) / SQUALID());
}

/** In words, for the admin, the talkers and the news. */
export function careWords(c: number): string {
  if (c >= 80) return "well kept";
  if (c >= SQUALID()) return "worn but kept";
  if (c >= FILTHY()) return "dirty and going to ruin";
  return "filthy, its lanes heaped with refuse";
}

/** The care line of the place the world's player is in (what its talkers know of it), or null. */
export function careLineHere(world: object): string | null {
  const w = world as { realm?: { settlements: Record<string, Settlement> } | null; player?: { site?: string } };
  const s = w.realm && w.player?.site ? w.realm.settlements[w.player.site] : undefined;
  return s ? careLine(s) : null;
}

/** A line for a place's talkers (plans README §26): only when the place has gone dirty (a kept place goes without saying). */
export function careLine(s: Pick<Settlement, "name" | "care">): string | null {
  const c = careOf(s);
  if (c >= SQUALID()) return null;
  return c >= FILTHY()
    ? `${s.name}'s streets have gone dirty and its roofs leak: nobody pays to keep them, and there's more thieving in the lanes.`
    : `${s.name} is filthy: refuse heaped in the lanes, drains choked, houses falling in, and robbery after dark.`;
}
