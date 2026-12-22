import { borrow, giveAlms, makePeace } from "./actions/neighbourly.js";
import { buy, eat, gossip, rest, sell, work } from "./actions/basic.js";
import { attack, steal, travel } from "./actions/risk.js";
import { confront, court, insult, recruit, revenge, spreadRumour } from "./actions/social.js";
import { flatter, petition, seekMaster } from "./actions/ambition.js";
import { compete, dance, play } from "./actions/leisure.js";
import { blackmail, expose } from "./actions/secrets.js";
import { accuse } from "./actions/law.js";
import { castSpell } from "./actions/magic.js";
import { burn } from "./actions/arson.js";
import { allowed, guarded } from "./guards.js";
import { choose } from "./score.js";
import type { ActionDef, Applied, ChoiceCtx, ChoiceHost, ChoiceLog, Option, Ranked, Scored } from "./types.js";
import { tenetById } from "../faith/model.js";
import type { Rng } from "../dice.js";

/**
 * The action menu (N38). A phase that adds something people do adds an `ActionDef` in `actions/` and a line here; it does not add a loop of
 * its own. Order is the tie-break of equal scores, so keep new ones at the end.
 */
export const ACTIONS: readonly ActionDef[] = [work, eat, rest, gossip, buy, sell, court, confront, insult, revenge, spreadRumour, recruit, travel, steal, attack, flatter, petition, seekMaster, play, compete, dance, blackmail, expose, accuse, castSpell, burn, borrow, giveAlms, makePeace];

export const actionById = (id: string): ActionDef | undefined => ACTIONS.find((a) => a.id === id);

/** The options a person has right now, scored, best first (ties by the action's place in the menu, then the target's id, so the order is always the same). */
export function menuFor(ctx: ChoiceCtx, actions: readonly ActionDef[] = ACTIONS): Ranked[] {
  const out: Array<Ranked & { at: number }> = [];
  actions.forEach((def, at) => {
    if (def.grain !== "both" && def.grain !== ctx.grain) return;
    if (def.who !== "both" && def.who !== (ctx.kind === "talker" ? "talker" : "townsfolk")) return;
    if (!allowed(def, ctx)) return;
    for (const o of def.available(ctx)) {
      const s = withPulls(ctx, def.id, withFaith(ctx, def.id, guarded(def, ctx, o, def.score(ctx, o))));
      out.push({ ...o, ...s, at });
    }
  });
  out.sort((a, b) => b.score - a.score || a.at - b.at || (a.target ?? "").localeCompare(b.target ?? ""));
  return out.map(({ at: _at, ...r }) => r);
}

/** A faith's tenets weigh on what its devout do (N50): each tenet's part for this action, times their devotion (never more than ±0.3). */
function withFaith(ctx: ChoiceCtx, action: string, s: Scored): Scored {
  if (!ctx.faith) return s;
  const parts = ctx.faith.tenets.map((t) => [t, tenetById(t)?.parts[action] ?? 0] as const).filter(([, v]) => v !== 0);
  if (parts.length === 0) return s;
  const add = parts.map(([t, v]) => [`faith: ${t}`, v * ctx.faith!.devotion] as [string, number]);
  return { score: s.score + add.reduce((a, [, v]) => a + v, 0), parts: [...s.parts, ...add] };
}

/**
 * The open kinds a person carries weigh on what they do (N95 step 3): each trait or felt feeling's part for this action (its catalog
 * entry's `parts`), times its strength, never more than ±0.6 in all. Nothing for a person who carries none.
 */
export function withPulls(ctx: ChoiceCtx, action: string, s: Scored): Scored {
  if (!ctx.pulls?.length) return s;
  const add = ctx.pulls.map((p) => [p.label, (p.parts[action] ?? 0) * p.amount] as [string, number]).filter(([, v]) => v !== 0);
  if (add.length === 0) return s;
  const total = add.reduce((a, [, v]) => a + v, 0);
  const scale = Math.abs(total) > 0.6 ? 0.6 / Math.abs(total) : 1;
  const parts = add.map(([l, v]) => [l, v * scale] as [string, number]);
  return { score: s.score + total * scale, parts: [...s.parts, ...parts] };
}

/** Is this option what their schedule already had them doing? */
export const isHabitOption = (ctx: Pick<ChoiceCtx, "habit">, o: Option): boolean => !!actionById(o.action)?.habit?.includes(ctx.habit.activity);

export interface Decision {
  log: ChoiceLog;
  picked: Ranked;
  /** What doing it asked of the hour; nothing when it was just the schedule's own pick. */
  applied: Applied | void;
}

/** Score the menu, pick by the person's own roll, and do what was picked. */
export function decide(ctx: ChoiceCtx, host: ChoiceHost, rng: Rng, actions: readonly ActionDef[] = ACTIONS): Decision | null {
  const options = menuFor(ctx, actions);
  if (options.length === 0) return null;
  const log = choose(ctx, options, rng, (o) => isHabitOption(ctx, o));
  const picked = options[log.picked]!;
  const def = actionById(picked.action)!;
  const applied = def.apply(ctx, picked, picked.parts, host);
  return { log, picked, applied };
}
