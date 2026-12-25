import { gameShare, oreYield } from "../ecology/model.js";
import { mineShut } from "../disaster/model.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { GOOD_DEFS, GOODS, SUPPLY_GOODS, type Good } from "./goods.js";
import { grainFactor, marketOf, stockFactor, targetOf, tradeOf, type PlaceMarket } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Each place's market a day (N94 E1, E17), with arithmetic only: what it makes of each good (by its land, buildings and size), what its
 * people use, the chains (grain is milled to flour and baked to bread; wool woven to cloth; iron worked into tools and blades), and the price
 * that the stock makes against the place's need, moved a third of the way there each day.
 */
const lvl = (s: Settlement, b: keyof Settlement["buildings"]): number => s.buildings[b] ?? 0;
/** The share of the gap between a good's stock and the place's need closed a day by pedlars and the countryside's small trade. */
export const PEDLARS = knob("trade.pedlars", 0.05, [0, 1], "The share of the gap between a good's stock and the place's need closed a day by pedlars and the countryside's small trade.");
const SMALL: ReadonlySet<string> = new Set(["hamlet", "village"]);

/** What a place makes of a good a day, as a share of its own need (1: just enough). Chained goods are made in `chains`. */
export function makes(realm: Realm, s: Settlement, g: Good, day: number): number {
  const t = s.terrain;
  const small = SMALL.has(s.kind);
  switch (g) {
    case "meat": return (({ plains: 1.2, hills: 1.1, forest: 1.2, valley: 1, coast: 1, marsh: 0.8, steppe: 1.5, snow: 1.3, mountain: 1.1, moor: 1.1, jungle: 1, desert: 0.9, badlands: 1, lakeland: 0.9, volcanic: 1 } as Record<string, number>)[t] ?? 1) * (small ? 1.15 : 0.75) * (0.7 + 0.6 * Math.min(1, gameShare(realm, s.id)));
    case "ale": return (0.95 + 0.15 * lvl(s, "inn")) * (s.food > 20 ? 1 : 0.5);
    case "wool": return (({ hills: 2.6, plains: 2, valley: 1.5, moor: 3, steppe: 2.6, mountain: 2.2, desert: 1.4, badlands: 1.2 } as Record<string, number>)[t] ?? 0.5) * (small ? 1.4 : 0.6);
    case "timber": return (({ forest: 2.6, valley: 1.1, hills: 0.9, jungle: 3, snow: 2, lakeland: 1, mountain: 0.8, volcanic: 0.7, moor: 0.3, desert: 0.15, steppe: 0.2 } as Record<string, number>)[t] ?? 0.5) * (small ? 1.2 : 0.8);
    case "stone": return (({ hills: 2.4, mountain: 3, badlands: 2.2, volcanic: 2.4, desert: 1.4 } as Record<string, number>)[t] ?? 0.5) + 0.5 * lvl(s, "mine");
    case "iron": return 0.15 + 3 * lvl(s, "mine") * oreYield(realm, s.id) * (mineShut(realm, s.id, day) ? 0 : 1);
    case "salt": return ({ coast: 3, marsh: 2, desert: 3 } as Record<string, number>)[t] ?? 0.15;
    case "herbs": return ({ forest: 1.8, marsh: 1.8, jungle: 2.6, lakeland: 1.4, desert: 0.4 } as Record<string, number>)[t] ?? 0.6;
    case "horses": return ({ plains: 2.2, valley: 1.3, steppe: 3.2, desert: 1.4 } as Record<string, number>)[t] ?? 0.3;
    case "luxuries": return (s.calling === "craft" || s.calling === "port" ? 0.8 : s.calling === "trade" ? 0.4 : 0) + (s.kind === "capital" ? 1.6 : s.kind === "city" ? 1.1 : (({ coast: 0.8, jungle: 0.8, desert: 0.7, snow: 0.6 } as Record<string, number>)[t] ?? 0));
    default: return 0;
  }
}

/** How much of the people's need they buy today: more when afraid (E22 is the larder; this is the day's want), less of meat in a hungry winter. */
function wants(s: Settlement, g: Good, day: number): number {
  if (g === "flour") return 0;
  if (g === "meat" && seasonOf(day) === "winter") return 0.9;
  if (g === "ale" && s.food < 20) return 0.7;
  return 1;
}

