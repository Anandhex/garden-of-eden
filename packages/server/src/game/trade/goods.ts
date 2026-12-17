import { parseItem } from "../items.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The goods of the living economy (N94 E1): about fifteen things every place keeps a stock and a price of. A good's price follows its stock
 * against what the place needs of it (`need` a head a day, times its people, times `COVER` days), so a raided mine makes iron dear and a
 * good harvest makes bread cheap. Grain is the place's own stores (`settlement.food`, 0..100): its stock is worked out from them, never kept
 * twice. Flour is the step between grain and bread (E17); wool goes into cloth and iron into tools and weapons.
 */
export const GOODS = ["grain", "flour", "bread", "meat", "ale", "wool", "cloth", "timber", "stone", "iron", "tools", "weapons", "salt", "herbs", "horses", "luxuries", "firewood", "charcoal", "oil", "tallow", "hay", "hides", "leather", "soap"] as const;
export type Good = (typeof GOODS)[number];

/**
 * The goods of N105 (everything needs something): what a place's things burn and eat. The place's own supply week (game/supply) makes and
 * uses them from its stores, then buys what it lacks from this market and sells what it has spare. The market's daily per-head making and
 * using passes them by, so nothing is counted twice. Pedlars, prices and merchants treat them like any other good.
 */
export const SUPPLY_GOODS: ReadonlySet<Good> = new Set<Good>(["firewood", "charcoal", "oil", "tallow", "hay", "hides", "leather", "soap"]);

export interface GoodDef {
  /** Copper for one unit when stock is what the place needs. */
  base: number;
  /** Units a head eats or uses a day (flour: what bakers turn into bread, counted in bread's need). */
  need: number;
  /** Words for talk: "bread", "a sack of flour". */
  word: string;
  unit: string;
}

export const GOOD_DEFS: Record<Good, GoodDef> = {
  grain: { base: 2, need: 0.02, word: "grain", unit: "sack" },
  flour: { base: 3, need: 0.03, word: "flour", unit: "sack" },
  bread: { base: 4, need: 0.03, word: "bread", unit: "loaf" },
  meat: { base: 6, need: 0.01, word: "meat", unit: "side" },
  ale: { base: 3, need: 0.02, word: "ale", unit: "jug" },
  wool: { base: 4, need: 0.008, word: "wool", unit: "fleece" },
  cloth: { base: 12, need: 0.004, word: "cloth", unit: "bolt" },
  timber: { base: 5, need: 0.005, word: "timber", unit: "beam" },
  stone: { base: 4, need: 0.003, word: "stone", unit: "cartload" },
  iron: { base: 10, need: 0.004, word: "iron", unit: "bar" },
  tools: { base: 25, need: 0.001, word: "tools", unit: "set" },
  weapons: { base: 40, need: 0.0006, word: "blades", unit: "blade" },
  salt: { base: 6, need: 0.004, word: "salt", unit: "block" },
  herbs: { base: 5, need: 0.003, word: "herbs", unit: "bundle" },
  horses: { base: 300, need: 0.00005, word: "horses", unit: "horse" },
  luxuries: { base: 80, need: 0.0005, word: "fine goods", unit: "bale" },
  firewood: { base: 1, need: 0.04, word: "firewood", unit: "load" },
  charcoal: { base: 3, need: 0.004, word: "charcoal", unit: "sack" },
  oil: { base: 4, need: 0.002, word: "lamp oil", unit: "jar" },
  tallow: { base: 3, need: 0.002, word: "tallow", unit: "block" },
  hay: { base: 1, need: 0.02, word: "hay", unit: "bundle" },
  hides: { base: 4, need: 0.001, word: "hides", unit: "hide" },
  leather: { base: 10, need: 0.0015, word: "leather", unit: "hide" },
  soap: { base: 2, need: 0.005, word: "soap", unit: "cake" },
};

/** Days of need a place likes to have in stock: at that stock a good is at its base price. */
export const COVER = knob("trade.cover", 20, [0, 80], "Days of need a place likes to have in stock: at that stock a good is at its base price.", { int: true });
/** Grain units a head a point of stores (a store of 100 for 100 people is 500 sacks). */
export const GRAIN_UNIT = knob("trade.grain_unit", 0.05, [0, 1], "Grain units a head a point of stores (a store of 100 for 100 people is 500 sacks).");
/** The stores (0..100) at which grain is at its base price. */
export const GRAIN_EVEN = knob("trade.grain_even", 50, [0, 200], "The stores (0..100) at which grain is at its base price.", { int: true });
/** How far a price may move from its base, down and up. */
export const PRICE_FLOOR = knob("trade.price_floor", 0.5, [0, 1], "How far a price may move from its base, down and up.");
export const PRICE_CEIL = knob("trade.price_ceil", 3, [0, 12], "PRICE_CEIL in game/trade/goods.ts", { int: true });

/** The good a game item is priced as (an item's name, e.g. "bread loaf", "iron ore", "horseshoe"), or null for one the economy doesn't price. */
export function goodOfItem(item: string): Good | null {
  const parsed = parseItem(item);
  const name = (parsed?.name ?? item).toLowerCase();
  const def = parsed?.def;
  if (def?.weapon !== undefined || def?.armor !== undefined) return "weapons";
  if (name.includes("bread") || name.includes("loaf") || name.includes("pie")) return "bread";
  if (name.includes("flour")) return "flour";
  if (name.includes("ale") || name.includes("beer") || name.includes("mead") || name.includes("wine")) return "ale";
  if (name.includes("turnip") || name.includes("grain") || name.includes("oats") || name.includes("barley") || name.includes("porridge")) return "grain";
  if (name.includes("stew") || name.includes("meat") || name.includes("egg") || name.includes("cheese") || name.includes("fish") || name.includes("ham") || name.includes("sausage")) return "meat";
  if (name.includes("wool") || name.includes("fleece")) return "wool";
  if (name.includes("cloth") || name.includes("cloak") || name.includes("tunic") || name.includes("linen")) return "cloth";
  if (name.includes("ore") || name.includes("iron") || name.includes("ingot")) return "iron";
  if (name.includes("horseshoe") || name.includes("nail") || name.includes("tool") || name.includes("hammer") || name.includes("pick") || name.includes("sickle") || name.includes("shovel")) return "tools";
  if (name.includes("salt")) return "salt";
  if (name.includes("soap") || name.includes("lye")) return "soap";
  if (name.includes("rawhide") || name.includes("pelt") || name === "hide" || name.endsWith(" hide")) return "hides";
  if (name.includes("leather") || name.includes("boot") || name.includes("shoe") || name.includes("harness") || name.includes("saddle")) return "leather";
  if (name.includes("herb") || name.includes("salve") || name.includes("potion") || name.includes("poultice") || name.includes("remedy")) return "herbs";
  if (name.includes("firewood") || name.includes("kindling")) return "firewood";
  if (name.includes("charcoal")) return "charcoal";
  if (name.includes("tallow") || name.includes("candle")) return "tallow";
  if (name.includes("lamp oil") || name === "oil") return "oil";
  if (name.includes("hay") || name.includes("fodder")) return "hay";
  if (name.includes("timber") || name.includes("plank") || name.includes("log")) return "timber";
  if (name.includes("stone") || name.includes("brick")) return "stone";
  if (name.includes("horse") || name.includes("pony")) return "horses";
  if (name.includes("silk") || name.includes("spice") || name.includes("jewel") || name.includes("ring") || name.includes("gem") || name.includes("perfume")) return "luxuries";
  return null;
}
