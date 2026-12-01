import type { PlayerState } from "../../npc/types.js";

/**
 * What the player knows of places and people (N65): one record per place they have been to or heard of, and per person they have met or
 * heard of, each fact dated and sourced. The player's pages (view/known/) are built from these and from `player.known` only, never from
 * the truth: a place's head is the one they saw or were told of, a person is where the player last heard they were.
 *
 * Kept on the player (`player.places`, `player.people`); written by game/known/day.ts when the player arrives somewhere, sees a place's
 * day, or learns a piece of news.
 */
export interface PlaceSeen {
  day: number;
  head: string | null;
  kingdom: string | null;
  population: number;
  /** "plenty", "enough", "short", "famine": how the market looked. */
  food: string;
  /** "thriving", "getting by", "poor". */
  fortune: string;
  /** The mood that showed (N36), or null on an ordinary day. */
  mood: string | null;
  /** Packs, gangs, sickness, a fallen state, as seen. */
  dangers: string[];
  /** The numbers the realm tab shows, as they were that day. */
  prosperity?: number;
  stores?: number;
  treasury?: number;
}

export interface PlaceNote {
  /** First heard of (day, and who or what told them). Places they started in or walked into have no `heard`. */
  heard?: { day: number; from: string };
  /** The last day they were there. */
  visited?: number;
  /** What they saw there, as of the last visit. */
  seen?: PlaceSeen;
  /** News of it they have heard (refs, newest last; a few). */
  news?: string[];
}

export interface PersonNote {
  name: string;
  /** The day they first met in person, if they have. */
  met?: number;
  /** The day the player first heard of them. */
  heard: number;
  /** Where the player last knew them to be, when, how they learned it, how sure (0..1). */
  last?: { site: string | null; day: number; how: string; sure: number; dead?: boolean };
}

/** People kept (the oldest-heard go first past it); places are few enough to keep them all. */
export const PEOPLE_MAX = 300;
/** News refs kept per place. */
export const PLACE_NEWS = 6;

export const placesOf = (p: PlayerState): Record<string, PlaceNote> => (p.places ??= {});
export const peopleOf = (p: PlayerState): Record<string, PersonNote> => (p.people ??= {});

/** How the player stands with a place on their map: been there, heard of it, or never. */
export function placeKnown(p: Pick<PlayerState, "places" | "site">, site: string): "visited" | "heard" | null {
  if (p.site === site) return "visited";
  const n = p.places?.[site];
  if (!n) return null;
  return n.visited !== undefined ? "visited" : "heard";
}

/** The player hears of a place (kept as the first time and who said so). */
export function hearOfPlace(p: PlayerState, site: string, day: number, from: string): boolean {
  const n = (placesOf(p)[site] ??= {});
  if (n.heard || n.visited !== undefined) return false;
  n.heard = { day, from };
  return true;
}

/** The player hears news of a place: the ref goes on its page. */
export function placeNews(p: PlayerState, site: string, ref: string): void {
  const n = (placesOf(p)[site] ??= {});
  const list = (n.news ??= []);
  if (list.includes(ref)) return;
  list.push(ref);
  if (list.length > PLACE_NEWS) list.splice(0, list.length - PLACE_NEWS);
}

/** The player hears of a person, or of where they are. A later, or surer, word moves their last known place. */
export function hearOfPerson(p: PlayerState, id: string, name: string, day: number, at?: { site: string | null; how: string; sure: number; dead?: boolean }, met = false): void {
  const people = peopleOf(p);
  const n = (people[id] ??= { name, heard: day });
  if (met && n.met === undefined) n.met = day;
  if (at && (!n.last || n.last.day < day || (n.last.day === day && n.last.sure <= at.sure))) n.last = { site: at.site, day, how: at.how, sure: at.sure, ...(at.dead ? { dead: true } : {}) };
  const ids = Object.keys(people);
  if (ids.length > PEOPLE_MAX) {
    const drop = ids.filter((x) => x !== id).sort((a, b) => (people[a]!.last?.day ?? people[a]!.heard) - (people[b]!.last?.day ?? people[b]!.heard) || (a < b ? -1 : 1));
    for (const x of drop.slice(0, ids.length - PEOPLE_MAX)) delete people[x];
  }
}

/** Words for how sure, from accuracy. */
export const sureWords = (a: number): string => (a >= 0.95 ? "certain" : a >= 0.8 ? "fairly sure" : a >= 0.6 ? "a rumour" : "doubtful");
