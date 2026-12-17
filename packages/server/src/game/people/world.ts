import { lettersDay } from "../follow/letters.js";
import { inSiteDay } from "../realm/ids.js";
import { registerCrowdReady } from "../realm/crowd.js";
import type { KnownEntry } from "../../npc/types.js";
import { storiesDay } from "../stories/detect.js";
import { livenessFor, saveLiveness } from "../stories/liveness.js";
import { dramaDay } from "../stories/drama.js";
import { findCallbacks } from "../stories/callbacks.js";
import { storyRumoursDay } from "../stories/rumours.js";
import { snapshotDue, takeSnapshot } from "../share/snapshots.js";
import type { WorldStore } from "../db.js";
import { marksRealmDay, marksSiteDay } from "../marks/rules.js";
import { syncBeasts } from "../realm/beasts.js";
import { fieldsDay } from "../farm/day.js";
import { justiceDay } from "../law/justice.js";
import { rehouse } from "../town/rehouse.js";
import { fallenDay } from "../realm/fall.js";
import { watchDay } from "../road/watch.js";
import { roadDataOf } from "../road/generateRoads.js";
import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import { realmDay } from "../realm/day.js";
import type { CasualtyOrder, Realm } from "../realm/types.js";
import { conditionsOf, KEEP_DAYS } from "./conditions.js";
import { reviewDay } from "./outlook.js";
import { lazySites, liveSites } from "./live.js";
import { riseDay, syncRisen } from "./rising.js";
import { departHouseholds, migrationDay, squattersLeave } from "./migration.js";
import { countRows, lapsedDay, type LapseRows } from "../realm/abandon.js";
import { streamFor } from "../dice.js";
import { fireMigrationDay } from "../disaster/migrate.js";
import { chatterDay } from "../chatter/day.js";
import { gossipDay } from "../gossip/day.js";
import { choiceDay } from "../choice/day.js";
import { leisureDay } from "../leisure/day.js";
import { handOnDrops, inheritDay } from "../items/day.js";
import { ambitionDay } from "../ambition/day.js";
import { officesSiteDay } from "../office/day.js";
import { roadArrivals, roadTrips } from "../road/day.js";
import { societySiteDay } from "../society/day.js";
import { stepSite, type LifeCtx, type SiteStep } from "./step.js";

/**
 * A day of everyone's lives (N25), run after the realm's day. In this order:
 *
 * 1. The conditions of every place are written for the day (`site_days`), and the day's casualty orders
 *    (raids, battles, beasts) go into them.
 * 2. The road (road/day.ts): journeys that ended are dealt with; moves between places, by household (people/migration.ts), set out as
 *    journeys and arrive days later; the day's trips go out and swap news.
 * 3. Each live place's people live the day (people/step.ts), then are reviewed (people/outlook.ts), then meet and quarrel and seek
 *    revenge (chatter/day.ts, N37), then gossip (gossip/day.ts), then choose what to do with the day (choice/day.ts, N38), then their careers move (ambition/day.ts, N40) — all of them in a batch (coarse), with the
 *    ones the player is watching at full detail (their events keep their hours to be shown), except places
 *    marked lazy, which are worked out after the live places (`settle`, the same function over the same stored
 *    conditions), before anything else of the day or the realm's next day reads them, so the result is the same
 *    (issue #6).
 * 4. Each place's population is set to the count of its living people.
 *
 * "Level of detail never changes outcomes" is the rule this module keeps. `peopleDay` is the same code
 * whether it runs on the day or years later.
 */

export { KEEP_DAYS };

export interface LifeOptions {
  /** Places with living people (default: `liveSites(realm)`). */
  live?: ReadonlySet<string>;
  /** Places worked out only on demand (default: `lazySites()`). */
  lazy?: ReadonlySet<string>;
  /** Places the player is watching (or pins): worked out first, and their events keep their hour. */
  watched?: ReadonlySet<string>;
  /** Places with a pinned person (N17 rest, pins.ts): worked out in full every day, first, even if lazy. Outcomes are the same either way. */
  pinned?: ReadonlySet<string>;
  /** The player, where they are and what they know: the drama manager watches their place, the liveness metrics count what reached them (N20). */
  player?: { site?: string; known?: Record<string, KnownEntry> };
}

