import type { CrowdCast } from "@garden-of-eden/shared";
import { adjustRel } from "../chatter/rel.js";
import type { LifeCtx } from "../people/step.js";
import type { Realm } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { liveState, peekLive } from "./model.js";

/**
 * Being there (N115). The people standing in a place's scenes (the listeners at a sermon, the crowd at the court, the hands on a site) were
 * sent there for the eye only: when it was over nobody had been anywhere. Now, in the place the player is in, whoever stood in a scene to its
 * end was at it: neighbours in the crowd grow a little closer, each can say where they were and beside whom, and a player who stood with
 * them is one of those who were there. Elsewhere nobody is looking and nothing is staged, as before.
 */

/** How near the middle of a scene the player counts as being at it. */
const AMONG = 5;
/** Days it is still worth mentioning. */
const FRESH = 3;
/** Work and errands: they are there every day, and it is nothing to talk of. */
const EVERYDAY = /^(guarding|keeping an eye|taking the toll|begging|fetching water|minding the|carrying water|at work in|at the master's bench|copying|waiting for your|coming over|.*(having it out|fighting|backed against))/;

export function attendHours(ctx: LifeCtx, world: SavedWorld, site: string, from: { day: number; hour: number }, hours: number, cast: readonly CrowdCast[]): void {
  if (cast.length === 0) return;
  const a = from.hour * 60;
  const b = Math.min(24 * 60, a + hours * 60);
  const over = cast.filter((c) => c.to > a && c.to <= b && !EVERYDAY.test(c.doing));
  if (over.length === 0) return;
  const { realm, store } = ctx;
  const been = (liveState(realm).been ??= {});
  for (const id of Object.keys(been)) if (from.day - been[id]!.day > FRESH) delete been[id];
  const groups = new Map<string, CrowdCast[]>();
  for (const c of over) {
    const k = `${c.via[0]},${c.via[1]}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const at = world.position;
  for (const list of groups.values()) {
    const people = list.filter((c) => store.people.get(c.id)?.site === site).sort((x, y) => (x.id < y.id ? -1 : 1));
    people.forEach((c, k) => {
      const next = people.length > 1 ? people[(k + 1) % people.length]! : undefined;
      been[c.id] = { day: from.day, doing: c.doing, ...(next ? { with: store.people.get(next.id)!.name } : {}) };
      if (next && (people.length > 2 || k === 0)) {
        adjustRel(store, c.id, next.id, { affection: 1, trust: 0.5 }, from.day);
        adjustRel(store, next.id, c.id, { affection: 1, trust: 0.5 }, from.day);
      }
    });
    // The player stood there with them.
    const [vx, vy] = list[0]!.via;
    if (at && people.length > 1 && !world.player.road && !world.player.inside && Math.abs(at.x - vx) <= AMONG && Math.abs(at.y - vy) <= AMONG) for (const c of people) adjustRel(store, c.id, "player", { affection: 1.5, trust: 1 }, from.day);
  }
}

/** Where they were lately, for what they say: "Yesterday you were at the moot under the old tree, beside Ada Reed." */
export function beenLine(realm: Realm, id: string, day: number): string[] {
  const b = peekLive(realm)?.been?.[id];
  if (!b || day - b.day > FRESH) return [];
  const when = day === b.day ? "Earlier today" : day - b.day === 1 ? "Yesterday" : `${day - b.day} days ago`;
  return [`${when} you were ${b.doing}${b.with ? `, beside ${b.with}` : ""}.`];
}
