import { config } from "../../config.js";
import { fastOn } from "../devotion/state.js";
import { faithOfPlace } from "../faith/model.js";
import { priceFactorAt } from "../trade/model.js";
import { seasonOf } from "../weather.js";
import { byIdOrder, POOR, RICH, type CoCtx } from "./ctx.js";
import { clamp, COM, coUnit, count, note, r2 } from "./state.js";

const POOR_FARE: Record<string, string> = { winter: "pease pottage and black bread", spring: "pottage with eggs and greens", summer: "pottage, curds and greens", autumn: "bread, cheese and windfall apples" };
const RICH_FARE: Record<string, string> = { winter: "salt pork and spiced wine", spring: "spring lamb and white bread", summer: "capon, cherries and white bread", autumn: "roast venison and a pear tart" };

/**
 * M4 food and diet (N104), a place's week. What is on the table follows class, season, faith and prices: the poor eat pottage and bread
 * (thin pottage and nettles when the stores are low or grain is dear), the rich eat meat (fowl when meat is dear; fish on a fast day, H7);
 * the coast eats herring. The share of households on a lean diet (poor households with almost nothing in their purse, or every poor
 * household in a hungry place) makes the place's people weak at work (a little prosperity lost a week) and sicker (M3: more children down
 * with fever). Shown: what is on the table in the homes and the tavern.
 */
export function dietWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const season = seasonOf(day);
  const fast = fastOn(realm, faithOfPlace(realm, s.id), day);
  const trade = config.society.trade;
  const grainDear = trade ? priceFactorAt(realm, s.id, "grain") > 1.6 : false;
  const meatDear = trade ? priceFactorAt(realm, s.id, "meat") > 1.8 : false;
  const hungry = s.food < 25 || grainDear;
  const coast = s.terrain === "coast";
  const poor = hungry ? "thin pottage and nettles" : fast ? "pottage without a scrap of meat" : `${POOR_FARE[season] ?? "pottage and bread"}${coast ? ", and salt herring" : ""}`;
  const rich = fast ? "fish in almond milk" : meatDear ? "boiled fowl and white bread" : `${RICH_FARE[season] ?? "roast meat"}${coast ? ", and oysters" : ""}`;
  const tavern = hungry ? "watered ale and a heel of bread" : s.kind === "hamlet" || s.kind === "village" ? "small ale and a bowl of pottage" : fast ? "ale and a fish pie" : "ale, a meat pie and a hunk of cheese";
  const poorHouses = c.households.filter((h) => h.rows.every((r) => POOR.has(r.cls) || !RICH.has(r.cls)));
  const lean = poorHouses.filter((h) => hungry || (c.purseOf(h.key)?.coin ?? 10) < 3).length / Math.max(1, c.households.length);
  pl.diet = { poor, rich, lean: r2(lean), fast, tavern };
  if (lean >= 0.3) {
    s.prosperity = clamp(s.prosperity - COM.lean() * lean, 0, 100);
    count(realm, "lean-weeks");
    if (coUnit(realm, "lean-told", s.id, day) < 0.1) {
      const h = poorHouses.slice().sort((a, b) => coUnit(realm, "lean-who", a.key, day) - coUnit(realm, "lean-who", b.key, day) || byIdOrder(a.head, b.head))[0];
      if (h) {
        c.evt("lean-diet", h.head.id, `lean:${s.id}:${day}`, `${h.head.name}'s household has lived on ${poor} for weeks; the children are thin and the work goes slow`, 1);
        note(realm, day, s.id, `the poor are living on ${poor}`);
      }
    }
  }
}
