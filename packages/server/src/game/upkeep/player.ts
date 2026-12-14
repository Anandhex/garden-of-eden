import type { PlayerState } from "../../npc/types.js";
import { config } from "../../config.js";
import { addDeed } from "../realm/figures.js";
import { sink, transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { careCost, headWill, PUBLIC_CARE } from "./day.js";
import { careOf, careWords } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player and a place's streets (N71, the part the first cut left out). Three ways in:
 *
 * - **Pay for the streets**: coin from the player's purse buys days of the place's works (`careCost` a day), each worth what the head's
 *   full spending would be. A gift worth a season's works or more is news, and the place's people think well of the giver.
 * - **Petition the head**: once a season, the player asks the head to spend on the streets. A generous head (or one the player's renown
 *   leans on) pays for a fortnight of works from the coffers at once; a greedy one says no, and that is remembered.
 * - **A day's work cleaning**: once a day, eight hours with a broom and a barrow. The streets gain a little; a head who spends on the works
 *   pays the day's wage from the coffers, a mean one doesn't.
 */

/** Points of care a day of works can buy, at most, from one gift (the street gangs can only do so much at once). */
export const GIFT_CAP = knob("upkeep.gift_cap", 20, [0, 80], "The player and a place's streets (N71, the part the first cut left out). Three ways in: - **Pay for the streets**: coin from the player's purse buys days of the place's works (`careCost` a day), each worth what the head's full spending...", { int: true });
export const PETITION_DAYS = knob("upkeep.petition_days", 14, [0, 56], "PETITION_DAYS in game/upkeep/player.ts", { int: true });
export const CLEAN_CARE = knob("upkeep.clean_care", 1.2, [0, 4.8], "CLEAN_CARE in game/upkeep/player.ts");
export const CLEAN_WAGE = knob("upkeep.clean_wage", 3, [0, 12], "CLEAN_WAGE in game/upkeep/player.ts", { int: true });

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const season = (day: number) => Math.floor(day / Math.max(4, Math.round(config.daysPerYear / 4)));

export function payForStreets(realm: Realm, p: PlayerState, site: string, amount: number, day: number): { ok: boolean; lines: string[]; points: number } {
  const s = realm.settlements[site];
  if (!s || s.way || s.abandoned) return { ok: false, lines: ["There are no streets here to mend."], points: 0 };
  const n = Math.floor(amount);
  if (n <= 0) return { ok: false, lines: ["Say how much."], points: 0 };
  if (p.money < n) return { ok: false, lines: [`You have ${p.money} copper.`], points: 0 };
  const full = careCost(realm, s);
  const before = careOf(s);
  const points = Math.min(GIFT_CAP(), Math.round(((PUBLIC_CARE() * n) / Math.max(1, full)) * 10) / 10);
  if (points <= 0) return { ok: false, lines: ["That wouldn't mend a gutter."], points: 0 };
  // The coin leaves with the player's purse: it goes on wages and stone (sunk), as the head's own spending does.
  sink(realm, "player", n, "the player paid for the streets", p, day);
  s.care = clamp(before + points);
  const given = ((p.society ??= {}).streets ??= {}) as Record<string, number>;
  given[site] = (given[site] ?? 0) + n;
  if (n >= full * 12) {
    p.renown = Math.min(100, (p.renown ?? 0) + 3);
    realmNews(realm, day, site, "upkeep", `A stranger paid for ${s.name}'s streets to be mended.`, 4, [s.name], { why: `${n} copper for the works` });
    tally(realm, "player_street_gifts");
  }
  return { ok: true, lines: [`You pay ${n} copper for the works. ${s.name}'s streets are ${careWords(s.care)} now.`], points };
}

export function petitionHead(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; points: number } {
  const s = realm.settlements[site];
  if (!s || s.way || s.abandoned) return { ok: false, lines: ["There's nobody to petition."], points: 0 };
  const head = s.leader ? realm.figures[s.leader] : undefined;
  if (!head?.alive) return { ok: false, lines: ["Nobody rules here to petition."], points: 0 };
  const asked = ((p.society ??= {}).petitions ??= {}) as Record<string, number>;
  if (asked[site] === season(day)) return { ok: false, lines: [`${head.name} has heard you this season already.`], points: 0 };
  asked[site] = season(day);
  const will = headWill(realm, s) + (p.renown ?? 0) / 200;
  if (will < 0.6) {
    ((p.society!.petitionsRefused ??= {}) as Record<string, number>)[site] = day;
    return { ok: false, lines: [`${head.name} hears you out, and says the coffers are for better things than gutters.`], points: 0 };
  }
  const full = careCost(realm, s);
  const spent = sink(realm, `s:${site}`, Math.round(full * PETITION_DAYS()), "street works on a petition", undefined, day);
  const points = Math.round(((PUBLIC_CARE() * spent) / Math.max(1, full)) * 10) / 10;
  s.care = clamp(careOf(s) + points);
  addDeed(head, `mended ${s.name}'s streets on a petition`);
  realmNews(realm, day, site, "upkeep", `${head.name} set men to mend ${s.name}'s streets after a petition.`, 3, [head.name, s.name], { why: "asked to by a stranger" });
  return { ok: true, lines: [spent > 0 ? `${head.name} agrees, and sets men to the streets: ${spent} copper from the coffers.` : `${head.name} agrees, but there's nothing in the coffers to spend.`], points };
}

export function cleanStreets(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; points: number } {
  const s = realm.settlements[site];
  if (!s || s.way || s.abandoned) return { ok: false, lines: ["There are no streets here."], points: 0 };
  const cleaned = ((p.society ??= {}).cleaned ??= {}) as Record<string, number>;
  if (cleaned[site] === day) return { ok: false, lines: ["You've done a day's sweeping already."], points: 0 };
  cleaned[site] = day;
  s.care = clamp(careOf(s) + CLEAN_CARE());
  const paid = headWill(realm, s) >= 0.5 ? transfer(realm, `s:${site}`, "player", CLEAN_WAGE(), "a day's street cleaning", p, day) : 0;
  return { ok: true, lines: [`A day with a broom and a barrow in ${s.name}'s lanes.${paid > 0 ? ` The head's clerk pays you ${paid} copper.` : " Nobody pays you for it."}`], points: CLEAN_CARE() };
}
