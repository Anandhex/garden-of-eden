import type { PlayerState } from "../../npc/types.js";
import { unitFor } from "../dice.js";
import { openPlayerCase } from "../law/player.js";
import type { LifeCtx } from "../people/step.js";
import { realmNews, tally } from "../realm/log.js";
import { gatesShut } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Breaking a quarantine is a crime (N61 with N48): a place whose head has shut its gates against a sickness lets nobody in or out, and the
 * player who walks through anyway (arriving at a shut place, or leaving one) may be seen by the gate watch. Seen, there is a case against
 * them like any (the crime "quarantine": it can be tried, fined, locked up, or bought off); unseen, they have got through and nobody knows.
 * Nobody is made up to have seen it: the watch is the place's own, and the case names no witness.
 */
export const SEEN_AT_GATE = knob("epidemic.seen_at_gate", 0.6, [0, 1], "Breaking a quarantine is a crime (N61 with N48): a place whose head has shut its gates against a sickness lets nobody in or out, and the player who walks through anyway (arriving at a shut place, or leaving one) may be seen by the gate...");

/** The player crosses a shut gate arriving at `to` from `from`. Returns the lines to show. */
export function breachCheck(ctx: LifeCtx, p: PlayerState, from: string, to: string, day: number): string[] {
  if (from === to) return [];
  const { realm } = ctx;
  const shut = [to, from].find((id) => gatesShut(realm, id));
  if (!shut) return [];
  const place = realm.settlements[shut]?.name ?? "the town";
  tally(realm, "quarantine_broken");
  if (unitFor(realm.seed, "breach-seen", shut, day) >= SEEN_AT_GATE()) return [`You slip past the shut gates of ${place}, and nobody sees you go.`];
  openPlayerCase(ctx, p, "quarantine", shut, day, []);
  realmNews(realm, day, shut, "sickness", `${p.name} was seen forcing the shut gates of ${place}, in defiance of the quarantine.`, 3, [p.name, place], { why: `${place} had shut its gates against the sickness` });
  tally(realm, "quarantine_breaches_seen");
  return [`The gate watch of ${place} sees you cross the quarantine, and shouts for the reeve. There will be a case against you.`];
}
