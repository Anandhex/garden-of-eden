import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { policyOf } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";

/**
 * N59: border guards and talk following the kingdom's runaway policy. At the border the free kingdom's law for runaways from the slave
 * kingdom (`runaways:<k>`) decides what becomes of a runaway (unrest/runaways.ts); here a **named guard** of the place they reach is the
 * one who does it: stops them and hands them back (return), waves them through to the free side (shelter), or turns a blind eye (ignore),
 * as a recorded event with their name on it. And what people say follows the same law: the places of a free kingdom speak of what their
 * crown does with runaways, and the places of a slave kingdom speak of what is said of the road across the border.
 */
export type RunawayLaw = "shelter" | "return" | "ignore";

/** The guard of a place who stands at its gate for a runaway (a hashed pick among the place's guards on duty), or null with none. */
export function guardFor(ctx: LifeCtx, site: string, runId: string, live?: ReadonlySet<string>): PersonRow | null {
  if (live && !live.has(site)) return null;
  const guards = (ctx.store.people.loadSite(site, "full") as PersonRow[]).filter((x) => x.death === null && x.job === "guard" && !x.away && !x.captive).sort((a, b) => a.id.localeCompare(b.id));
  if (guards.length === 0) return null;
  return guards[Math.floor(unitFor(ctx.realm.seed, "border-guard", runId) * guards.length)]!;
}

/** What the guard did at the gate, as an event on them (and the runaway). Returns the guard, or null where nobody stood watch. */
export function guardActs(ctx: LifeCtx, to: Settlement, law: RunawayLaw, runner: PersonRow, runId: string, day: number, live?: ReadonlySet<string>): PersonRow | null {
  if (!config.society.runaways) return null;
  const g = guardFor(ctx, to.id, runId, live);
  if (!g) return null;
  const deed =
    law === "return" ? `${g.name} stopped ${runner.name}, a runaway slave, at the gate of ${to.name} and handed them back for the reward`
    : law === "shelter" ? `${g.name} waved ${runner.name}, a runaway slave, through the gate of ${to.name}: the crown will not send them back`
    : `${g.name} saw ${runner.name}, a runaway slave, at the edge of ${to.name} and looked the other way`;
  recordLifeEvent(ctx.realm, ctx.store, { kind: "deed", actor: g.id, target: runner.id, site: to.id, day, key: `${runId}:guard`, details: deed, importance: 3, why: `the crown's law for runaways: ${law}` });
  return g;
}

/** What a place's people say of runaways, from the law their crown keeps (a free kingdom) or what they hear of the road (a slave kingdom). */
export function runawayTalk(realm: Realm, s: Settlement, day: number): string[] {
  if (!config.society.runaways || !s.kingdom) return [];
  const k = realm.kingdoms[s.kingdom];
  if (!k || k.fallen) return [];
  const others = Object.values(realm.kingdoms).filter((x) => x.id !== k.id && !x.fallen).sort((a, b) => a.id.localeCompare(b.id));
  if (!k.laws.slavery) {
    const slave = others.filter((x) => x.laws.slavery);
    if (slave.length === 0) return [];
    const laws = slave.map((x) => policyOf(realm, k.id, `runaways:${x.id}`, day) as RunawayLaw);
    const law = laws.includes("return") ? "return" : laws.includes("shelter") ? "shelter" : "ignore";
    return [law === "return" ? "slaves who run to our border are sent back to their masters for a reward" : law === "shelter" ? "slaves who run to our border are given shelter and not sent back" : "slaves who run to our border are neither hunted nor helped"];
  }
  const free = others.filter((x) => !x.laws.slavery).map((x) => policyOf(realm, x.id, `runaways:${k.id}`, day) as RunawayLaw);
  if (free.length === 0) return [];
  return [free.includes("shelter") ? "it is whispered that slaves who run across the border are given shelter" : free.includes("return") ? "slaves who run across the border are sent back for a reward" : "slaves who run across the border are left to hide in the wilds"];
}
