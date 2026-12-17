import type { KnownView } from "@garden-of-eden/shared";
import { supplyPlayerDay } from "../supply/player.js";
import { config } from "../../config.js";
import { romanceStageFor } from "../../npc/relationship.js";
import { playerJournal, playerName } from "../../view/known/pages.js";
import { knownPlayerDay, seePlace } from "../known/day.js";
import { lifeAct, lifePlayerDay, lifeRows, LIFE_OPS } from "../life/day.js";
import { hearSongs } from "../legends/player.js";
import { reputePlayerDay, walkTrail, workViews } from "../repute/day.js";
import { reputeOf } from "../repute/model.js";
import type { SocietyHost, SocietyResult } from "./player.js";

/**
 * Stage 7 for the player (N65–N68), hooked into the player's day, their arrivals, the `society` action and the snapshot:
 *
 * - `playerWorldDay` (Town.realmNights, after N70's court day): what the player knows of places and people is brought up to date (N65), how
 *   each place sees them and who is looking for them (N67), rent and the workshop's day (N66), songs heard at the inn (N68).
 * - `playerWorldArrive` (Town.arriveAt): the place is seen and the trail walked as they come in.
 * - `playerWorldAct`: the life ops (N66) through the one `society` action.
 * - `knownView`: the journal and life pages for the snapshot.
 */
export function playerWorldDay(h: SocietyHost, day: number): string[] {
  const realm = h.world.realm;
  if (!realm) return [];
  const p = h.world.player;
  const out: string[] = [];
  const talkers = Object.values(h.agents).filter((a) => !a.isDead);
  knownPlayerDay({ realm, store: h.store, player: p, talkers }, day);
  const talker = (id: string) => {
    const t = h.world.talkers?.[id];
    return t ? { name: t.persona.name, site: t.site, alive: h.world.npcStates?.[id]?.outcome !== "dead" } : null;
  };
  if (config.society.repute) out.push(...reputePlayerDay({ realm, store: h.store, player: p, talker, rulesAt: (site) => (h.world.sites?.[site]?.rules as unknown as Array<Record<string, unknown>> | undefined) ?? null }, day));
  out.push(...lifePlayerDay(h, day));
  if (config.society.legends && p.site && !p.road) out.push(...hearSongs(realm, p, p.site, day));
  // Everything needs something (N105): the player's house burns firewood and wears like everyone's.
  out.push(...supplyPlayerDay(realm, p, day));
  return out;
}

/** The player comes into a place: they see it, and it goes on their trail and their name there is worked out. */
export function playerWorldArrive(h: SocietyHost, to: string): void {
  const realm = h.world.realm;
  if (!realm) return;
  const p = h.world.player;
  seePlace(realm, p, to, h.world.day);
  if (config.society.repute) {
    walkTrail(reputeOf(p), to, h.world.day);
    workViews(realm, p, h.world.day);
  }
}

export const isLifeOp = (op: string): boolean => LIFE_OPS.has(op);

export function playerWorldAct(h: SocietyHost, op: string, args: Record<string, unknown>): SocietyResult {
  const p = h.world.player;
  if (p.chapter && ["captive", "slave", "prisoner"].includes(p.chapter.kind)) return { ok: false, lines: ["Not while you're held."] };
  const r = lifeAct(h, op, args);
  return { ok: r.ok, lines: r.lines, ...(r.confirm ? { confirm: r.confirm } : {}) };
}

/** How a talker seems to feel about the player (bucketed from their feelings, never the numbers: N65 decision 4). */
function feelWords(h: SocietyHost, id: string): string | null {
  const a = h.agents[id];
  if (!a || !a.state.metBefore) return null;
  const st = a.state;
  if (romanceStageFor(a.persona, st) >= 3) return "very fond";
  if (st.fear >= 50) return "afraid";
  if (st.affection >= 40) return "fond";
  if (st.affection <= -30 || st.relationship <= -30) return "wary";
  return null;
}

/** The snapshot's `known`: the journal's pages and the player's own life. */
export function knownView(h: SocietyHost, npcIds: readonly string[]): KnownView | null {
  const realm = h.world.realm;
  if (!realm) return null;
  const p = h.world.player;
  const names = (id: string) => h.agents[id]?.persona.name;
  const journal = playerJournal(realm, h.store, p, h.world.day, config.daysPerYear, names, (id) => feelWords(h, id));
  const life: KnownView["life"] = [];
  const own = lifeRows(h, npcIds);
  if (own.length > 0) life.push({ title: "Your life", rows: own });
  const name = config.society.repute ? playerName(realm, p) : null;
  if (name) life.push(name);
  return { journal, life };
}
