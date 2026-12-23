import { hashStr } from "@garden-of-eden/shared";
import { choosersOf } from "../choice/day.js";
import type { LifeCtx } from "../people/step.js";
import type { Realm } from "../realm/types.js";
import { unitFor } from "../dice.js";
import { firstCall } from "./callers.js";
import { livePlace } from "./model.js";

/** What midnight leaves for the day: who will make up their mind at which hour, and the hour a fire breaks out (N108). */

/**
 * Choices are made between these minutes of the day; a fire breaks out between these: a hearth left lit burns at three in the morning as
 * soon as at noon. A thief who makes up their mind by day mostly waits for dark (tick.ts `begin`), somewhere between the last two.
 */
export const LIVE_HOURS = { choices: [7 * 60, 21.5 * 60], fire: [20, 21 * 60], dark: [20.25 * 60, 23.6 * 60] } as const;

export function holdChoices(ctx: LifeCtx, site: string, day: number): void {
  const at = livePlace(ctx.realm, site);
  const [a, b] = LIVE_HOURS.choices;
  at.fights = 0;
  at.calls = { next: firstCall(ctx.realm.seed, site, day), n: 0, done: [] };
  at.scenes = choosersOf(ctx, site, day)
    .map((who) => ({ id: `${day}:${who}`, who, at: Math.floor(a + unitFor(ctx.realm.seed, "live-at", who, day) * (b - a)), state: "waiting" as const }))
    .sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
}

export function holdFire(realm: Realm, site: string, day: number, dry: number, start?: number, by?: { id: string; name: string; against?: string }): void {
  const place = livePlace(realm, site);
  if (place.fire) return;
  const [a, b] = LIVE_HOURS.fire;
  place.fire = {
    at: Math.floor(a + ((hashStr(`${realm.seed}|live-fire|${site}|${day}`) >>> 0) / 4294967296) * (b - a)),
    ...(start !== undefined ? { start } : {}),
    ...(by ? { arson: { by: by.id, name: by.name, ...(by.against ? { against: by.against } : {}) } } : {}),
    dry,
    hour: -1,
    lit: {},
    done: [],
    helped: 0,
    hands: 0,
    saved: 0,
  };
}
