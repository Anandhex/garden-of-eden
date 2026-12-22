import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { goodOfItem } from "../trade/goods.js";
import { addStock, peekTrade, stockOf, takeStock, targetOf, tradeOn } from "../trade/model.js";

/**
 * The player's own trade moves the market (N113): a thing sold to a townsperson is one more of its good in the place's market, a thing
 * bought is one less, so a pack of pelts sold in a hamlet brings the price down there and the last loaf bought in a hungry one puts it up.
 * One item is one unit, but never more than a seventh of what the place keeps, so one sword doesn't empty a village's market of blades.
 */
export function tradeMoves(world: object, item: string, n: number): void {
  const w = world as { realm?: Realm | null; player?: { site?: string; road?: unknown } };
  const site = w.player?.site;
  const s = site ? w.realm?.settlements[site] : undefined;
  if (!config.society.body || !tradeOn() || !w.realm || !s || w.player?.road || !peekTrade(w.realm)?.places[s.id]) return;
  const g = goodOfItem(item);
  if (!g) return;
  const units = Math.min(1, targetOf(s, g) / 7) * Math.abs(n);
  if (n > 0) addStock(w.realm, s.id, g, units);
  else takeStock(w.realm, s.id, g, Math.min(units, stockOf(w.realm, s.id, g)));
}
