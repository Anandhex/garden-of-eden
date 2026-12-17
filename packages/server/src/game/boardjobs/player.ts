import type { PlayerState } from "../../npc/types.js";
import type { JobRow } from "../../store/jobStore.js";
import { check, type Rng } from "../dice.js";
import { playerGainXp, QUEST_TIER_XP, type QuestTier } from "../levels.js";
import { formatMoney } from "../money.js";
import { gradeRecord, mayTake, recordJob } from "../market/grades.js";
import { complete, reopen } from "../market/jobs.js";
import type { LifeCtx } from "../people/step.js";
import { balanceOf, mint, transfer, sink } from "../realm/ledger.js";
import { tally } from "../realm/log.js";
import { playerPower } from "../realm/wilds.js";
import type { Realm } from "../realm/types.js";
import { expulsionOf } from "./expel.js";
import { BOARD, BOARD_KINDS, championDay, CHAMPION_JOB, CURE_JOB, cureHerb, ERRAND_JOB, holderWords, RESCUE_JOB } from "./model.js";
import { errandDone, errandWhat } from "./errand.js";
import { cureDone, rescueDone, stillNeeded } from "./resolve.js";
import { peekEpidemics } from "../epidemic/model.js";
import { peekDisasters } from "../disaster/model.js";
import { rescueWhat } from "./post.js";
import { PLEA_JOB } from "./model.js";
import { pleaJobDone } from "../pleas/job.js";

/**
 * The player and the new board jobs: take one off the board (first come, by grade, not while put out of the guild), then do it where
 * it is: bring the herbs for a cure (`cure`), a day's rescue after a flood or fire (`rescue`), dig at a fallen mine (`dig`, which pays the
 * job when someone is brought out), or win the game at the festival (`contest`). Paid by the place that posted it, at the board, with
 * XP and the grade by the market's rule.
 */

type Out = { ok: boolean; lines: string[] };
const no = (line: string): Out => ({ ok: false, lines: [line] });

/** Take a cure, rescue or champion's job off the board. */
export function takeBoardJob(ctx: LifeCtx, p: PlayerState, id: string, day: number): Out {
  const { realm, store } = ctx;
  const j = store.jobs.job(id);
  if (!j || !BOARD_KINDS.has(j.kind)) return no("That job isn't on the board.");
  if (j.status !== "open") return no(`That job is held by ${holderWords(realm, store, j.holder)}.`);
  const out = expulsionOf(p.grade, day);
  if (out) return no(`The guild has put you out until day ${out.until}: no board will give you a job.`);
  const g = gradeRecord(realm, "player", { player: p, day });
  if (!mayTake(g.g, j.tier)) return no(`That's a ${j.tier}-grade job; the guild has you at grade ${g.g}.`);
  if (!stillNeeded(realm, j, day, store)) return no("There's nothing left to do for that one.");
  store.jobs.putJob({ ...j, holder: "player", claimed_day: day, status: "held" });
  const how = j.kind === CURE_JOB ? `Bring ${BOARD.cureQty} ${herbOf(realm, j)} to ${realm.settlements[j.site]?.name ?? "the place"}.` : j.kind === ERRAND_JOB ? "A day's work here: do it from the board when you're ready." : j.kind === PLEA_JOB ? `${realm.settlements[j.site]?.name ?? "The place"} asked for help: see to it there, from the board.` : j.kind === CHAMPION_JOB ? `Be in the square at ${realm.settlements[j.site]?.name ?? "the place"} on day ${championDay(j.id)}, and win.` : "Go and help, while there's still time.";
  return { ok: true, lines: [`You take the job "${j.title}" (${formatMoney(j.reward)}). ${how}`] };
}

const herbOf = (realm: Realm, j: Pick<JobRow, "target">): string => {
  const o = (peekEpidemics(realm)?.outbreaks ?? []).find((x) => x.id === j.target);
  return o ? cureHerb(o.disease) : "kingsroot";
};

/** The player's job of this kind at this place, held. */
export function heldHere(ctx: LifeCtx, kind: string, site: string): JobRow | undefined {
  return ctx.store.jobs.list((j) => j.kind === kind && j.site === site && j.status === "held" && j.holder === "player")[0];
}

