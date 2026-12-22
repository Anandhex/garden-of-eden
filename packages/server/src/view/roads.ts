/**
 * How the road is at a tile, for the view (N96): the quality of the road it belongs to and whether the crossing near it is down (washed
 * away) or being built. Read-only.
 */
import { landOf, nearestRoad } from "../game/road/ground.js";
import type { Realm } from "../game/realm/types.js";
import { peekBuild } from "../game/works/built.js";

/** A crossing's state shows this far along the road from its middle. */
const SPAN = 24;

export function roadQualityAt(realm: Realm, x: number, y: number): { quality: number; crossing?: "broken" | "building" } | null {
  const st = peekBuild(realm);
  if (!st) return null;
  const land = landOf(realm);
  const at = nearestRoad(land, { x, y }, 6);
  if (!at) return null;
  const road = at.road.id;
  const [a, b] = road.split("~");
  const q = st.roads[road] ?? st.roads[`${b}~${a}`];
  if (!q) return null;
  const down = land.data.crossings.find((c) => c.road === road && Math.abs(c.t - at.t) <= SPAN && st.crossings[c.id]?.broken !== undefined);
  return { quality: q.q, ...(down ? { crossing: st.sites.some((s) => s.crossing === down.id) ? ("building" as const) : ("broken" as const) } : {}) };
}
