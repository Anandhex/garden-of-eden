import { scored } from "../score.js";
import type { ActionDef, ChoiceCtx, Option } from "../types.js";
import { W } from "../weights.js";
import { goTo } from "./basic.js";
import { knob } from "../../../catalog/tuning.js";

/**
 * `burn` (N62 with N38): a desperate or vengeful townsperson sets fire to the home of someone they hold a hard grudge against. Rare by
 * construction: only townsfolk, only with the violence setting and fires on, only against someone they hold a grudge of 0.6 or more
 * against, with a heavy cost in every score (the rope, honesty, fear) that only a long grudge plus a hard want or a hot head outweighs,
 * a cooldown of a season and a half, and the violence cap's share of the place's fights. The fire is the realm's own (`arson` in
 * game/disaster/day.ts): it spreads, kills, leaves marks, and if anyone saw it is an arson case before the law.
 */
export const BURN_HATE = knob("choice.burn_hate", 0.6, [0, 1], "`burn` (N62 with N38): a desperate or vengeful townsperson sets fire to the home of someone they hold a hard grudge against. Rare by construction: only townsfolk, only with the violence setting and fires on, only against someone they...");

const other = (ctx: ChoiceCtx, o: Option) => ctx.present.find((p) => p.id === o.target)!;

/** Desperate: hungry and broke, sour with their lot. */
const desperate = (ctx: ChoiceCtx): boolean => ctx.hunger >= 0.5 && ctx.broke && ctx.mood <= -1;

export const burn: ActionDef = {
  id: "burn",
  grain: "day",
  who: "townsfolk",
  violent: true,
  available: (ctx) => (ctx.fires ? ctx.present.filter((p) => p.hate >= BURN_HATE() && !p.protected).slice(0, 2).map((p) => ({ action: "burn", target: p.id, place: p.place })) : []),
  score: (ctx, o) => {
    const them = other(ctx, o);
    return scored(
      [`grudge vs ${them.name}`, W.burn * Math.min(1.5, them.hate)],
      desperate(ctx) && ["desperate", 0.5],
      ["hot temper", (ctx.traits.temper - 0.5) * 0.6],
      ["bold", (ctx.traits.bravery - 0.5) * 0.4],
      ["honest", -W.honest * ctx.traits.honesty],
      [`fear of ${them.name}`, -(them.fear / 100) * W.fearOfThem * 2],
      ["the rope", -W.burnCost],
    );
  },
  apply: (ctx, o, why, host) => {
    const them = other(ctx, o);
    // Seen by someone by the dice (one in three, the street being quiet at night): the witness is one of those in reach, never nobody.
    const seen = host.roll(`burn-seen:${them.id}`) < 0.35;
    const near = ctx.present.filter((p) => p.id !== them.id);
    const witness = seen && near.length > 0 ? near[Math.floor(host.roll(`burn-witness:${them.id}`) * near.length)] : undefined;
    host.deed({
      kind: "arson",
      actor: ctx.who,
      target: them.id,
      details: `${ctx.name} set fire to ${them.name}'s home`,
      importance: 6,
      why,
      onTarget: { fear: 20, trust: -30, affection: -25 },
      grievance: 0.9,
      settles: 0.7,
      burn: true,
      ...(witness ? { witnesses: [witness.id] } : {}),
    });
    return { ...goTo(ctx, them.place, `after ${them.name}`), intent: { kind: "burn", target: them.id } };
  },
};
