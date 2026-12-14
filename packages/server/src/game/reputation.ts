import { ITEM_TIERS, parseItem } from "./items.js";
import { adjust } from "../npc/relationship.js";
import type { NpcState, PlayerState } from "../npc/types.js";
import type { GameEvent, EventKind } from "./events.js";
import { DEEDS_MAX, reputeOf, ZERO } from "./repute/model.js";
import { TITLES } from "./titles.js";
import { knob } from "../catalog/tuning.js";

/**
 * Reputation (N7): how the town sees the player, one score per axis, built from
 * what people saw and heard. Every time an NPC first learns of something the
 * player did (as a witness, or through gossip), a share of its weight goes into the
 * town's view. Strangers start from it: a player known for violence meets wary
 * faces, one known for good work meets warmer ones. All in code.
 */
export type Reputation = NonNullable<PlayerState["reputation"]>;
export const NO_REPUTATION: Reputation = { trust: 0, fear: 0, respect: 0, affection: 0 };

/** What each kind of deed by the player does to the town's view, per NPC who learns of it. */
export const IMPACT: Partial<Record<EventKind, Partial<Reputation>>> = {
  attacked: { trust: -8, fear: 6, affection: -6 },
  killed: { trust: -15, fear: 15, affection: -10, respect: -4 },
  subdued: { trust: -4, fear: 8, respect: 2 },
  looted: { trust: -6, affection: -3 },
  "theft-caught": { trust: -10, affection: -4, respect: -3 },
  threatened: { trust: -2, fear: 3 },
  insulted: { affection: -1 },
  "lie-found-out": { trust: -4 },
  "lie-spotted": { trust: -2 },
  "promise-broken": { trust: -3 },
  "promise-kept": { trust: 2 },
  "quest-done": { trust: 2, respect: 4, affection: 2 },
  "quest-failed": { respect: -2 },
  gift: { affection: 1 },
  amends: { trust: 2 },
  "fine-paid": { trust: 3 },
  "raid-repelled": { trust: 4, respect: 6, affection: 3 },
  // A captive freed (N26I, N67): a family's gratitude, and a name for it.
  freed: { trust: 3, respect: 4, affection: 4 },
  dilemma: {},
};

/** Share of an event's weight added per NPC who learns of it. */
export const LEARNER_SHARE = knob("reputation.learner_share", 0.5, [0, 1], "Share of an event's weight added per NPC who learns of it.");

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** An NPC just learned of an event: if the player did it, the town's view moves. */
export function townLearns(player: PlayerState, event: Pick<GameEvent, "actor" | "kind"> & Partial<Pick<GameEvent, "id" | "site" | "day" | "target">>, scale = 1): void {
  if (event.actor !== "player") return;
  const impact = IMPACT[event.kind];
  if (!impact) return;
  const rep = (player.reputation ??= { ...NO_REPUTATION });
  moveAxes(rep, impact, scale);
  // The place it happened in sees them the same way (N67): reputation is kept by place as well.
  const site = event.site ?? player.site;
  if (site) {
    const r = reputeOf(player);
    moveAxes((r.at[site] ??= { ...ZERO }), impact, scale);
    if (event.id && !r.deeds.some((d) => d.id === event.id)) {
      r.deeds.push({ id: event.id, kind: event.kind, site, day: event.day ?? 0, ...(event.target ? { target: event.target } : {}) });
      if (r.deeds.length > DEEDS_MAX()) r.deeds.splice(0, r.deeds.length - DEEDS_MAX());
    }
  }
}

function moveAxes(rep: Reputation, impact: Partial<Reputation>, scale: number): void {
  for (const [axis, v] of Object.entries(impact) as Array<[keyof Reputation, number]>) {
    rep[axis] = axis === "fear" ? clamp(rep[axis] + v * LEARNER_SHARE() * scale, 0, 100) : clamp(rep[axis] + v * LEARNER_SHARE() * scale, -100, 100);
    rep[axis] = Math.round(rep[axis] * 10) / 10;
  }
}

/** Every witness of a new event learns it at once. Call after recordEvent. */
export function witnessesLearn(player: PlayerState, event: GameEvent): void {
  for (const _ of event.witnesses ?? []) townLearns(player, event);
}

/** Respect a stranger gives for the player's deed titles: Giant-slayer, Veteran... */
export function titleRespect(player: PlayerState): number {
  return (player.titles ?? []).filter((t) => "bonus" in TITLES[t.id]).length * 5;
}

/**
 * What a stranger makes of what the player wears and bears (N67 decision 5): fine arms and armour earn respect (a little for good work,
 * more for the great); a brand (N49) costs trust. Never more than a nudge.
 */
export function gearImpression(player: Pick<PlayerState, "equipment" | "society">): { respect: number; trust: number } {
  let respect = 0;
  for (const key of [player.equipment?.weapon, player.equipment?.armor]) {
    const tier = key ? parseItem(key)?.def?.tier : undefined;
    const i = tier ? ITEM_TIERS.indexOf(tier) : -1;
    if (i >= ITEM_TIERS.indexOf("A")) respect += 6;
    else if (i >= ITEM_TIERS.indexOf("C")) respect += 3;
  }
  const trust = (player.society?.marks ?? []).includes("brand") ? -5 : 0;
  return { respect, trust };
}

/**
 * A stranger meets the player: their starting feelings come from the town's view
 * (half of it), plus respect for any titles. Once per NPC.
 */
export function firstImpression(state: NpcState, player: PlayerState, day: number, mood?: Partial<Record<string, number>> | null): boolean {
  // A frightened or angry town is cool to a stranger; a glad one warm (N36).
  if (!state.metBefore && state.triggerDay["mood"] === undefined && mood) {
    const shift = (Math.max(mood.fear ?? 0, mood.anger ?? 0) >= 40 ? -6 : 0) + ((mood.joy ?? 0) >= 40 ? 6 : 0);
    if (shift !== 0) {
      state.triggerDay["mood"] = day;
      adjust(state, "trust", shift);
    }
  }
  if (state.metBefore || state.triggerDay["reputation"] !== undefined) return false;
  // How this place sees them (N67), where word of them has reached it; the old town view otherwise.
  const here = player.site ? player.repute?.view[player.site] : undefined;
  const rep = here ? { trust: here.trust, fear: here.fear, respect: here.respect, affection: here.affection } : (player.reputation ?? NO_REPUTATION);
  // Nothing said about them yet: nothing to colour the meeting (and nothing to mark).
  const gear = gearImpression(player);
  if (Object.values(rep).every((v) => Math.round(v / 2) === 0) && titleRespect(player) === 0 && gear.respect === 0 && gear.trust === 0) return false;
  state.triggerDay["reputation"] = day;
  adjust(state, "trust", Math.round(rep.trust / 2) + gear.trust);
  adjust(state, "fear", Math.round(rep.fear / 2));
  adjust(state, "respect", Math.round(rep.respect / 2) + titleRespect(player) + gear.respect);
  adjust(state, "affection", Math.round(rep.affection / 2));
  return true;
}

/** How the town sees the player, in words (for the player and for strangers' situations), or null if unremarkable. */
export function describeReputation(rep: Reputation | undefined): string | null {
  if (!rep) return null;
  const parts: string[] = [];
  if (rep.fear >= 20) parts.push("feared");
  if (rep.trust <= -15) parts.push("not to be trusted");
  else if (rep.trust >= 15) parts.push("trustworthy");
  if (rep.respect >= 15) parts.push("capable");
  if (rep.affection >= 15) parts.push("well liked");
  else if (rep.affection <= -15) parts.push("disliked");
  return parts.length > 0 ? parts.join(", ") : null;
}
