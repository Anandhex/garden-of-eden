import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import type { SiteDay } from "../people/conditions.js";
import type { LifeCtx } from "../people/step.js";
import type { Realm } from "../realm/types.js";
import { bandsSiteDay } from "./bands.js";
import { freeSerfsSiteDay } from "./freed.js";
import { kingdomsUnrestDay } from "./memory.js";
import { playerFactionsDay } from "./player.js";
import { escapesSiteDay, runawaysRealmDay } from "./runaways.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Stage 5's unrest (N56–N59), hooked into the day by society/day.ts.
 *
 * - A place's own day (rows and its conditions only, the same lived or caught up): bands counted, founded and acting, risings (N56);
 *   the grievances a curfew and a crackdown leave (N58); slaves who run (N59).
 * - The realm's day: kingdoms weigh the unrest their capitals have heard of and respond (N58); runaways on the road and at the border,
 *   liberation groups and their raids (N59); the player's own faction's wages, loyalty, desertions and betrayals (N57).
 */
export function unrestSiteDay(ctx: LifeCtx, site: string, day: number): void {
  if (config.society.unrest) {
    bandsSiteDay(ctx, site, day);
    orderGrievances(ctx, site, day);
    freeSerfsSiteDay(ctx, site, day);
  }
  if (config.society.runaways) escapesSiteDay(ctx, site, day);
}

export function unrestRealmDay(realm: Realm, day: number, store?: WorldStore, live?: ReadonlySet<string>): void {
  kingdomsUnrestDay(realm, day, store);
  if (!store) return;
  runawaysRealmDay({ realm, store, ...(live ? { live } : {}) }, day);
  playerFactionsDay(realm, store, day);
}

/**
 * A curfew night kept in, a door kicked in by the watch: grievances against the head who enforces it (N58 decision 3, N56 counts them).
 * Counted every ORDER_EVERY days for the days between. Light and few: they feed the anger of those already wronged rather than making a
 * town of the newly aggrieved (a daily 4% made every place under a curfew rise within a season, and the realm burned).
 */
export const ORDER_EVERY = knob("unrest.order_every", 4, [0, 16], "A curfew night kept in, a door kicked in by the watch: grievances against the head who enforces it (N58 decision 3, N56 counts them). Counted every ORDER_EVERY days for the days between. Light and few: they feed the anger of those...", { int: true });
export const CURFEW_WRONG = knob("unrest.curfew_wrong", 0.02, [0, 1], "CURFEW_WRONG in game/unrest/day.ts");
export const CRACKDOWN_WRONG = knob("unrest.crackdown_wrong", 0.02, [0, 1], "CRACKDOWN_WRONG in game/unrest/day.ts");

export function orderGrievances(ctx: LifeCtx, site: string, day: number): number {
  const { realm, store } = ctx;
  const cond = store.people.siteDay<SiteDay>(site, day);
  if (!config.chatter || day % ORDER_EVERY() !== 3 || (!cond?.curfew && !cond?.crackdown)) return 0;
  const head = realm.settlements[site]?.leader;
  if (!head) return 0;
  const k = realm.settlements[site]?.kingdom;
  const slavery = !!(k && realm.kingdoms[k]?.laws.slavery);
  let n = 0;
  for (const r of store.people.loadSite(site, "full") as PersonRow[]) {
    if (r.death !== null || r.away || r.job === "child" || r.job === "guard" || ["noble", "royal", "gentry"].includes(r.cls)) continue;
    const u = unitFor(realm.seed, "order-wrong", r.id, day);
    if (cond.curfew && u < CURFEW_WRONG()) {
      if (addGrievance(store, { who: r.id, against: head, cause: `curfew:${site}:${day}`, weight: 0.15, day })) n++;
    } else if (cond.crackdown && u < CURFEW_WRONG() + CRACKDOWN_WRONG()) {
      // Under a crackdown where slavery is the law, slaves are driven longer (N58's longer hours): that wrong is their master's.
      if (r.cls === "slave" && r.master_id && slavery) {
        if (addGrievance(store, { who: r.id, against: r.master_id, cause: `hours:${site}:${day}`, weight: 0.2, day })) n++;
      } else if (addGrievance(store, { who: r.id, against: head, cause: `crackdown:${site}:${day}`, weight: 0.25, day })) n++;
    }
  }
  return n;
}