export interface DayLife {
  day: number;
  steps: SiteStep[];
  moved: number;
}

/** Bring a place's people up to `toDay`, one day after another (a year at a time is timed against `yearCatchupMs`). */
/** Places given up, where people are rows: settlers go as households, squatters by household. */
function lapseRows(ctx: LifeCtx, live: ReadonlySet<string>): LapseRows {
  const people = ctx.store.people;
  return {
    living: (site) => (live.has(site) ? people.livingCount(site) : null),
    send(from, to, n, d) {
      if (!live.has(from.id) || !live.has(to.id)) return countRows.send(from, to, n, d);
      catchUp(ctx, from.id, d - 1);
      catchUp(ctx, to.id, d - 1);
      const went = departHouseholds(ctx, from, to, n, streamFor(ctx.realm.seed, "settlers", to.id, d), d, { purpose: `settling ${to.name}` });
      from.population = people.livingCount(from.id);
      return went;
    },
    leave(s, to, d) {
      if (!live.has(s.id) || !live.has(to.id)) return 0;
      catchUp(ctx, s.id, d - 1);
      catchUp(ctx, to.id, d - 1);
      return squattersLeave(ctx, s, to, d);
    },
  };
}

export function catchUp(ctx: LifeCtx, site: string, toDay: number): SiteStep[] {
  const people = ctx.store.people;
  const out: SiteStep[] = [];
  let seq = people.seq(site);
  // A place never worked out starts from where it is: its people have no past to live.
  if (seq.stepped === 0) seq = people.setSeq(site, { stepped: toDay });
  while (seq.stepped < toDay) {
    const from = seq.stepped;
    const to = Math.min(toDay, from + config.daysPerYear);
    timed("catchup.year", () => {
      for (let d = from + 1; d <= to; d++) inSiteDay(site, d, () => {
        const step = stepSite(ctx, site, d);
        riseDay(ctx, step, d);
        reviewDay(ctx, step, d);
        chatterDay(ctx, step, d);
        gossipDay(ctx, step, d);
        choiceDay(ctx, step, d);
        leisureDay(ctx, step, d);
        inheritDay(ctx, step, d);
        // The same as a day lived as it comes (lifeDay): fields, justice, homes (N26G, N26J, N26H).
        if (config.fields) fieldsDay(ctx.realm, ctx.store, site, d);
        justiceDay(ctx.realm, ctx.store, site, d);
        rehouse(ctx.realm, ctx.store, site, d);
        marksSiteDay(ctx.realm, ctx.store, site, d);
        ambitionDay(ctx, step, d);
        officesSiteDay(ctx.realm, ctx.store, site, d);
        societySiteDay(ctx, step, d);
        out.push(step);
      });
    });
    seq = people.seq(site);
  }
  return out;
}

// Someone the realm's day raises from a place's people (realm/crowd.ts) is picked from the place as it stood yesterday, lazy or not.
registerCrowdReady((realm, store, site, day) => void catchUp({ realm, store }, site, day - 1));

/** Write the day's conditions for every place, taking the casualty orders for the places that are live. */
function writeConditions(ctx: LifeCtx, day: number, live: ReadonlySet<string>): void {
  const { realm, store } = ctx;
  const orders = new Map<string, CasualtyOrder[]>();
  const rest: CasualtyOrder[] = [];
  for (const o of realm.casualties) {
    if (live.has(o.site)) orders.set(o.site, [...(orders.get(o.site) ?? []), o]);
    else rest.push(o);
  }
  realm.casualties = rest;
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!live.has(s.id)) continue;
    store.people.putSiteDay(s.id, day, conditionsOf(realm, s, day, orders.get(s.id) ?? []));
  }
}