/** Pay the player for a board job done: from the place's coffers, XP, renown and the grade. */
export function payBoardJob(ctx: LifeCtx, p: PlayerState, j: JobRow, day: number, how: string): string[] {
  const { realm, store } = ctx;
  // A place or a guild pays from its coffers; one who asked for help pays from their own earnings (N81: the books don't keep them).
  const g = j.giver ?? "";
  const paid = g.startsWith("s:") || g.startsWith("f:") ? transfer(realm, g, "player", Math.min(j.reward, balanceOf(realm, g)), `the job "${j.title}"`, p, day) : g.startsWith("r:") ? mint(realm, "player", j.reward, `the job "${j.title}"`, p, day) : 0;
  complete(store, j.id, "player", day, how);
  playerGainXp(p, QUEST_TIER_XP[j.tier as QuestTier] ?? 20);
  p.renown = Math.min(100, (p.renown ?? 0) + 2);
  const lines = [`The job "${j.title}" is done${paid > 0 ? `: ${formatMoney(paid)}` : ""}.`];
  const ch = recordJob(gradeRecord(realm, "player", { player: p, day }), j.tier, true, day);
  if (ch && ch.how !== "trial-set") lines.push(ch.how === "trial" ? `You passed the guild's trial: grade ${ch.to}.` : `The guild makes you grade ${ch.to}.`);
  tally(realm, "board_jobs_by_player");
  return lines;
}

/** Bring the herbs for a cure job the player holds here: they're used up, the sick are nursed with them, and the place pays. */
export function playerCure(ctx: LifeCtx, p: PlayerState, site: string, day: number): Out {
  const { realm } = ctx;
  const j = heldHere(ctx, CURE_JOB, site);
  if (!j) return no("You hold no cure job here.");
  const herb = herbOf(realm, j);
  if ((p.inventory[herb] ?? 0) < BOARD.cureQty) return no(`You need ${BOARD.cureQty} ${herb}; you have ${p.inventory[herb] ?? 0}.`);
  if (!cureDone(realm, j, "player", p.name, day)) {
    reopen(ctx.store, j.id, day, "expired", "the sickness had passed", false);
    return no("The sickness has passed; nobody needs it now.");
  }
  p.inventory[herb] = (p.inventory[herb] ?? 0) - BOARD.cureQty;
  if ((p.inventory[herb] ?? 0) <= 0) delete p.inventory[herb];
  return { ok: true, lines: [`You hand over the ${herb}; the healers steep it for the sick of ${realm.settlements[site]?.name ?? "the place"}.`, ...payBoardJob(ctx, p, j, day, "the player brought the herbs")] };
}

/** A day's rescue after a flood or a fire, on a job the player holds here: a check on strength, then the rescue and the pay. */
export function playerRescue(ctx: LifeCtx, p: PlayerState, site: string, day: number, rng: Rng): Out {
  const { realm, store } = ctx;
  const j = heldHere(ctx, RESCUE_JOB, site);
  if (!j) return no("You hold no rescue job here.");
  const d = (peekDisasters(realm)?.list ?? []).find((x) => x.id === j.target);
  const what = d ? rescueWhat(d, day) : null;
  if (what === "collapse") return no("The miners are dug out by hand: dig with the others.");
  const res = check(rng, p.attributes.strength, what === "flood" ? 12 : 10);
  if (!res.success) {
    const hurt = Math.ceil(p.maxHp * 0.08);
    p.hp = Math.max(1, p.hp - hurt);
    return { ok: false, lines: [`You work all day ${what === "flood" ? "in the cold water" : "in the ash"}, but get little done (−${hurt} HP). The job is still yours.`] };
  }
  const r = rescueDone(realm, store, j, "player", p.name, playerPower(p, realm), day, rng);
  if (!r.ok) {
    reopen(store, j.id, day, "expired", r.words, false);
    return no(`Too late: ${r.words}.`);
  }
  return { ok: true, lines: [`You ${r.words}.`, ...payBoardJob(ctx, p, j, day, "the player did the rescue")] };
}

/** What an errand asks of the player: a check on this attribute against this. */
export const ERRAND_CHECK = { vermin: { attr: "agility", dc: 9 }, haul: { attr: "strength", dc: 9 }, patrol: { attr: "endurance", dc: 10 }, firewood: { attr: "endurance", dc: 9 }, mend: { attr: "intelligence", dc: 10 } } as const;

