import type { PlayerState } from "../../npc/types.js";
import { knob } from "../../catalog/tuning.js";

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
  /** The place's crown (id), and whether it was at war, as seen. */
  kingdomId?: string | null;
  atWar?: boolean;
  /** What a few staples cost at its market that day (copper), as seen. */
  prices?: Record<string, number>;
  /** Its faith, as its temple and folk showed it (N74 step 1): "the Lantern Church, of the Lantern". */
  faith?: string | null;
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
  /** What news of it last told them of its crown and of war (borders and wars as last heard), dated. */
  told?: { day: number; kingdom?: string | null; war?: boolean };
  /** News of it they have heard (refs, newest last; a few). */
  news?: string[];
  /** Dungeon mouths near it that were found in play and that the player has heard of (N63): the map shows those and no others. */
  dungeons?: string[];
}

export interface PersonNote {
  name: string;
  /** The day they first met in person, if they have. */
  met?: number;
  /** The day the player first heard of them. */
  heard: number;
  /** What they are, as known ("a smith", "captain of the Rat Kings"). */
  what?: string;
  /** Their family as known ("married to Ada Fell", "child of ..."), and whom they're sworn to, as of the day the player learned it. */
  kin?: string[];
  side?: string;
  /** Where the player last knew them to be, when, how they learned it, how sure (0..1). */
  last?: { site: string | null; day: number; how: string; sure: number; dead?: boolean };
}

/** People kept (the oldest-heard go first past it); places are few enough to keep them all. */
export const PEOPLE_MAX = knob("known.people_max", 300, [0, 1200], "People kept (the oldest-heard go first past it); places are few enough to keep them all.", { int: true });
/** News refs kept per place. */
export const PLACE_NEWS = knob("known.place_news", 6, [0, 24], "News refs kept per place.", { int: true });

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

/** The player hears of a dungeon mouth near a place (N63). */
export function hearOfDungeon(p: PlayerState, near: string, dungeon: string): void {
  const n = (placesOf(p)[near] ??= {});
  const list = (n.dungeons ??= []);
  if (!list.includes(dungeon)) list.push(dungeon);
}

/** A place founded in play that the player has neither been to nor heard of yet: not on their map, and no one names it at an inn (N63). */
export function unheardNew(p: Pick<PlayerState, "places" | "site">, site: string, founded: boolean): boolean {
  return founded && placeKnown(p, site) === null;
}

/** The player hears news of a place: the ref goes on its page. */
export function placeNews(p: PlayerState, site: string, ref: string): void {
  const n = (placesOf(p)[site] ??= {});
  const list = (n.news ??= []);
  if (list.includes(ref)) return;
  list.push(ref);
  if (list.length > PLACE_NEWS()) list.splice(0, list.length - PLACE_NEWS());
}

/** The player hears of a person, or of where they are. A later, or surer, word moves their last known place. */
export function hearOfPerson(p: PlayerState, id: string, name: string, day: number, at?: { site: string | null; how: string; sure: number; dead?: boolean }, met = false): void {
  const people = peopleOf(p);
  const n = (people[id] ??= { name, heard: day });
  if (met && n.met === undefined) n.met = day;
  if (at && (!n.last || n.last.day < day || (n.last.day === day && n.last.sure <= at.sure))) n.last = { site: at.site, day, how: at.how, sure: at.sure, ...(at.dead ? { dead: true } : {}) };
  const ids = Object.keys(people);
  if (ids.length > PEOPLE_MAX()) {
    const drop = ids.filter((x) => x !== id).sort((a, b) => (people[a]!.last?.day ?? people[a]!.heard) - (people[b]!.last?.day ?? people[b]!.heard) || (a < b ? -1 : 1));
    for (const x of drop.slice(0, ids.length - PEOPLE_MAX())) delete people[x];
  }
}

/** What the player learned of a person besides where they are: what they are, their family, whom they're sworn to (newer facts replace older ones). */
export function learnOfPerson(p: PlayerState, id: string, facts: { what?: string | undefined; kin?: string[] | undefined; side?: string | undefined }): void {
  const n = p.people?.[id];
  if (!n) return;
  if (facts.what) n.what = facts.what;
  if (facts.kin && facts.kin.length > 0) n.kin = facts.kin.slice(0, 4);
  if (facts.side) n.side = facts.side;
}

/** The player hears of a place's crown or of war there (only ever moves forward in time). */
export function hearOfBorder(p: PlayerState, site: string, day: number, told: { kingdom?: string | null; war?: boolean }): void {
  const n = (placesOf(p)[site] ??= {});
  if (n.told && n.told.day > day) return;
  n.told = { ...(n.told ?? {}), day, ...told };
}

/** Words for how sure, from accuracy. */
export const sureWords = (a: number): string => (a >= 0.95 ? "certain" : a >= 0.8 ? "fairly sure" : a >= 0.6 ? "a rumour" : "doubtful");

/** A kingdom's laws as the player read them posted in one of its places (N74 step 1): where, when, and each law in words. */
export interface LawsSeen {
  day: number;
  site: string;
  laws: Array<[label: string, words: string]>;
}
