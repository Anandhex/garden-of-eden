import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { unitFor } from "../dice.js";
import { armyOf, declareWar, endWar, shiftOpinion, treatiesBetween, warOf } from "../realm/diplomacy.js";
import { tally } from "../realm/log.js";
import type { Kingdom, Party, Realm, War } from "../realm/types.js";
import { warVote } from "../rule/council.js";
import { kingdomsOf } from "./model.js";
import { playerKingdom } from "./player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * War and peace from the player's court panel (N64). The ruler of a kingdom of their own (kingdoms/player.ts) can **declare war** on a
 * standing kingdom and **sue for peace** in a war they are in; the realm's own wars, peace and tribute (game/realm/diplomacy.ts) do the
 * rest. A war cannot be declared on a crown the player is bound to (mutual defence, a marriage alliance), while one is already going, in
 * the first `FRESH_PEACE` days after a war with that crown ended, or where the realm's council (N75) votes against. Peace is asked of the
 * enemy: one that is losing, or worn out, or on warm terms, takes it; one that is winning takes it only on its own terms, which is to be
 * the winner (the usual tribute); asking again waits `ASK_AGAIN` days.
 */
export const FRESH_PEACE = knob("kingdoms.fresh_peace", 60, [0, 240], "War and peace from the player's court panel (N64). The ruler of a kingdom of their own (kingdoms/player.ts) can **declare war** on a standing kingdom and **sue for peace** in a war they are in; the realm's own wars, peace and tribute...", { int: true });
export const ASK_AGAIN = knob("kingdoms.ask_again", 14, [0, 56], "ASK_AGAIN in game/kingdoms/court.ts", { int: true });

const courtOf = (realm: Realm) => (kingdomsOf(realm).court ??= { declared: 0, peaces: 0, asked: {} });

/** The war the player's kingdom is in, from its side. */
export function playerWar(realm: Realm): { war: War; side: "attackers" | "defenders"; enemy: Party; ours: number } | null {
  const k = playerKingdom(realm);
  const w = k ? warOf(realm, `k:${k.id}`) : null;
  if (!k || !w) return null;
  const enemy = (w.side === "attackers" ? w.war.defenders : w.war.attackers)[0]!;
  return { war: w.war, side: w.side, enemy, ours: w.side === "attackers" ? w.war.score : -w.war.score };
}

/** Why the player's crown can't go to war with `target` now, or null. */
export function warRefusal(realm: Realm, targetId: string, day: number): string | null {
  const k = playerKingdom(realm);
  const t = realm.kingdoms[targetId];
  if (!config.society.newKingdoms || !k) return "You rule no kingdom.";
  if (!t || t.fallen || t.id === k.id) return "There's no such crown to fight.";
  if (warOf(realm, `k:${k.id}`)) return `${k.name} is at war already.`;
  const bound = treatiesBetween(realm, [`k:${k.id}`], [`k:${t.id}`], day, ["mutual_defense", "marriage_alliance"])[0];
  if (bound) return `${k.name} is sworn to ${t.name} (${bound.kind === "marriage_alliance" ? "a marriage alliance" : "mutual defence"}).`;
  const last = realm.wars.filter((w) => w.end !== undefined && [...w.attackers, ...w.defenders].includes(`k:${k.id}`) && [...w.attackers, ...w.defenders].includes(`k:${t.id}`)).sort((a, b) => b.end! - a.end!)[0];
  if (last && day - last.end! < FRESH_PEACE()) return `The peace with ${t.name} is only ${day - last.end!} days old.`;
  return null;
}

/** The player's court declares war. The council, if there is one, must vote for it. */
export function declareWarOn(realm: Realm, p: PlayerState, targetId: string, day: number): { ok: boolean; lines: string[] } {
  const why = warRefusal(realm, targetId, day);
  if (why) return { ok: false, lines: [why] };
  const k = playerKingdom(realm)!;
  const t = realm.kingdoms[targetId]!;
  const vote = warVote(realm, k, t, day);
  if (!vote.ok) return { ok: false, lines: [`The council will not have it: ${vote.text}.`] };
  declareWar(realm, [`k:${k.id}`], [`k:${t.id}`], day, `${p.name}, ruling ${k.name}, has called its banners against ${t.name}${vote.text ? ` (${vote.text})` : ""}`);
  shiftOpinion(realm, t.id, k.id, -25);
  courtOf(realm).declared++;
  tally(realm, "player_wars");
  return { ok: true, lines: [`You declare war on ${t.name}. Their capital is ${realm.settlements[t.capital]?.name ?? t.capital}; ${k.name}'s men will march.`] };
}

