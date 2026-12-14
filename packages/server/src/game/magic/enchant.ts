import type { WorldStore } from "../db.js";
import { notableIdOf } from "../items.js";
import { historyOf, makeNotable, keyOf, becomeNotable, HISTORY_KEPT } from "../items/notable.js";
import type { Realm } from "../realm/types.js";
import { magicOf, peekMagic, schoolById } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Enchanted items (N51 "magical things", N43): an item a mage has worked a school into. Every enchanted item is notable (N43 decision 3):
 * it has a row, a history with an `enchanted` entry and fame. What the enchantment does is kept by the realm's magic state
 * (`society.magic.enchanted[itemId]`): its kind and power, which the fights read (`enchantPower`).
 *
 * - **keen** (fire, air, earth, water): a weapon that bites deeper.
 * - **warded** (warding): armour or a shield that turns blows.
 * - **blessed** (healing, growth): a charm that keeps its bearer on their feet.
 *
 * Each is worth 2 power a rank in a fight (capped at 6 for one bearer), and counts half a battle mage in the realm's fights (inside N51's
 * +15% cap).
 */
export type EnchantKind = "keen" | "warded" | "blessed";

export interface Enchantment {
  kind: EnchantKind;
  school: string;
  /** 1..3: the enchanter's rank in the school, and the place's strength. */
  power: number;
  by: string;
  byName: string;
  day: number;
  site?: string;
}

/** Power an enchantment adds a rank; the most one bearer gains. */
export const ENCHANT_POWER = knob("magic.enchant_power", 2, [0, 8], "Power an enchantment adds a rank; the most one bearer gains.", { int: true });
export const ENCHANT_CAP = knob("magic.enchant_cap", 6, [0, 24], "ENCHANT_CAP in game/magic/enchant.ts", { int: true });

export function kindForSchool(school: string): EnchantKind | null {
  if (["fire", "air", "earth", "water", "elemental", "draconic"].includes(school)) return "keen";
  if (school === "warding" || school === "runes") return "warded";
  if (school === "healing" || school === "growth" || school === "elven") return "blessed";
  return null;
}

export const enchantedOf = (realm: Realm): Record<string, Enchantment> => ((magicOf(realm) as { enchanted?: Record<string, Enchantment> }).enchanted ??= {});
export const peekEnchanted = (realm: Realm): Record<string, Enchantment> => ((peekMagic(realm) as { enchanted?: Record<string, Enchantment> } | undefined)?.enchanted ?? {});
export const enchantmentOf = (realm: Realm, itemKeyOrId: string): Enchantment | undefined => peekEnchanted(realm)[notableIdOf(itemKeyOrId) ?? itemKeyOrId];

export const ENCHANT_WORDS: Record<EnchantKind, string> = { keen: "keen", warded: "warded", blessed: "blessed" };

/**
 * Work an enchantment into an item. `key` is an inventory key (made notable if it isn't yet) and `holder` who holds it. Returns the key
 * to hold it under now, or null if the school can't enchant.
 */
export function enchantItem(
  realm: Realm,
  store: Pick<WorldStore, "notables">,
  key: string,
  o: { holder: string; holderName?: string; school: string; power: number; by: string; byName: string; day: number; site?: string },
): string | null {
  const kind = kindForSchool(o.school);
  if (!kind) return null;
  const k = becomeNotable(realm, store, key, { holder: o.holder, ...(o.holderName ? { holderName: o.holderName } : {}), day: o.day, ...(o.site ? { site: o.site } : {}), how: "given" });
  const id = notableIdOf(k);
  const row = id ? store.notables.get(id) : undefined;
  if (!id || !row) return null;
  const power = Math.max(1, Math.min(3, Math.round(o.power)));
  const h = historyOf(row);
  h.push({ day: o.day, kind: "enchanted", who: o.by, name: o.byName, what: `${ENCHANT_WORDS[kind]} with ${schoolById(o.school)?.words ?? o.school} (${power})`, ...(o.site ? { site: o.site } : {}) });
  store.notables.put({ ...row, fame: Math.min(100, row.fame + 6 + 4 * power), history: JSON.stringify(h.length > HISTORY_KEPT() + 4 ? [h[0]!, ...h.slice(-HISTORY_KEPT())] : h) });
  enchantedOf(realm)[id] = { kind, school: o.school, power, by: o.by, byName: o.byName, day: o.day, ...(o.site ? { site: o.site } : {}) };
  return k;
}

/** Make a new enchanted item for a holder (a mage's work for their lord, or their own). Returns its id. */
export function makeEnchanted(realm: Realm, store: Pick<WorldStore, "notables">, base: string, tier: string, o: Parameters<typeof enchantItem>[3]): string | null {
  const row = makeNotable(realm, store, { base, tier, holder: o.holder, ...(o.holderName ? { holderName: o.holderName } : {}), day: o.day, ...(o.site ? { site: o.site } : {}), maker: o.by, makerName: o.byName, how: "made" });
  const k = enchantItem(realm, store, keyOf(row), o);
  return k ? (notableIdOf(k) ?? null) : null;
}

/** What the enchanted things among some keys (worn or held) add to their bearer's power in a fight. */
export function enchantPower(realm: Realm | null | undefined, keys: Iterable<string | undefined>): number {
  if (!realm) return 0;
  const all = peekEnchanted(realm);
  let n = 0;
  for (const k of keys) {
    const id = k ? notableIdOf(k) : undefined;
    const e = id ? all[id] : undefined;
    if (e) n += ENCHANT_POWER() * e.power;
  }
  return Math.min(ENCHANT_CAP(), n);
}

/** Does a figure carry something enchanted (for the battle-mage bonus)? */
export const carriesEnchanted = (realm: Realm, items: readonly string[] | undefined): boolean => (items ?? []).some((id) => !!peekEnchanted(realm)[id]);
