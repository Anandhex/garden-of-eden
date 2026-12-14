import type { PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import type { Realm } from "../realm/types.js";
import { ENCHANT_WORDS, enchantmentOf, enchantItem, kindForSchool } from "./enchant.js";
import { schoolById } from "./model.js";
import { isCursed, isWildStone } from "./places.js";
import { magicOfPlayer } from "./player.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player at a magical place (N51 magical places): the gifted can **draw** on standing stones (their strength comes back; out in the deep
 * wilds the power comes wild and may hurt) and **enchant** what they carry there (a school learned to rank 2 or more, and MP); a cursed
 * ruin is dangerous to search, and may hold a forbidden book (a grimoire the toll finds, N47/N51).
 */
export const DRAW_EVERY_DAYS = knob("magic.draw_every_days", 3, [0, 12], "The player at a magical place (N51 magical places): the gifted can **draw** on standing stones (their strength comes back; out in the deep wilds the power comes wild and may hurt) and **enchant** what they carry there (a school learned...", { int: true });
export const ENCHANT_MP = knob("magic.enchant_mp", 10, [0, 40], "ENCHANT_MP in game/magic/placesPlayer.ts", { int: true });
/** The chance a cursed ruin's searcher is struck by it, and finds a forbidden book in it. */
export const CURSE_STRIKES = knob("magic.curse_strikes", 0.4, [0, 1], "The chance a cursed ruin's searcher is struck by it, and finds a forbidden book in it.");
export const GRIMOIRE_IN_RUIN = knob("magic.grimoire_in_ruin", 0.3, [0, 1], "GRIMOIRE_IN_RUIN in game/magic/placesPlayer.ts");

const maxMpOf = (p: PlayerState, gift: number): number => p.maxMp ?? 6 + 4 * gift;

/** What the stones offer the player beyond looking: drawing and enchanting, for the gifted. */
export function stoneOffers(realm: Realm | undefined, p: PlayerState): Array<{ op: string; label: string }> {
  if (!realm) return [];
  const m = p.society?.magic as { gift?: number; schools?: Record<string, number> } | undefined;
  const out: Array<{ op: string; label: string }> = [];
  if ((m?.gift ?? 0) > 0) out.push({ op: "draw", label: "Draw on the stones" });
  if (Object.entries(m?.schools ?? {}).some(([sc, r]) => r >= 2 && kindForSchool(sc))) out.push({ op: "enchant", label: `Work an enchantment into your gear (${ENCHANT_MP()} MP)` });
  return out;
}

/** Looking at the stones: the gifted feel the line. */
export function lookAtStones(realm: Realm, p: PlayerState, placeId: string): string[] {
  const m = magicOfPlayer(realm.seed, p);
  if (m.gift <= 0) return [];
  return [isWildStone(placeId) ? "Something in the stones pulls at you, and it isn't steady: wild magic, out here past the roads." : "You feel it under your feet: a line of strength running from these stones away across the country. A ley line."];
}

/** Draw on the stones: MP back to full, once in a few days; wild stones may burn the one drawing. */
export function drawOnStones(realm: Realm, p: PlayerState, placeId: string, day: number, rng: Rng): string[] {
  const m = magicOfPlayer(realm.seed, p);
  if (m.gift <= 0) return ["You lay a hand on the stone. It's cold, and that's all."];
  const drawn = ((p.society ??= {}).drawn ??= {}) as Record<string, number>;
  if (drawn[placeId] !== undefined && day - drawn[placeId]! < DRAW_EVERY_DAYS()) return ["The stones are spent for you; give them a few days."];
  drawn[placeId] = day;
  p.mp = maxMpOf(p, m.gift);
  if (isWildStone(placeId) && rng() < 0.35) {
    const hurt = Math.max(1, Math.round(p.maxHp * 0.15));
    p.hp = Math.max(1, p.hp - hurt);
    return [`The power comes all at once and wild, more than you can hold. Your strength is full, but it scorches you (−${hurt} HP).`];
  }
  return ["You stand among the stones and let the line fill you. Your strength comes back."];
}

/** Enchant what the player wears or wields, at the stones: the best school they know to rank 2+, MP spent; the place makes it strong. */
export function enchantAtStones(realm: Realm, store: Pick<WorldStore, "notables">, p: PlayerState, placeId: string, day: number): string[] {
  const m = magicOfPlayer(realm.seed, p);
  const school = Object.entries(m.schools)
    .filter(([sc, r]) => r >= 2 && kindForSchool(sc))
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0];
  if (!school) return ["You'd need to know a school well (rank 2) to work it into anything."];
  if ((p.mp ?? 0) < ENCHANT_MP()) return [`You haven't the strength left (${ENCHANT_MP()} MP).`];
  const kind = kindForSchool(school[0])!;
  const slot = kind === "keen" ? "weapon" : "armor";
  const key = p.equipment?.[slot];
  if (!key) return [kind === "keen" ? "You'd need a weapon in your hand to make it keen." : "You'd need armour or a shield on to ward it."];
  if (enchantmentOf(realm, key)) return ["It's already enchanted."];
  const power = school[1] - 1 + (isWildStone(placeId) ? 0 : 1);
  const k = enchantItem(realm, store, key, { holder: "player", holderName: p.name, school: school[0], power, by: "player", byName: p.name, day });
  if (!k) return ["The working won't take."];
  p.mp = (p.mp ?? 0) - ENCHANT_MP();
  const n = p.inventory[key] ?? 0;
  if (n > 0 && k !== key) {
    p.inventory[key] = n - 1;
    if (p.inventory[key] === 0) delete p.inventory[key];
    p.inventory[k] = (p.inventory[k] ?? 0) + 1;
  }
  (p.equipment ??= {})[slot] = k;
  return [`You work ${schoolById(school[0])?.words ?? school[0]} into it, there among the stones. It's ${ENCHANT_WORDS[kind]} now.`];
}

/** Searching a cursed ruin: a curse may strike (hurt), and a forbidden book may be found. Null if the ruin isn't cursed. */
export function searchCursed(realm: Realm, p: PlayerState, placeId: string, rng: Rng): string[] | null {
  if (!placeId.startsWith("ruin") || !isCursed(realm.seed, placeId)) return null;
  const out: string[] = ["A cold comes off these stones that the weather doesn't explain. The place is cursed."];
  if (rng() < CURSE_STRIKES()) {
    const hurt = Math.max(1, Math.round(p.maxHp * 0.15));
    p.hp = Math.max(1, p.hp - hurt);
    out.push(`Something in the dark takes hold of you and lets go (−${hurt} HP).`);
  }
  if (rng() < GRIMOIRE_IN_RUIN()) {
    p.inventory["grimoire_necromancy"] = (p.inventory["grimoire_necromancy"] ?? 0) + 1;
    out.push("Under a fallen lintel, wrapped in rotten leather: a necromancer's book. Carrying it is a crime where the art is banned.");
  }
  return out;
}
