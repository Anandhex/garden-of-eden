import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { hateOn } from "../chatter/grievance.js";
import { viewOf } from "../chatter/rel.js";
import { unitFor } from "../dice.js";
import type { LifeCtx } from "../people/step.js";
import { transfer } from "../realm/ledger.js";
import { tally } from "../realm/log.js";
import { bandsAt, type Band, type BandData } from "./bands.js";
import { orderAt } from "./hope.js";
import { playerFactionOf } from "./player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Unrest as the player meets it (N58 "how guards treat the player; rebels may approach the player"), once a day where the player is:
 *
 * - **The watch.** Under a crackdown (and less under a curfew alone) one of the place's own guards, a real row, stops the player, turns out
 *   their pack and takes a "fine" into the place's coffers. Harder on someone the realm has reason to suspect: one sworn to a band here, or
 *   one who leads a band with a price on its head.
 * - **A band sounds them out.** A band of the place that hasn't asked yet sends its leader (a real row) to draw the player aside when it has
 *   a reason to think they'd listen: the player leads rebels or liberators, has a name (renown), is liked by the leader, is hated by the
 *   band's target, or has just been shaken down by the watch. The player can then join (`joinband`) or tell the watch (`informband`).
 *
 * Both are kept on the player (`society.unrest`) for the panel and the admin page.
 */
export interface PlayerUnrest {
  /** The last day the watch stopped the player, and the stops (last few). */
  stopped?: Array<{ day: number; site: string; guard: string; fine: number; why: string }>;
  /** Bands that sounded the player out: band id → the day and who came. */
  approached?: Record<string, { day: number; by: string; site: string }>;
}

/** The chance a day of the watch stopping the player under a crackdown, and under a curfew alone. */
export const STOP_CRACKDOWN = knob("unrest.stop_crackdown", 0.25, [0, 1], "The chance a day of the watch stopping the player under a crackdown, and under a curfew alone.");
export const STOP_CURFEW = knob("unrest.stop_curfew", 0.1, [0, 1], "STOP_CURFEW in game/unrest/encounters.ts");
/** The renown at which a band thinks the player worth asking. */
export const ASK_RENOWN = knob("unrest.ask_renown", 15, [0, 60], "The renown at which a band thinks the player worth asking.", { int: true });
export const ASK_CHANCE = knob("unrest.ask_chance", 0.35, [0, 1], "ASK_CHANCE in game/unrest/encounters.ts");

/** What the panel reads, without making anything. */
export const peekPlayerUnrest = (p: Pick<PlayerState, "society">): PlayerUnrest => (p.society?.unrest ?? {}) as PlayerUnrest;
export const playerUnrestOf = (p: Pick<PlayerState, "society">): PlayerUnrest => ((p.society ??= {}).unrest ??= {}) as PlayerUnrest;

export function playerUnrestDay(ctx: LifeCtx, p: PlayerState, site: string, day: number): string[] {
  const lines: string[] = [];
  const stop = stopPlayer(ctx, p, site, day);
  if (stop) lines.push(stop);
  for (const b of bandsAt(ctx, site)) {
    const line = soundOut(ctx, p, b, day);
    if (line) {
      lines.push(line);
      break;
    }
  }
  return lines;
}

const guardsAt = (ctx: LifeCtx, site: string): PersonRow[] =>
  (ctx.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.job === "guard" && !r.away).sort((a, b) => a.id.localeCompare(b.id));

/** The watch stops the player (once a day at most). Returns the line, or null. */
export function stopPlayer(ctx: LifeCtx, p: PlayerState, site: string, day: number): string | null {
  const { realm } = ctx;
  const s = realm.settlements[site];
  const order = orderAt(realm, site, day);
  if (!s || (!order.crackdown && !order.curfew)) return null;
  const pu = playerUnrestOf(p);
  if (pu.stopped?.some((x) => x.day === day)) return null;
  const sworn = bandsAt(ctx, site).some((b) => b.data.members.includes("player"));
  const wanted = !!playerFactionOf(realm, p)?.bounty;
  const chance = (order.crackdown ? STOP_CRACKDOWN() : STOP_CURFEW()) * (sworn || wanted ? 2 : 1);
  if (unitFor(realm.seed, "watch-stop", site, day) >= chance) return null;
  const guards = guardsAt(ctx, site);
  if (guards.length === 0) return null;
  const g = guards[Math.floor(unitFor(realm.seed, "watch-stop-who", site, day) * guards.length)]!;
  const want = (order.crackdown ? 8 : 4) * (sworn || wanted ? 2 : 1);
  const fine = transfer(realm, "player", `s:${site}`, want, "a fine taken by the watch", p, day);
  const why = [order.crackdown ? "the crackdown" : "the curfew", sworn ? "you're sworn to a band here" : "", wanted ? "a price is on your band" : ""].filter(Boolean).join(", ");
  (pu.stopped ??= []).push({ day, site, guard: g.id, fine, why });
  if (pu.stopped.length > 12) pu.stopped.splice(0, pu.stopped.length - 12);
  tally(realm, "player_stopped");
  return `${g.name} of the watch stops you in ${s.name}, turns out your pack${sworn || wanted ? " and asks a lot of questions about who you go about with" : ""}, and takes ${fine > 0 ? `${fine} copper as a "fine"` : "nothing, since you have nothing"} (${why}).`;
}

/** A band draws the player aside, if it has reason to (once per band). Returns the line, or null. */
export function soundOut(ctx: LifeCtx, p: PlayerState, b: Band, day: number): string | null {
  const { realm, store } = ctx;
  const d: BandData = b.data;
  const pu = playerUnrestOf(p);
  if (d.members.includes("player") || pu.approached?.[b.id] || (d.watched !== undefined && day < d.watched)) return null;
  const lead = store.people.get(d.leader);
  if (!lead || lead.death !== null || lead.away) return null;
  const pf = playerFactionOf(realm, p);
  const v = viewOf(store, lead.id, "player", day);
  const reasons = [
    pf && (pf.kind === "rebels" || pf.kind === "liberation") ? "you lead a band of your own" : "",
    (p.renown ?? 0) >= ASK_RENOWN() ? "your name is known" : "",
    v.trust + v.affection >= 40 ? `${lead.name} likes you` : "",
    hateOn(store, d.target, "player", day) >= 0.2 ? `${d.targetName} has no love for you` : "",
    pu.stopped?.some((x) => x.site === b.site && day - x.day <= 2) ? "they saw the watch shake you down" : "",
  ].filter(Boolean);
  if (reasons.length === 0 || unitFor(realm.seed, "band-ask", b.id, day) >= ASK_CHANCE()) return null;
  (pu.approached ??= {})[b.id] = { day, by: lead.id, site: b.site! };
  tally(realm, "player_sounded_out");
  return `${lead.name} draws you aside: ${d.members.length} of them here are sworn against ${d.targetName}. "${d.creed}." They ask if you'll stand with them (${reasons.join("; ")}).`;
}