/** The people's day for the whole realm. Call after `realmDay(realm, day)`. */
export function lifeDay(ctx: LifeCtx, day: number, opts: LifeOptions = {}): DayLife {
  const { realm, store } = ctx;
  const live = opts.live ?? liveSites(realm);
  const lazy = opts.lazy ?? lazySites();
  const watched = opts.watched ?? new Set<string>();
  const pinned = opts.pinned ?? new Set<string>();
  const result: DayLife = { day, steps: [], moved: 0 };
  // Pack beasts are rows (N26F decision 14): the realm's day logged what happened to them; the rows follow.
  timed("beasts.day", () => syncBeasts(realm, store.beasts, day));
  // What the realm's dead carried is handed on (N43).
  if (realm.drops?.length) handOnDrops(realm, store, day);
  // Places broken by attacks fall; lairs and strongholds live their days (N26I).
  timed("fallen.day", () => fallenDay(ctx, day));
  // Places given up: squatters, the liege's choice, settlers sent (realm/abandon.ts).
  timed("lapsed.day", () => lapsedDay(realm, day, live.size === 0 ? countRows : lapseRows(ctx, live)));
  // Burned houses after today's raids, scaffolding for projects (N31): every place, whether its people live or not.
  timed("marks.day", () => marksRealmDay(realm, store, day));
  if (live.size === 0) return result;
  timed("people.day", () => {
    writeConditions(ctx, day, live);
    const ensureCurrent = (site: string, toDay: number) => void catchUp(ctx, site, toDay);
    // A place that has never been worked out starts yesterday, so that today is its first day.
    for (const id of live) if (store.people.seq(id).stepped === 0) store.people.setSeq(id, { stepped: day - 1 });
    // The road (N26 Part E): yesterday's journeys end, then households set out, then the day's trips go and swap news.
    timed("road.arrivals", () => roadArrivals(ctx, day, ensureCurrent));
    result.moved = timed("people.moves", () => migrationDay(ctx, day, live, ensureCurrent) + fireMigrationDay(ctx, day, live, ensureCurrent));
    roadTrips(ctx, day, live, ensureCurrent);
    // The post (N34): letters put down where their carriers stop, and handed to parties leaving today.
    timed("letters.day", () => lettersDay(realm, roadDataOf(realm), day));
    // The mine watch: guards posted, swords hired and paid (N26F decision 13).
    timed("road.watch", () => watchDay(realm, store.people, roadDataOf(realm), day, live));
    const sites = [...live].filter((id) => realm.settlements[id]).sort((a, b) => Number(watched.has(b) || pinned.has(b)) - Number(watched.has(a) || pinned.has(a)) || a.localeCompare(b));
    for (const id of sites) {
      if (lazy.has(id) && !watched.has(id) && !pinned.has(id)) continue;
      // Anything behind is brought up to yesterday first (a place that was lazy, or newly live).
      const behind = catchUp(ctx, id, day - 1);
      // What the place's day makes is named by the place (ids.ts), as it is when a lazy place's day is worked out later.
      inSiteDay(id, day, () => {
        const step = timed("people.step", () => stepSite(ctx, id, day));
        result.steps.push(...behind, step);
        timed("people.rise", () => riseDay(ctx, step, day));
        timed("people.review", () => reviewDay(ctx, step, day));
        // The place the player is watching talks and quarrels hour by hour as the day passes (town.ts), not all at once.
        chatterDay(ctx, step, day, { hourly: watched.has(id) });
        gossipDay(ctx, step, day, { hourly: watched.has(id) });
        choiceDay(ctx, step, day);
        // Games at the inn, contest days (N41): the watched place's tables are played by the hour.
        leisureDay(ctx, step, day, { hourly: watched.has(id) });
        // What the day's dead held passes to their kin or their killer (N43).
        timed("people.inherit", () => inheritDay(ctx, step, day));
        // The fields outside the place (N26G): sown, worked, damaged and reaped by its people; the harvest is its food.
        if (config.fields) timed("fields.day", () => fieldsDay(realm, store, id, day));
        // The crimes seen today are judged by the place's head (N26J).
        timed("people.justice", () => justiceDay(realm, store, id, day));
        // Those whose class no longer fits their quarter move when a house is free (N26H).
        timed("people.rehouse", () => rehouse(realm, store, id, day));
        // Its graves (N31).
        marksSiteDay(realm, store, id, day);
        ambitionDay(ctx, step, day);
        // Its posts, its townsfolk asked to join, audits of its townsfolk keepers, what the realm owes them, risers (N69).
        timed("offices.site", () => officesSiteDay(realm, store, id, day));
        // Families, secrets, crime and the law, faith and magic, culture (N45–N59): the place's own day of them.
        societySiteDay(ctx, step, day);
        // A place whose people were never rolled keeps its number (ensureLivePeople makes them first).
        if (store.people.count(id) > 0) realm.settlements[id]!.population = store.people.livingCount(id);
      });
    }
    // Lazy places are worked out at the end of the live places' day (issue #6): the same function over the same stored conditions, before
    // the risen are synced, the day's stories are found and the realm's next day reads their numbers, so nothing reads a lazy place stale.
    for (const id of sites) if (lazy.has(id) && !watched.has(id) && !pinned.has(id)) settle(ctx, id, day);
    syncRisen(ctx, day);
    // A risen townsperson whose figure died today (an adventurer lost on a job, N42) dies as a row here, after their place was
    // counted: count again the places that changed, so the realm's numbers match the rows at the end of the day.
    for (const id of sites) if (store.people.count(id) > 0) realm.settlements[id]!.population = store.people.livingCount(id);
    // Conditions older than this are no longer needed by any place.
    const behind = Math.min(day, ...[...live].map((id) => store.people.seq(id).stepped));
    store.people.pruneSiteDays(Math.min(day - KEEP_DAYS(), behind));
  });
  // Stories, how alive the day was, and (when on) the drama manager's one nudge for the player's place (N20).
  const here = opts.player?.site ?? [...watched][0];
  if (config.stories) timed("stories.day", () => {
    const told = storiesDay(realm, store, day, (id) => store.people.get(id)?.name ?? realm.figures[id]?.name);
    // The day's new and grown stories, told as rumours by those who know how they ended (N20 step 4).
    storyRumoursDay(ctx, told.ids, day);
    // What the player did, traced to what it led to (N21): found here, told when the player knows the outcome (town.ts).
    findCallbacks(realm, store, day);
    saveLiveness(store, livenessFor(realm, store, day, { ...(here ? { site: here } : {}), ...(opts.player?.known ? { known: opts.player.known } : {}) }));
  });
  dramaDay(ctx, here, day);
  return result;
}

