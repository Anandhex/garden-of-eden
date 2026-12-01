import type { WorldStore } from "../db.js";
import { streamFor, type Rng } from "../dice.js";
import { raiseRow } from "../office/rising.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { makeFigure, type NewFigure } from "./figures.js";
import type { Figure, Realm } from "./types.js";

/**
 * Someone steps out of the crowd (plans README section 21, user rule 2026-12-01: every NPC has an id and is tracked). Where a
 * place's people are rows, "someone from the crowd" is one of them: a fighter who made a name in a fight, a gang's new followers,
 * a founder, an heir, a captain, a priest is a real townsperson raised to a figure (`raiseRow`, both links kept), picked by job,
 * age and the day's dice. Never a figure made from nothing. Only where nobody's people are rows (no database) is a new figure made,
 * as before, and it has its id.
 *
 * The realm's day reads a place's rows, so a lazy place is brought up to yesterday first (`ready`, set by the people's day): it is the
 * same row whether the place was lived day by day or is worked out now (issue #6).
 */
interface Source {
  realm: Realm;
  store: WorldStore;
  live: ReadonlySet<string>;
  day: number;
}
let source: Source | null = null;

/** Brings a place's people up to `day - 1` (people/world.ts registers `catchUp`; the realm can't import it). */
let ready: (realm: Realm, store: WorldStore, site: string, day: number) => void = () => {};
export function registerCrowdReady(fn: typeof ready): void {
  ready = fn;
}

/** Run the realm's day with its people's rows at hand. */
export function withCrowd<T>(realm: Realm, store: WorldStore | undefined, live: ReadonlySet<string> | undefined, day: number, fn: () => T): T {
  const was = source;
  source = store && live && live.size > 0 ? { realm, store, live, day } : null;
  try {
    return fn();
  } finally {
    source = was;
  }
}

/** The people table, while the realm's day has one (beasts are rows wherever it does). */
export const crowdStore = (): WorldStore | null => source?.store ?? null;

/** A place whose people are rows today. */
export const rowsAt = (site: string | null | undefined): boolean => !!source && !!site && source.live.has(site);

const GROWN = 16;

/** Who of a place could step forward: alive, at home, grown, not yet a figure or a talking NPC, best fits first. */
function pool(store: WorldStore, site: string, day: number, jobs: readonly string[]): PersonRow[] {
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.figure && !r.persona && r.job !== "child" && (day - r.born_day) / config.daysPerYear >= GROWN);
  const fit = (r: PersonRow) => (jobs.includes(r.job) ? 2 - jobs.indexOf(r.job) / Math.max(1, jobs.length) : 0);
  return rows.sort((a, b) => fit(b) - fit(a) || (a.id < b.id ? -1 : 1));
}

export interface FromCrowd {
  /** The place they come from. */
  site: string;
  /** Jobs that suit, best first (a captain from the guards, a priest from the priests). */
  jobs?: readonly string[];
  /** Why, for their record and the place's event ("made a name in the raid on Ashby"). */
  why: string;
  /** Names the pick, with the place and the day: "hero:raid:12:ashby", "follow:fac_3:1". */
  ref: string;
}

/**
 * One of a place's people raised to a figure for `o` (role, faction, home, renown...), or, where nobody's people are rows, a new
 * figure as before. Null when a place whose people are rows has nobody who could step forward: then nobody does.
 */
export function fromCrowd(realm: Realm, rng: Rng, o: NewFigure, day: number, c: FromCrowd): Figure | null {
  // A place whose people are a number has no rows to pick from: a figure stands for one of them, with an id of its own.
  if (!rowsAt(c.site)) return makeFigure(realm, rng, { ...o, rose: "crowd" }, day);
  const { store } = source!;
  ready(realm, store, c.site, day);
  const rows = pool(store, c.site, day, c.jobs ?? []);
  if (rows.length === 0) return null;
  // The best few fits, then the day's dice among them (named by the pick, so a replay picks the same one).
  const best = rows.slice(0, Math.min(rows.length, 4));
  const r = best[Math.floor(streamFor(realm.seed, "crowd", c.ref, day)() * best.length)]!;
  const f = raiseRow(realm, store, r.id, day, c.why, { tally: "crowd_risen", tier: o.tier });
  if (!f) return null;
  f.role = o.role;
  f.home = o.home;
  if (o.renown !== undefined) f.renown = Math.max(f.renown, o.renown);
  if (o.superior !== undefined) f.superior = o.superior;
  if (o.faction && o.faction !== f.faction) {
    const old = f.faction ? realm.factions[f.faction] : undefined;
    if (old) old.members = old.members.filter((m) => m !== f.id);
    f.faction = o.faction;
    const fac = realm.factions[o.faction];
    if (fac && !fac.members.includes(f.id)) fac.members.push(f.id);
    store.people.update(r.id, { faction: o.faction });
  }
  return f;
}
