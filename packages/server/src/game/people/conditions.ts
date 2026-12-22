import { atWar, FAMINE, UNSAFE_DAYS } from "../realm/economy.js";
import { crowding, housesOf } from "../realm/houses.js";
import type { CasualtyOrder, Realm, Settlement } from "../realm/types.js";
import { factionDays, type FactionDay } from "../office/recruit.js";
import { vacantAt } from "../office/appoint.js";
import { seasonOf } from "../weather.js";
import { hopeAt, orderAt } from "../unrest/hope.js";
import { diseaseOf, nursedFactor, outbreakAt, plagueAt } from "../epidemic/model.js";
import { squalorOf } from "../upkeep/model.js";
import { packsNear } from "../realm/packIndex.js";
import { knob } from "../../catalog/tuning.js";

/**
 * A place's conditions on a day (N25): the part of the realm's state the lives of its people depend on.
 * `realmDay` runs first; then one of these is written per place per day (the `site_days` table), and both a
 * day's step and a lazy catch-up read them, so a day worked out later gives the result it would have
 * given on the day. Everything a step needs from outside the place's own people is in here.
 */
export interface SiteDay {
  food: number;
  prosperity: number;
  /** 0 (fed) to 1 (starving). */
  famine: number;
  /** People per house against what the place is built for. */
  crowding: number;
  houses: number;
  /** Raided in the last two days, at war, wolves at the door: what unsettles a place. */
  raided: boolean;
  atWar: boolean;
  besieged: boolean;
  beasts: boolean;
  /** 0..1; how many are sick of an outbreak (N61). */
  plague: number;
  /** A sick person's chance a day of dying of it (N61: the disease's mortality over its sick days), and its name for the record. */
  plagueRate?: number;
  disease?: string;
  /** Deaths ordered by fights on this day, for the step to pick the dead among the place's people. */
  casualties: Array<Pick<CasualtyOrder, "cause" | "count" | "event" | "killer" | "war" | "side" | "who">>;
  /** The factions that recruit here (seated or with a branch), as they stood on the day (N69): what asking townsfolk to join reads. */
  factions?: Record<string, FactionDay>;
  /** The posts of the place and its seated factions standing empty after the realm's day (N69): what its own day fills from its townsfolk. */
  vacant?: string[];
  /** The season (N30), and how the last harvest went (this year's once judged on the first day of winter, else last year's). */
  season?: string;
  harvest?: "poor" | "normal" | "good";
  /** The place's mood (N36): the six numbers, 0..100. */
  mood?: { grief: number; fear: number; anger: number; joy: number; hope: number; unease: number };
  /** The kingdom's order laws today (N58): a curfew from dusk, a crackdown by the watch. Set only when in force. */
  curfew?: boolean;
  crackdown?: boolean;
  /** How dirty the place is (N71), 0..1: illness, robbery and N61's outbreaks read it. Set only when above 0. */
  squalor?: number;
  /** Hope among the place's slaves (N59), 0..1: a refuge known of, escapes and raids heard of. Set only where there are slaves. */
  hope?: number;
}

/** Days of conditions kept behind the day (the admin chart, a margin for catching up, and a review's look back), more for lazy places that are behind. */
export const KEEP_DAYS = knob("people.keep_days", 60, [0, 240], "Days of conditions kept behind the day (the admin chart, a margin for catching up, and a review's look back), more for lazy places that are behind.", { int: true });

/** A place with nothing on record for a day (a place newly alive, or a day pruned): ordinary times. */
export const NEUTRAL_DAY: SiteDay = { food: 50, prosperity: 50, famine: 0, crowding: 1, houses: 1, raided: false, atWar: false, besieged: false, beasts: false, plague: 0, casualties: [] };

const round = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** The worst outbreak's death rate and name (N61), where there is one. */
function plagueFields(realm: Realm, site: string, day = realm.day): Pick<SiteDay, "plagueRate" | "disease"> {
  const o = outbreakAt(realm, site);
  if (!o || o.share <= 0) return {};
  const d = diseaseOf(o.disease);
  return { plagueRate: round3((d.mortality / d.infectiousDays) * nursedFactor(o, day)), disease: d.name };
}

/** The conditions of a settlement on a day, from the realm as it stands after the day's realm step. */
export function conditionsOf(realm: Realm, s: Settlement, day: number, casualties: CasualtyOrder[] = []): SiteDay {
  const war = atWar(realm, s);
  const recentlyRaided = s.lastRaided !== undefined && day - s.lastRaided <= 2;
  return {
    food: round(s.food),
    prosperity: round(s.prosperity),
    // A floor on the hunger of a famine, so a place just under the line still loses people.
    famine: s.food < FAMINE() ? round(0.35 + (0.65 * (FAMINE() - s.food)) / FAMINE()) : 0,
    crowding: round(crowding(s)),
    houses: housesOf(s),
    raided: s.lastRaided !== undefined && day - s.lastRaided <= UNSAFE_DAYS(),
    atWar: war,
    besieged: war && recentlyRaided,
    beasts: packsNear(realm, s.id).some((p) => p.count >= p.cap * 0.7),
    plague: round3(plagueAt(realm, s.id)),
    ...plagueFields(realm, s.id, day),
    casualties: casualties.map((c) => ({ cause: c.cause, count: c.count, event: c.event, ...(c.killer ? { killer: c.killer } : {}), ...(c.war ? { war: c.war, side: c.side } : {}), ...(c.who ? { who: c.who } : {}) })),
    factions: factionDays(realm, s.id, day),
    vacant: vacantAt(realm, s.id),
    season: seasonOf(day),
    harvest: s.harvest?.yield ?? s.harvest?.last ?? "normal",
    ...(s.mood ? { mood: { grief: s.mood.grief ?? 0, fear: s.mood.fear ?? 0, anger: s.mood.anger ?? 0, joy: s.mood.joy ?? 0, hope: s.mood.hope ?? 0, unease: s.mood.unease ?? 0 } } : {}),
    ...orderFields(realm, s.id, day),
    ...(squalorOf(s) > 0 ? { squalor: round(squalorOf(s)) } : {}),
  };
}

function orderFields(realm: Realm, site: string, day: number): Pick<SiteDay, "curfew" | "crackdown" | "hope"> {
  const o = orderAt(realm, site, day);
  const hope = hopeAt(realm, site, day);
  return { ...(o.curfew ? { curfew: true } : {}), ...(o.crackdown ? { crackdown: true } : {}), ...(hope > 0 ? { hope } : {}) };
}
