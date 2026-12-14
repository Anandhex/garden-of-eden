import type { WorldStore } from "../db.js";
import { streamFor, type Rng } from "../dice.js";
import { raiseRow } from "../office/rising.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { makeFigure, type NewFigure } from "./figures.js";
import type { Figure, Realm } from "./types.js";
import { knob } from "../../catalog/tuning.js";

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

const GROWN = knob("realm.grown", 16, [0, 64], "GROWN in game/realm/crowd.ts", { int: true });

/** Who of a place could step forward: alive, at home, grown, not yet a figure or a talking NPC, best fits first. */
function pool(store: WorldStore, site: string, day: number, jobs: readonly string[]): PersonRow[] {
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.figure && !r.persona && r.job !== "child" && (day - r.born_day) / config.daysPerYear >= GROWN());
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
  /** Only those it must be (a mages' guild's founder has the gift): nobody steps forward if none fits. */
  only?: (r: PersonRow) => boolean;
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
  const rows = pool(store, c.site, day, c.jobs ?? []).filter((r) => !c.only || c.only(r));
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

/**
 * A named townsperson of a place raised to a figure now (N75: a ruler's own child, grown). A lazy place is caught up first, as for
 * `fromCrowd`. Null where the place's people are a count, or the person cannot rise.
 */
export function raiseAt(realm: Realm, site: string, rowId: string, day: number, why: string): Figure | null {
  if (!rowsAt(site)) return null;
  const { store } = source!;
  ready(realm, store, site, day);
  return raiseRow(realm, store, rowId, day, why, { tally: "crowd_risen" });
}

export interface Hands {
  /** The place they come from. */
  site: string;
  /** How many are wanted (fewer when there aren't so many). */
  n: number;
  /** Jobs that suit, best first; anyone grown will do after them. */
  jobs?: readonly string[];
  /** Row ids already taken (hired elsewhere, the people the job is against). */
  exclude?: ReadonlySet<string>;
  /** Names the call, with the place and the day: "fire:12:ashby", "guards:fig_3:40". */
  ref: string;
  /** Only those who can do the job (a guild's own mages for a crown that hires them). */
  only?: (r: PersonRow) => boolean;
}

/**
 * Some of a place's people called on for a job that doesn't make them figures: a fire's bucket line, a noble's hired guards, a man paid to
 * do a beating (user rule 2026-12-01: every NPC has an id). Rows by id, the best fits first and the day's dice among the next best, so a
 * replay calls the same people. Only where the place's people are rows today (`rowsAt`); null where they are a number, and the caller
 * keeps its count there. A lazy place is brought up to yesterday first, as for `fromCrowd`.
 */
export function crowdHands(realm: Realm, day: number, h: Hands): PersonRow[] | null {
  if (!rowsAt(h.site)) return null;
  const { store } = source!;
  ready(realm, store, h.site, day);
  return pickHands(pool(store, h.site, day, h.jobs ?? []), realm.seed, day, h);
}

/** `crowdHands` on rows already at hand (a place's own day, where they're current): the same pick. */
export function handsFrom(rows: readonly PersonRow[], seed: number, day: number, h: Hands): PersonRow[] {
  const grown = rows.filter((r) => r.site === h.site && r.death === null && !r.away && !r.figure && !r.persona && r.job !== "child" && (day - r.born_day) / config.daysPerYear >= GROWN());
  const jobs = h.jobs ?? [];
  const fit = (r: PersonRow) => (jobs.includes(r.job) ? 2 - jobs.indexOf(r.job) / Math.max(1, jobs.length) : 0);
  return pickHands(grown.sort((a, b) => fit(b) - fit(a) || (a.id < b.id ? -1 : 1)), seed, day, h);
}

function pickHands(sorted: PersonRow[], seed: number, day: number, h: Hands): PersonRow[] {
  const free = sorted.filter((r) => !h.exclude?.has(r.id) && (!h.only || h.only(r)));
  // From the best twice as many as wanted, the dice pick the ones who come (named by the call).
  const best = free.slice(0, Math.max(h.n, 0) * 2);
  const rng = streamFor(seed, "hands", h.ref, day);
  const out: PersonRow[] = [];
  while (out.length < h.n && best.length > 0) out.push(best.splice(Math.floor(rng() * best.length), 1)[0]!);
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}
