import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { estatesPart } from "../estates/state.js";
import type { Realm } from "../realm/types.js";
import { priceOf, stockOf, takeStock, tradeOn } from "../trade/model.js";
import { seasonOf } from "../weather.js";
import { band, buildHome, homeWords, MEND_GOOD, missing, WEARS } from "./model.js";
import { NE, neUnit, PARTS, peekNeeds, placeNeeds, r1 } from "./state.js";

/**
 * N105 third cut: the player's own house (N66) needs what everyone's does. Once a week (in the realm's day, the player being outside the
 * places' own weeks):
 * - Its hearth burns firewood. The house's firewood is bought from the place's market out of the player's purse, and in a cold week
 *   with no coin for it the house stands cold.
 * - Its frame, walls and roof wear. A carpenter mends the worst part when the player can pay (the coin goes to their household), and a
 *   part worn through falls in.
 * The house is one of the place's homes, so it is drawn (woodpile, patched roof, ladder) and its hover tip reads the same as any other.
 * Returns the lines the player hears.
 */
export function supplyPlayerDay(realm: Realm, p: PlayerState, day: number): string[] {
  if (!config.society.supply || !p.home || day % 7 !== 0) return [];
  const s = realm.settlements[p.home.site];
  if (!s) return [];
  const pl = placeNeeds(realm, s.id);
  pl.player = p.home.building;
  const key = String(p.home.building);
  const rich = Math.max(0, Math.min(1, p.money / 1500));
  const home = (pl.homes[key] ??= buildHome(realm, s, rich, neUnit(realm, "player-home", s.id, key)));
  const out: string[] = [];
  const season = seasonOf(day);
  // ---- the hearth ----
  const cold = season === "winter" ? 1 : season === "autumn" || season === "spring" ? 0.4 : 0.2;
  const loads = NE.hearth() * cold;
  if (tradeOn() && loads > 0) {
    const price = priceOf(realm, s.id, "firewood");
    const have = Math.min(loads, stockOf(realm, s.id, "firewood"));
    const cost = Math.ceil(have * price);
    if (have >= loads * 0.6 && p.money >= cost) {
      takeStock(realm, s.id, "firewood", have);
      p.money -= cost;
    } else if (season === "winter") out.push(`Your house in ${s.name} stands cold: ${have < loads * 0.6 ? "there is no firewood to be had" : "you couldn't pay for firewood"}.`);
  }
  // ---- wear, mend, fall ----
  PARTS.forEach((_, k) => {
    if (home.fell !== undefined && home.fellPart === k) return;
    home.c[k] = Math.max(0, r1(home.c[k]! - NE.wear() * WEARS[home.mat[k]!] * (season === "winter" ? 0.9 : 0.7)));
  });
  if (home.fell === undefined) {
    const worst = [0, 1, 2].filter((k) => home.c[k]! < NE.mendBelow()).sort((a, b) => home.c[a]! - home.c[b]!)[0];
    if (worst !== undefined) {
      const pieces = missing(home, worst);
      const g = MEND_GOOD[home.mat[worst]!];
      const stuff = g.good ? pieces * g.per : 0;
      const stuffCost = g.good ? Math.ceil(stuff * priceOf(realm, s.id, g.good)) : 0;
      const cost = Math.round(NE.mendCost() * (1 + pieces / 20)) + stuffCost;
      if (p.money >= cost && (!g.good || !tradeOn() || stockOf(realm, s.id, g.good) >= stuff)) {
        if (g.good && tradeOn()) takeStock(realm, s.id, g.good, stuff);
        p.money -= cost;
        payCarpenter(realm, s.id, cost - stuffCost);
        home.c[worst] = Math.min(95, home.c[worst]! + 45);
        home.mended = { day, part: worst };
        out.push(`A carpenter mended the ${PARTS[worst]} of your house in ${s.name}, for ${cost} copper.`);
      }
    }
    const gone = [0, 1, 2].find((k) => band(home.c[k]!) === 3);
    if (gone !== undefined) {
      home.fell = day;
      home.fellPart = gone;
      out.push(`The ${PARTS[gone]} of your house in ${s.name} has fallen in. It needs ${NE.rebuild() + NE.mendCost()} copper and the stuff to put back.`);
    }
  } else {
    const k = home.fellPart ?? 2;
    const cost = NE.rebuild() + NE.mendCost();
    if (p.money >= cost * 2) {
      p.money -= cost;
      payCarpenter(realm, s.id, cost);
      home.c[k] = 80;
      delete home.fell;
      delete home.fellPart;
      home.mended = { day, part: k };
      out.push(`Your house in ${s.name} has its ${PARTS[k]} back, for ${cost} copper.`);
    }
  }
  return out;
}

/** What the player pays a craftsman goes to a household of the place that does that work (the first purse of the place, by key). */
function payCarpenter(realm: Realm, site: string, coin: number): void {
  if (coin <= 0) return;
  const purses = estatesPart(realm).purses;
  const key = Object.keys(purses)
    .filter((k) => k.startsWith(`hh:${site}:`))
    .sort()[0];
  if (!key) return;
  purses[key]!.coin += coin;
  purses[key]!.inc += coin;
}

/** The player's house in words, for their own look at it, or null where they have none here. */
export function playerHomeWords(realm: Realm, p: PlayerState): string | null {
  if (!p.home) return null;
  const h = peekNeeds(realm)?.places[p.home.site]?.homes[String(p.home.building)];
  return h ? (homeWords(h) ?? "sound") : null;
}

