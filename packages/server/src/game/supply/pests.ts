import { landOfKind } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { animalsAt } from "../husbandry/animals.js";
import { stockOf, takeStock, tradeOn } from "../trade/model.js";
import { seasonOf } from "../weather.js";
import { kitOf } from "./kit.js";
import { clamp, count, NE, neUnit, PARTS, r1, r2 } from "./state.js";
import { craftHousehold, evt, homeFor, pay, wetDays, type NeedsCtx } from "./week.js";

/**
 * N105 fourth cut: pests and decay, and what fights them.
 *
 * - **Woodworm** gets into a home's timber, wattle or shingles, more in damp country and the warm months. A wormy part wears faster until
 *   it is tarred. Pine tar is the charcoal burner's by-product (`tarPer` a sack burned). A household that can pay has its timber tarred,
 *   and a tarred home is safe from worm for a year.
 * - **Moth** eats clothes in the warm months, unless the household keeps herbs in the chest (N94 herbs, a little a week).
 * - **Rust** eats tools in wet weeks, unless they are oiled from the place's oil (N105 light).
 * - **Mice** breed in a place's stores when there is food and no cats (N102 cats). At full infestation they eat `miceFood` stores a week.
 *   Cats bring them down. (N102 X1's rats in a full granary are an outbreak; mice are the everyday loss.)
 *
 * Shown: tarred homes have dark, tarred timbers at the foot of the walls; a wormy home has pale sawdust at its foot; mice by the stores.
 */

const WOODY = new Set(["timber", "wattle", "shingle"]);

export function pestsWeek(c: NeedsCtx): void {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  const warm = season === "summer" ? 1.5 : season === "spring" || season === "autumn" ? 1 : 0.3;
  const damp = landOfKind(s.terrain).damp ? 1.4 : landOfKind(s.terrain).dry ? 0.7 : 1;
  pl.tar = r1(Math.min(30, (pl.tar ?? 0) + (pl.coaled ?? 0) * NE.tarPer()));
  const wet = wetDays(realm, s, day);
  // Herbs for the chests and oil for the tools: what the place can find this week.
  const herbsEach = 0.05;
  let herbs = tradeOn() ? Math.min(stockOf(realm, s.id, "herbs"), c.households.length * herbsEach) : c.households.length * herbsEach;
  if (tradeOn() && herbs > 0) takeStock(realm, s.id, "herbs", herbs);
  const oilEach = 0.02;
  let worms = 0;
  for (const h of c.households) {
    const home = homeFor(c, h);
    // Woodworm.
    const woody = PARTS.map((_, k) => k).filter((k) => WOODY.has(home.mat[k]!) && !(home.fell !== undefined && home.fellPart === k));
    const safe = home.tarred !== undefined && day - home.tarred < 364;
    if (!home.worm && !safe && woody.length && neUnit(realm, "worm", s.id, h.lot, day) < NE.worm() * warm * damp) {
      home.worm = true;
      count(realm, "woodworm");
      evt(c, "woodworm", h.head.id, `worm:${s.id}:${h.lot}:${day}`, `Woodworm got into the timbers of ${h.head.name}'s home`, 1);
    }
    if (home.worm) {
      for (const k of woody) home.c[k] = Math.max(0, r1(home.c[k]! - NE.wormWear()));
      worms++;
      // Tar it, if there is tar and the household can pay the carpenter.
      const purse = c.purse(h.key);
      const cost = 3;
      if (purse && purse.coin >= cost * 3 && (pl.tar ?? 0) >= 1) {
        pl.tar = r1(pl.tar! - 1);
        pay(c, purse, craftHousehold(c, "carpenter")?.hh, cost);
        delete home.worm;
        home.tarred = day;
        count(realm, "tarred");
      }
    }
    // Moth and rust on the household's kit.
    const kit = kitOf(c, h, home);
    if (warm >= 1) {
      if (herbs >= herbsEach) herbs -= herbsEach;
      else kit[1] = Math.max(0, r1(kit[1] - NE.moth() * (warm > 1 ? 1 : 0.6)));
    }
    if (wet > 0) {
      if (pl.oil >= oilEach) pl.oil = r1(pl.oil - oilEach);
      else kit[0] = Math.max(0, r1(kit[0] - NE.rust() * wet));
    }
  }
  if (worms) count(realm, "wormy-homes", worms);
  // Mice: they breed on food, cats bring them down.
  const cats = config.society.husbandry ? animalsAt(realm, s.id).filter((a) => a.kind === "cat" && a.died === undefined).length : 0;
  const homes = Math.max(1, c.households.length);
  const catCover = clamp(cats / (homes * 0.4));
  const m = pl.mice ?? 0.1;
  const breed = s.food > 10 ? NE.mice() * (1 - catCover) * (season === "winter" ? 1.3 : 1) : -0.1;
  const next = clamp(m + breed * (1 - m) * Math.max(0.1, m * 4) - catCover * 0.15);
  pl.mice = r2(next);
  if (pl.mice > 0.05) {
    const ate = NE.miceFood() * pl.mice;
    s.food = Math.max(0, Math.round((s.food - ate) * 10) / 10);
    if (pl.mice > 0.6) count(realm, "mice-weeks");
  }
}
