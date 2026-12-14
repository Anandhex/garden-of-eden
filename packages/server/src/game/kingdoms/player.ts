import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { tally, realmNews } from "../realm/log.js";
import { policyDef, policyOf, POLICY_KEYS, setPolicy } from "../realm/policy.js";
import type { Kingdom, Realm } from "../realm/types.js";
import { foundKingdom, qualifies } from "./day.js";
import { kingdomsOf, OFFER_DAYS, peekKingdoms, PLAYER_RENOWN, standing } from "./model.js";

/**
 * The player as founder and ruler (N64 step 6). When the free place where the player's band (N57) sits meets the rules for a kingdom, its
 * people look to the band for a crown (kingdoms/day.ts makes the offer). The player can take it, or decline and let the place's head be
 * crowned; an offer they leave lapses after `OFFER_DAYS`. Taking it founds the kingdom as any other (laws from its birth, recognition,
 * wars, endings), with the place's head as steward: a figure holds the seat and the throne in the realm's books (so every rule that asks
 * "who rules here" has a person to ask), and the laws are the player's to decree from the court panel. Laws they leave alone are kept by
 * the steward and the council as any ruler's are: the realm never waits on the player.
 */

/** The offer standing at a place for the player, if any. */
export function crownOffer(realm: Realm, site: string, day: number): { day: number; faction: string } | null {
  const o = peekKingdoms(realm)?.offers?.[site];
  if (!o || o.declined !== undefined || day - o.day >= OFFER_DAYS()) return null;
  return o;
}

/** Why the player can't take the crown here now, or null. */
export function crownRefusal(realm: Realm, p: PlayerState, site: string, day: number): string | null {
  if (!config.society.newKingdoms) return "There's no crown to be had.";
  if (!crownOffer(realm, site, day)) return "Nobody here is offering you a crown.";
  if (peekKingdoms(realm)?.player && !realm.kingdoms[peekKingdoms(realm)!.player!.k]?.fallen) return "You already wear a crown.";
  if ((p.renown ?? 0) < PLAYER_RENOWN()) return `The people would follow a name they know: you need renown ${PLAYER_RENOWN()} (you have ${p.renown ?? 0}).`;
  const s = realm.settlements[site];
  if (!s || !qualifies(realm, s, day, { anyHead: true })) return `${s?.name ?? "This place"} can't stand as a kingdom now (war, or too few people, coin or defenders).`;
  if (standing(realm) >= config.maxKingdoms) return "There is no room in the world for another crown: it must stay a free city.";
  return null;
}

/** The player takes the crown offered at the place they're in. */
export function takeCrown(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; kingdom?: Kingdom } {
  const why = crownRefusal(realm, p, site, day);
  if (why) return { ok: false, lines: [why] };
  const s = realm.settlements[site]!;
  const k = foundKingdom(realm, s, day, { player: p.name });
  (p.society ??= {}).crown = { k: k.id, day };
  p.renown = Math.min(100, (p.renown ?? 0) + 15);
  tally(realm, "player_crowned");
  const steward = realm.figures[k.ruler ?? ""];
  return { ok: true, lines: [`You take the crown of ${k.name}. ${steward ? `${steward.name} will hold ${s.name} for you as steward;` : ""} the laws are yours to set from the court.`], kingdom: k };
}

/** The player declines: the place's head will be crowned at the next weighing, if they can be. */
export function declineCrown(realm: Realm, site: string, day: number): { ok: boolean; lines: string[] } {
  const o = kingdomsOf(realm).offers?.[site];
  if (!o || o.declined !== undefined) return { ok: false, lines: ["Nobody here is offering you a crown."] };
  o.declined = day;
  const s = realm.settlements[site];
  const head = s?.leader ? realm.figures[s.leader] : undefined;
  realmNews(realm, day, site, "politics", `The crown of ${s?.name ?? site} was offered to the band that holds it, and refused.`, 4, [s?.name ?? site]);
  return { ok: true, lines: [`You refuse the crown.${head ? ` ${head.name} will take it, if they can hold it.` : ""}`] };
}

/** The player's kingdom, while it stands. */
export function playerKingdom(realm: Realm): Kingdom | null {
  const pk = peekKingdoms(realm)?.player;
  const k = pk ? realm.kingdoms[pk.k] : undefined;
  return k && !k.fallen ? k : null;
}

/** The keys the court panel offers (the realm's laws; per-school, per-neighbour and per-people keys stay with the council). */
export const COURT_KEYS = (): string[] => [...Object.keys(POLICY_KEYS), "state_faith"];

/** The player decrees a law for their kingdom. */
export function decree(realm: Realm, p: PlayerState, key: string, value: string, day: number): { ok: boolean; lines: string[] } {
  const k = playerKingdom(realm);
  if (!k) return { ok: false, lines: ["You rule no kingdom."] };
  const def = policyDef(key);
  if (!def || !COURT_KEYS().includes(key)) return { ok: false, lines: ["There's no such law to set."] };
  if (!def.values.includes(value)) return { ok: false, lines: [`The law on ${key.replace(/_/g, " ")} can be: ${def.values.join(", ")}.`] };
  if (policyOf(realm, k.id, key, day) === value) return { ok: false, lines: [`That is already the law: ${def.words[value] ?? value}.`] };
  const change = setPolicy(realm, k.id, key, value, day, `${p.name} decreed it`);
  if (!change) return { ok: false, lines: ["The decree changes nothing."] };
  kingdomsOf(realm).player!.decrees++;
  tally(realm, "player_decrees");
  return { ok: true, lines: [`By your decree, throughout ${k.name}: ${def.words[value] ?? value}.`] };
}

/** The court panel's rows: each law, what it is now, and the other values the player can decree. */
export function courtRows(realm: Realm, day: number): Array<{ key: string; now: string; words: string; options: Array<{ value: string; words: string }> }> {
  const k = playerKingdom(realm);
  if (!k) return [];
  return COURT_KEYS()
    .map((key) => {
      const def = policyDef(key)!;
      const now = policyOf(realm, k.id, key, day);
      return { key, now, words: def.words[now] ?? now, options: def.values.filter((v) => v !== now).map((v) => ({ value: v, words: def.words[v] ?? v })) };
    })
    .filter((r) => r.options.length > 0);
}