/** How the enemy answers a plea for peace: yes (white peace), yes as the winner (the player pays), or no. */
export function peaceAnswer(realm: Realm, day: number): { answer: "peace" | "yields" | "pays" | "no"; why: string } | null {
  const pw = playerWar(realm);
  const k = playerKingdom(realm);
  if (!pw || !k || pw.enemy[0] !== "k") return pw ? { answer: "no", why: "Those you fight will not treat with you: they are not a crown." } : null;
  const foe = realm.kingdoms[pw.enemy.slice(2)];
  if (!foe || foe.fallen) return { answer: "peace", why: "There is no one left to treat with." };
  if (pw.ours >= 30) return { answer: "yields", why: `${foe.name} is beaten and will treat.` };
  if (pw.ours <= -30) return { answer: "pays", why: `${foe.name} is winning: it will treat as the winner, for tribute.` };
  const weary = foe.weariness >= 25 || k.weariness >= 25;
  const warm = (foe.opinion[k.id] ?? 0) >= -40;
  const long = day - pw.war.start >= 60;
  if (!(weary || warm || long)) return { answer: "no", why: `${foe.name} has not had enough yet.` };
  return unitFor(realm.seed, "peace-plea", pw.war.id, day) < 0.6 ? { answer: "peace", why: `${foe.name} will lay down its arms.` } : { answer: "no", why: `${foe.name} sends the envoys home.` };
}

/** The player sues for peace in the war their kingdom is in. */
export function suePeace(realm: Realm, p: PlayerState, day: number): { ok: boolean; lines: string[] } {
  const pw = playerWar(realm);
  const k = playerKingdom(realm);
  if (!pw || !k) return { ok: false, lines: [k ? `${k.name} is not at war.` : "You rule no kingdom."] };
  const asked = courtOf(realm).asked;
  if (asked[pw.war.id] !== undefined && day - asked[pw.war.id]! < ASK_AGAIN()) return { ok: false, lines: [`You asked for peace ${day - asked[pw.war.id]!} days ago. Wait for the envoys to be forgotten.`] };
  const a = peaceAnswer(realm, day)!;
  asked[pw.war.id] = day;
  if (a.answer === "no") return { ok: false, lines: [a.why] };
  const winner = a.answer === "peace" ? "none" : a.answer === "yields" ? pw.side : pw.side === "attackers" ? "defenders" : "attackers";
  endWar(realm, pw.war, day, winner, `${p.name} sued for peace for ${k.name}`);
  courtOf(realm).peaces++;
  tally(realm, "player_peaces");
  return { ok: true, lines: [a.answer === "peace" ? `Peace: ${a.why}` : a.answer === "yields" ? `${a.why} The war is yours.` : `${a.why} The war is lost, and ${k.name} will pay.`] };
}

/** The court panel's war rows: the war now (if any), and each crown that could be fought, with why not. */
export function warRows(realm: Realm, day: number): { war: { enemy: string; ours: number; days: number; words: string } | null; targets: Array<{ id: string; name: string; why: string | null; odds: string }> } {
  const k = playerKingdom(realm);
  if (!k) return { war: null, targets: [] };
  const pw = playerWar(realm);
  const mine = armyOf(realm, `k:${k.id}`, day).strength;
  const targets = Object.values(realm.kingdoms)
    .filter((t: Kingdom) => !t.fallen && t.id !== k.id)
    .sort((a, b) => (k.opinion[a.id] ?? 0) - (k.opinion[b.id] ?? 0) || (a.id < b.id ? -1 : 1))
    .slice(0, 5)
    .map((t) => {
      const theirs = armyOf(realm, `k:${t.id}`, day).strength;
      return { id: t.id, name: t.name, why: warRefusal(realm, t.id, day), odds: mine >= theirs * 1.3 ? "stronger than they" : mine * 1.3 <= theirs ? "weaker than they" : "about their match" };
    });
  return { war: pw ? { enemy: pw.enemy[0] === "k" ? realm.kingdoms[pw.enemy.slice(2)]?.name ?? pw.enemy : pw.enemy, ours: pw.ours, days: day - pw.war.start, words: pw.ours >= 30 ? "going well" : pw.ours <= -30 ? "going badly" : "even" } : null, targets };
}
