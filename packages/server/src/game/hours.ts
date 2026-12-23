import { unitFor } from "./dice.js";

/**
 * The hour things happen at (N122). Nothing in the world keeps an appointment nobody made: a thing happens somewhere in the part of the day
 * it belongs to (a theft mostly after dark, a wedding by day, a birth whenever it comes), at a minute drawn afresh for the place, the day
 * and the thing. Only what people have agreed on (a service, a court, a market) comes round at about the same time, and even that not to
 * the minute. Pure: the same world has the same hours, whoever asks and whenever.
 */

/** Parts of the day (hours, may run past midnight) and how much of the thing falls in each. */
type Windows = ReadonlyArray<readonly [from: number, to: number, weight?: number]>;

const ANY: Windows = [[0, 24]];
const AWAKE: Windows = [[6, 23]];
const DAY: Windows = [[8, 18]];
const EVENING: Windows = [[17, 23]];
const NIGHT: Windows = [[20, 28, 3], [8, 20, 1]];

/** When a kind of thing happens, where it is not simply while people are awake. */
export const HOURS: Readonly<Record<string, Windows>> = {
  // Whenever it comes.
  birth: ANY, stillbirth: ANY, death: ANY, "family-death": ANY, fire: ANY, flood: ANY, plague: ANY, miscarriage: ANY,
  // In the dark, mostly.
  theft: NIGHT, "theft-caught": NIGHT, sabotage: NIGHT, burned: NIGHT, runaway: NIGHT, elopement: NIGHT, kidnapped: NIGHT, poached: NIGHT, exposure: NIGHT, "secret-love": EVENING, orphaned: ANY,
  // By daylight.
  marriage: [[9, 15]], wedding: [[9, 15]], funeral: [[9, 16]], "guild-burial": [[9, 16]], naming: DAY, "will-read": DAY, market: DAY, charter: DAY, moved: [[6, 14]], move: [[6, 14]], migration: [[6, 14]], levied: [[7, 17]],
  evicted: DAY, seizure: DAY, "goods-seized": DAY, "tax-revolt": DAY, stocks: DAY, "elders-council": DAY, service: [[7, 11]], alms: [[9, 15]], "visit-kin": [[9, 20]], contest: [[11, 18]], football: [[12, 18]], "town-game": [[12, 18]],
  "street-show": [[10, 20]], "child-lost": [[10, 18]], loan: DAY, "debt-bondage": DAY, manumission: DAY, "home-for-harvest": DAY, "stones-carted": DAY,
  // Of an evening.
  "wedding-feast": [[15, 23]], gamble: [[18, 24]], "cheat-caught": [[18, 24]], "street-brawl": [[16, 25]], courtship: [[14, 23]], dance: [[18, 24]], song: [[17, 23]], festival: [[12, 23]],
};

/** An hour of the day (0 to 23) for a thing of this kind, from a roll in [0, 1). */
export function hourOf(kind: string, roll: number): number {
  const windows = HOURS[kind] ?? AWAKE;
  let r = roll * windows.reduce((a, [f, t, w = 1]) => a + (t - f) * w, 0);
  for (const [f, t, w = 1] of windows) {
    const span = (t - f) * w;
    if (r < span) return Math.floor(f + r / w) % 24;
    r -= span;
  }
  return 12;
}

/** A minute between two, for a thing at a place on a day. */
export const minuteFor = (seed: number, from: number, to: number, ...key: Array<string | number>): number => Math.floor(from + unitFor(seed, "minute", ...key) * (to - from));