/** A day's errand the player holds here (rats, hauling, a patrol): a check, then the work and the pay. A failed patrol may hurt. */
export function playerErrand(ctx: LifeCtx, p: PlayerState, site: string, day: number, rng: Rng): Out {
  const { realm } = ctx;
  const j = heldHere(ctx, ERRAND_JOB, site);
  if (!j) return no("You hold no errand here.");
  const what = errandWhat(j);
  const c = ERRAND_CHECK[what];
  const res = check(rng, p.attributes[c.attr] ?? 10, c.dc + (what === "patrol" && j.tier !== "F" ? 2 : 0));
  const done = res.success ? errandDone(realm, j, playerPower(p, realm), rng) : { ok: false, words: "" };
  if (!done.ok) {
    if (what === "patrol" && !res.success) {
      const hurt = Math.ceil(p.maxHp * 0.06);
      p.hp = Math.max(1, p.hp - hurt);
      return { ok: false, lines: [`Something on the road gets the better of you (−${hurt} HP). The errand is still yours.`] };
    }
    return { ok: false, lines: [`You work at it all day and get little done${done.words ? `: you ${done.words}` : ""}. The errand is still yours.`] };
  }
  return { ok: true, lines: [`You ${done.words}.`, ...payBoardJob(ctx, p, j, day, "the player did it")] };
}

/** After the player's dig at a fallen mine (disaster/day.ts `rescueMiners`): if they hold the rescue job and brought someone out, it's done. */
export function afterDig(ctx: LifeCtx, p: PlayerState, site: string, saved: number, day: number): string[] {
  const j = heldHere(ctx, RESCUE_JOB, site);
  if (!j || saved <= 0) return [];
  return payBoardJob(ctx, p, j, day, "the player dug them out");
}

/**
 * A game of a contest day is decided (leisure/contests.ts `holdGame`): a champion's job for that game there and then goes to the winner.
 * A townsperson who won is paid by the place (their purse is outside the books); the player, if they held it and won, is paid by
 * `championPaid`; the player who held it and didn't win has failed it.
 */
export function championDecided(ctx: LifeCtx, site: string, day: number, game: string, winner: string | null): void {
  const { realm, store } = ctx;
  const j = store.jobs.job(`champion:${site}:${day}`);
  if (!j || j.target !== game || (j.status !== "open" && j.status !== "held") || !winner) return;
  if (winner === "player") return;
  if (j.holder === "player") {
    reopen(store, j.id, day, "failed", `${store.people.get(winner)?.name ?? "someone else"} won it`, false);
    return;
  }
  const paid = sink(realm, `s:${site}`, Math.min(j.reward, realm.settlements[site]?.treasury ?? 0), `the champion's pay to ${store.people.get(winner)?.name ?? winner}`, undefined, day);
  complete(store, j.id, winner, day, `won it${paid > 0 ? `, and was paid ${paid}` : ""}`);
  tally(realm, "board_champions_done");
}

/** The player won the game a champion's job was for: paid if they held it, or if nobody did. */
export function championPaid(ctx: LifeCtx, p: PlayerState, site: string, day: number, game: string): string[] {
  const j = ctx.store.jobs.job(`champion:${site}:${day}`);
  // Held by the player, or still open: whoever wins it is the champion.
  if (!j || j.target !== game || !((j.status === "held" && j.holder === "player") || j.status === "open")) return [];
  return payBoardJob(ctx, p, j, day, "the player won it");
}

/** A plea's job the player holds here (N81): the sick seen to, or the deer kept off the crops. A day's work, by the player's strength. */
export function playerPlea(ctx: LifeCtx, p: PlayerState, site: string, day: number, rng: Rng): Out {
  const { realm, store } = ctx;
  const j = heldHere(ctx, PLEA_JOB, site);
  if (!j) return no("You hold nobody's plea here.");
  const r = pleaJobDone(realm, store, j, "player", p.name, playerPower(p, realm), day, rng);
  if (!r.ok) {
    if (r.words === "it had been seen to already") {
      reopen(store, j.id, day, "expired", r.words, false);
      return no("Someone saw to it already; nobody needs you now.");
    }
    return { ok: false, lines: [`You work at it all day: you ${r.words}. The job is still yours.`] };
  }
  return { ok: true, lines: [`You ${r.words}.`, ...payBoardJob(ctx, p, j, day, "the player saw to it")] };
}
