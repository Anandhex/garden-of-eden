/**
 * What a townsperson's body wants (N128): food, water, rest and warmth, 100 (well) to 0, as the player's. They are not kept anywhere: they
 * follow from the day someone has (when they slept, ate, drank, sat by a fire or stood in the snow) and from what their house has in it, so
 * they are the same wherever they are worked out, and always fit what the person is seen to do. The day follows them back (crowd.ts `tend`).
 */

export interface FolkNeeds {
  food: number;
  water: number;
  rest: number;
  warm: number;
}

/** What a house is short of today. A house not listed has food in the larder, some coin and a fire. */
export interface HomeStore {
  /** Nothing in the larder. */
  bare?: true;
  /** No coin to eat out with. */
  broke?: true;
  /** No wood for the hearth in the cold months. */
  cold?: true;
}

/** A stretch of someone's day, as far as their body is concerned. */
export interface Stretch {
  doing: string;
  /** Under a roof; and that roof their own. */
  indoors: boolean;
  athome: boolean;
}

export interface NeedsDay {
  weather: string;
  season?: string;
  /** What each house is short of, by building. Unset: needs are not followed here. */
  homes?: Record<number, HomeStore>;
}

/** Below this a need is felt: they do something about it if they can, and it shows. */
export const FELT = 30;

/** A festival feeds whoever comes. */
const EATS = /\b(meal|supper|dinner|dining|eating|at the (festival|feast))\b/;
const DRINKS = /\bdrinking\b|\bat the well\b|\bfetching water\b/;
const EASY = /\b(rest|resting|ease|break|sitting|sheltering|sickbed|at home|day of rest)\b/;
const HEARTH = /\bby the (fire|hearth)\b/;
export const asleep = (doing: string): boolean => doing === "asleep" || doing === "ill in bed";

const clamp = (n: number): number => Math.max(0, Math.min(100, n));

/** How cold it is out of doors, in steps: 0 mild, nearly 4 a snowstorm in a winter night. */
export function coldOut(d: NeedsDay, minute: number): number {
  if (d.season === "summer") return 0;
  const c = (d.season === "winter" ? 1.5 : 0) + (d.weather === "snow" ? 1.2 : d.weather === "storm" ? 1 : d.weather === "rain" ? 0.6 : 0) + (minute >= 20 * 60 || minute < 5 * 60 ? 0.8 : 0);
  return c < 1 ? 0 : c;
}

/** How someone is as the day turns: asleep since the evening, or up on the night watch. */
export function atMidnight(first: Stretch, d: NeedsDay, house: HomeStore | undefined): FolkNeeds {
  const cold = !!house?.cold && coldOut(d, 0) > 0;
  return { food: house?.bare ? (house.broke ? 38 : 45) : 75, water: 70, rest: asleep(first.doing) ? 58 : 85, warm: cold ? 50 : 90 };
}

/** What coming to a new part of the day gives: a meal, a drink. `up`: they have just got out of bed. */
export function begins(n: FolkNeeds, s: Stretch, up: boolean, house: HomeStore | undefined): void {
  const own = s.athome && !!house?.bare;
  if (EATS.test(s.doing)) {
    n.food = clamp(n.food + (own ? 8 : 45));
    n.water = clamp(n.water + 35);
  } else if (up || (s.athome && s.indoors && !asleep(s.doing) && n.food < 60)) {
    // Bread and a drink before the day, or something out of the larder on coming home.
    if (!own) n.food = clamp(n.food + 30);
    n.water = clamp(n.water + 35);
  }
  if (DRINKS.test(s.doing)) n.water = clamp(n.water + 50);
}

/** Some minutes of it go by. */
export function lives(n: FolkNeeds, s: Stretch, minute: number, minutes: number, d: NeedsDay, house: HomeStore | undefined): void {
  const h = minutes / 60;
  const bed = asleep(s.doing);
  const hot = d.season === "summer" && !s.indoors && !["rain", "storm"].includes(d.weather) && minute > 9 * 60 && minute < 19 * 60;
  n.food = clamp(n.food - (bed ? 1.5 : 4.5) * h);
  n.water = clamp(n.water - (bed ? 1.5 : hot ? 9 : 5) * h);
  n.rest = clamp(n.rest + (bed ? 9 : EASY.test(s.doing) ? 1 : -6) * h);
  const cold = coldOut(d, minute);
  const fire = s.indoors ? !(s.athome && house?.cold) || HEARTH.test(s.doing) : HEARTH.test(s.doing);
  if (fire) n.warm = clamp(n.warm + 45 * h);
  // A cold room is out of the wind, and there are blankets.
  else if (cold > 0) n.warm = clamp(n.warm - cold * (s.indoors ? (bed ? 0.8 : 2) : 3) * h);
  else n.warm = clamp(n.warm + 15 * h);
}

/** What they feel, in words, the worst first; none when they are well. */
export function feels(n: FolkNeeds): string[] {
  const l: Array<[number, string, string]> = [[n.food, "hungry", "starving"], [n.water, "thirsty", "parched"], [n.rest * 1.4, "tired", "worn out"], [n.warm, "cold", "frozen through"]];
  return l.filter(([v]) => v < FELT).sort((a, b) => a[0] - b[0]).map(([v, some, bad]) => (v < 10 ? bad : some));
}
