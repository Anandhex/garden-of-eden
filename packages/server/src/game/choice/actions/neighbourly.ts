import { scored } from "../score.js";
import type { ActionDef, ChoiceCtx, Option, Other } from "../types.js";
import { W } from "../weights.js";
import { goTo } from "./basic.js";

/**
 * What neighbours do for one another (N109), by what is in their purses and what lies between them: ask for a loan, give to someone who has
 * nothing, and go and put a quarrel right. A townsperson's purse is their household's (E23), so what is asked for, given or stolen moves.
 */
const other = (ctx: ChoiceCtx, o: Option): Other => ctx.present.find((p) => p.id === o.target)!;

/** Copper asked for: enough to get by on for a few weeks. */
const LOAN = 12;
/** Copper given: bread for a week. */
const ALMS = 4;

export const borrow: ActionDef = {
  id: "borrow",
  grain: "day",
  who: "townsfolk",
  available: (ctx) =>
    ctx.broke && !ctx.owes
      ? ctx.present.filter((p) => !p.protected && (p.purse ?? 0) >= LOAN * 3 && p.hate < 0.2 && p.rank <= ctx.rank + 2).slice(0, 3).map((p) => ({ action: "borrow", target: p.id, place: p.place }))
      : [],
  score: (ctx, o) => {
    const them = other(ctx, o);
    return scored(["broke", W.broke], ["hunger", 0.4 * ctx.hunger], [`warmth toward ${them.name}`, (Math.max(0, them.affection) + Math.max(0, them.trust)) / 200], ["too proud to ask", -0.35 * ctx.traits.ambition], ["honest", 0.25 * ctx.traits.honesty], ["needs must", 0.45]);
  },
  apply: (ctx, o, why, host) => {
    const them = other(ctx, o);
    // Lent for liking and trust; refused, it stings.
    const yes = host.roll(`borrow:${them.id}`) < 0.45 + (them.affection + them.trust) / 150;
    if (yes) host.deed({ kind: "loan", actor: ctx.who, target: them.id, details: `${them.name} lent ${ctx.name} ${LOAN} copper to get by on`, importance: 2, why, coin: LOAN, loan: true, onActor: { affection: 6, trust: 4, respect: 2 }, onTarget: { trust: 1 } });
    else host.deed({ kind: "slight", actor: ctx.who, target: them.id, details: `${ctx.name} asked ${them.name} for a loan, and was sent away with nothing`, importance: 2, why, onActor: { affection: -5, respect: -2 }, onTarget: { respect: -2 } });
    return { ...goTo(ctx, them.place, `to ask ${them.name} for a loan`), intent: { kind: "borrow", target: them.id } };
  },
};

export const giveAlms: ActionDef = {
  id: "give",
  grain: "day",
  who: "townsfolk",
  available: (ctx) => (ctx.money >= ALMS * 6 && !ctx.broke ? ctx.present.filter((p) => p.needy && p.hate < 0.1).slice(0, 3).map((p) => ({ action: "give", target: p.id, place: p.place })) : []),
  score: (ctx, o) => {
    const them = other(ctx, o);
    const t = ctx.traits;
    return scored([`${them.name} has nothing`, 0.5], ["kind-hearted", (t.forgiveness - 0.4) * 0.7], ["greed", -W.greed * 0.8 * t.greed], [`warmth toward ${them.name}`, Math.max(0, them.affection) / 120], ["coin to spare", Math.min(0.25, ctx.money / 400)], !!ctx.faith?.tenets.includes("charity") && ["faith: charity", 0.3 * ctx.faith.devotion]);
  },
  apply: (ctx, o, why, host) => {
    const them = other(ctx, o);
    host.deed({ kind: "gift", actor: ctx.who, target: them.id, details: `${ctx.name} brought ${them.name} bread, and coin for more`, importance: 2, why, coin: -ALMS, onTarget: { affection: 10, trust: 6, respect: 5 }, onActor: { affection: 3 } });
    return { ...goTo(ctx, them.place, `to bring ${them.name} something`), intent: { kind: "give", target: them.id } };
  },
};

export const makePeace: ActionDef = {
  id: "make_peace",
  grain: "day",
  who: "townsfolk",
  // Someone they quarrel with, or who has reason to be sore at them: not when it has gone past words.
  available: (ctx) => ctx.present.filter((p) => !p.protected && ((p.hate >= 0.08 && p.hate <= 0.7) || (p.sore ?? 0) >= 0.1)).slice(0, 3).map((p) => ({ action: "make_peace", target: p.id, place: p.place })),
  score: (ctx, o) => {
    const them = other(ctx, o);
    const t = ctx.traits;
    return scored(
      ["wants an end to it", 0.4],
      ["forgiving", (t.forgiveness - 0.4) * 1.1],
      ["knows they did wrong", 0.35 * Math.min(1, them.sore ?? 0) * (0.5 + t.honesty)],
      [`grudge vs ${them.name}`, -0.8 * them.hate],
      ["hot temper", -(t.temper - 0.4) * 0.6],
      [`warmth toward ${them.name}`, Math.max(0, them.affection) / 100],
      ctx.mood > 0 && ["good mood", 0.06 * ctx.mood],
    );
  },
  apply: (ctx, o, why, host) => {
    const them = other(ctx, o);
    const taken = host.roll(`peace:${them.id}`) < 0.75 - 0.4 * (them.sore ?? 0);
    if (taken) host.deed({ kind: "apology", interaction: "apologise", actor: ctx.who, target: them.id, details: `${ctx.name} and ${them.name} shook hands and put their quarrel behind them`, importance: 3, why, settles: 1, eases: 0.8 });
    else host.deed({ kind: "slight", actor: ctx.who, target: them.id, details: `${ctx.name} went to make peace with ${them.name}, and had the door shut on them`, importance: 2, why, onActor: { affection: -4, respect: -3 } });
    return { ...goTo(ctx, them.place, `to make peace with ${them.name}`), intent: { kind: "make_peace", target: them.id } };
  },
};