/** Work out a lazy place now, and set its population. Returns what happened. */
export function settle(ctx: LifeCtx, site: string, day: number): SiteStep[] {
  const steps = catchUp(ctx, site, day);
  const s = ctx.realm.settlements[site];
  if (s) s.population = ctx.store.people.livingCount(site);
  return steps;
}

/**
 * Run the realm and its people from the realm's last day to `toDay`: the realm's day, then everyone's.
 * What a simulation, a test and a long skip all use. Lazy places are left behind unless `settleLazy`.
 */
export function advanceWorld(realm: Realm, store: LifeCtx["store"], toDay: number, opts: LifeOptions & { settleLazy?: boolean } = {}): DayLife[] {
  const ctx: LifeCtx = { realm, store };
  // Without a fixed set, the live places are taken afresh each day, as the game does: a hamlet founded mid-run (N83 parties, N86 finds)
  // is lived and counted from its first day, not left with the number it was founded with while its people are born and die.
  let live = opts.live ?? liveSites(realm);
  const out: DayLife[] = [];
  const first = realm.day + 1;
  for (let d = first; d <= toDay; d++) {
    if (!opts.live && d > first) live = liveSites(realm);
    // The world as it stands at the start of the day, for replay (N23): every few days when SNAPSHOT_EVERY is set.
    if (snapshotDue(d)) takeSnapshot(realm, store as WorldStore, d);
    // One transaction a day: the day's many small writes (events, memories, grievances, knowledge) commit once, not one by one.
    store.people.transaction(() => {
      realmDay(realm, d, undefined, { live, store });
      out.push(lifeDay(ctx, d, { ...opts, live }));
    });
  }
  if (opts.settleLazy) for (const id of [...live].sort()) if (realm.settlements[id]) settle(ctx, id, toDay);
  return out;
}
