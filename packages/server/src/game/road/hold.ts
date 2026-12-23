import { partyAt, type Journey, type RoadData } from "@garden-of-eden/shared";
import type { Town } from "../town.js";
import { commutersNear } from "./commute.js";
import { landOf } from "./ground.js";
import { journeyOf, journeysNear, lineOf } from "./journeys.js";
import type { RoadState } from "./state.js";

/**
 * Travellers stop as the player comes near. The realm's travellers walk as fast as the player does (N111): nobody ahead could be
 * caught up with, and nobody passing could be walked up to. So a party (or someone on the
 * way to work) stands where it is while the player is close by, long enough to be reached and talked to, and is back where its
 * day has it once the player has gone on. Someone at work (in a field, at the mine) isn't passing by: they work on, and only keep to
 * their spot while the player is right beside them. Only where they stand on the land changes: when they arrive does not.
 *
 * Made only by the player's own steps and kept in their `road` state, so a replay or a loaded game has the same people waiting.
 */

/** How near the player comes before they stop, and how far off they are let go (past the edge of the screen). */
const HAIL = 14;
const GONE = 45;
/** How near before someone at work stays where they are, and how far off they go on along their row. */
const BY_THEM = 3;
const LEFT_THEM = 6;
/** The longest they wait, and how long before they would stop again, in game minutes. */
const WAIT = 120;
const AGAIN = 240;

export type Held = NonNullable<RoadState["held"]>[string];

/** Where someone waits for the player, or null when they walk as their day has them. */
export function heldSpot(road: RoadState | null | undefined, id: string): { x: number; y: number } | null {
  const h = road?.held?.[id];
  return h && !h.freed ? h : null;
}

/** After a step of the player's: those they have come up to stop, and those left behind go on. */
export function holdNear(town: Town): void {
  const realm = town.world.realm;
  const road = town.world.player.road;
  if (!realm || !road) return;
  const m = town.road.minute();
  const d = (p: { x: number; y: number }) => Math.hypot(p.x - road.x, p.y - road.y);
  const held = (road.held ??= {});
  for (const [id, h] of Object.entries(held)) {
    if (h.work) {
      if (d(h) > LEFT_THEM || m >= h.since + WAIT) delete held[id];
    } else if (h.freed) {
      if (m >= h.freed + AGAIN) delete held[id];
    } else if (d(h) > GONE || m >= h.since + WAIT) h.freed = m;
  }
  const data = landOf(realm).data;
  for (const { journey } of journeysNear(realm, data, road, HAIL + 10, m)) {
    // The whole party stops together.
    if (journey.party.some((t) => t.person && held[t.person])) continue;
    const spots = partyAt(journey, lineOf(data, journey), m);
    if (!spots.some((p) => d(p) <= HAIL)) continue;
    journey.party.forEach((t, i) => t.person && spots[i] && (held[t.person] = { x: spots[i]!.x, y: spots[i]!.y, since: m, journey: journey.id }));
  }
  for (const c of commutersNear(town, HAIL)) {
    if (c.where !== "working") held[c.person] ??= { x: c.x, y: c.y, since: m };
    else if (d(c) <= BY_THEM) held[c.person] ??= { x: c.x, y: c.y, since: m, work: true };
  }
}

/** The journeys with anyone within `radius` of a point, those waiting for the player where they wait. */
export function partiesNear(town: Town, radius: number, from?: { x: number; y: number }): Journey[] {
  const realm = town.world.realm;
  const road = town.world.player.road;
  const at = from ?? road;
  if (!realm || !at) return [];
  const out = new Set(journeysNear(realm, landOf(realm).data, at, radius, town.road.minute()).map((x) => x.journey));
  for (const h of Object.values(road?.held ?? {})) {
    if (h.freed || !h.journey || Math.hypot(h.x - at.x, h.y - at.y) > radius) continue;
    const j = journeyOf(realm, h.journey);
    if (j) out.add(j);
  }
  return [...out];
}

/** Where each of a party stands at a minute, those waiting for the player where they wait. */
export function partySpots(road: RoadState | null | undefined, data: RoadData, j: Journey, minute: number): Array<{ x: number; y: number }> {
  return partyAt(j, lineOf(data, j), minute).map((p, i) => heldSpot(road, j.party[i]?.person ?? "") ?? p);
}