/** The chains (E17): flour from grain at the mill (by hand quern where there is none), bread from flour, cloth from wool, tools and blades from iron. */
function chains(realm: Realm, s: Settlement, m: PlaceMarket): void {
  const pop = Math.max(5, s.population);
  const mill = tradeOf(realm).mills[s.id];
  const grainIn = Math.min(1, s.food / 40);
  // Milling: what the place eats of its grain goes through the mill as flour (its stores already count the eating).
  add(m, "flour", GOOD_DEFS.bread.need * pop * (mill ? 1.25 : 0.65) * grainIn);
  const baked = Math.min(m.stock.flour ?? 0, GOOD_DEFS.bread.need * pop * 1.15);
  add(m, "flour", -baked);
  add(m, "bread", baked);
  const woven = Math.min((m.stock.wool ?? 0) * 0.5, GOOD_DEFS.cloth.need * pop * (SMALL.has(s.kind) ? 0.7 : 1.6));
  add(m, "wool", -woven * 2);
  add(m, "cloth", woven);
  const smithy = lvl(s, "smithy");
  const tools = Math.min((m.stock.iron ?? 0) * 0.5, GOOD_DEFS.tools.need * pop * (0.4 + 0.9 * smithy));
  add(m, "iron", -tools);
  add(m, "tools", tools);
  const blades = Math.min((m.stock.iron ?? 0) * 0.3, GOOD_DEFS.weapons.need * pop * (0.2 + 0.8 * smithy + 0.4 * lvl(s, "barracks")));
  add(m, "iron", -blades * 2);
  add(m, "weapons", blades);
}

function add(m: PlaceMarket, g: Good, n: number): void {
  m.stock[g] = Math.max(0, (m.stock[g] ?? 0) + n);
}

/** A place's market for the day. */
export function marketDay(realm: Realm, s: Settlement, day: number, atWar: boolean): void {
  const m = marketOf(realm, s.id);
  const pop = Math.max(5, s.population);
  for (const g of GOODS) {
    if (g === "grain" || g === "flour" || g === "bread" || g === "cloth" || g === "tools" || g === "weapons" || SUPPLY_GOODS.has(g)) continue;
    add(m, g, GOOD_DEFS[g].need * pop * makes(realm, s, g, day));
  }
  chains(realm, s, m);
  for (const g of GOODS) {
    if (g === "grain" || g === "flour" || SUPPLY_GOODS.has(g)) continue;
    let use = GOOD_DEFS[g].need * pop * wants(s, g, day) * (atWar && (g === "weapons" || g === "horses" || g === "iron") ? 1.6 : 1);
    // A larder laid by is eaten first (E22).
    const l = m.larder?.[g] ?? 0;
    if (l > 0) {
      const from = Math.min(l, use);
      m.larder![g] = Math.round((l - from) * 100) / 100;
      if (m.larder![g]! <= 0.01) delete m.larder![g];
      use -= from;
    }
    add(m, g, -use);
  }
  // Prices: the stock against the need (a hoard is not in the market), a third of the way there a day; the lord's mill takes its toll.
  const mill = tradeOf(realm).mills[s.id];
  for (const g of GOODS) {
    if (g === "grain") continue;
    const target = targetOf(s, g === "flour" ? "bread" : g);
    // Pedlars and the small trade of the countryside (not drawn as loads) bring a twentieth of the gap a day, either way.
    m.stock[g] = (m.stock[g] ?? 0) + (target - (m.stock[g] ?? 0)) * PEDLARS();
    // Too much of a good is sold away or spoils.
    if ((m.stock[g] ?? 0) > target * 4) m.stock[g] = target * 4;
    m.stock[g] = Math.round((m.stock[g] ?? 0) * 100) / 100;
    let f = stockFactor(m.stock[g] ?? 0, target);
    // Bread and flour also follow the grain in the stores behind them.
    if (g === "bread" || g === "flour") f = Math.sqrt(f * grainFactor(s.food));
    if (g === "flour" && mill?.lord) f *= 1.1;
    const want = GOOD_DEFS[g].base * f;
    const was = m.price[g] ?? GOOD_DEFS[g].base;
    m.price[g] = Math.round((was + (want - was) / 3) * 100) / 100;
  }
}
