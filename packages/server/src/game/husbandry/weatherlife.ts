import { characterAt } from "../seasons/day.js";
import type { Realm } from "../realm/types.js";
import { seasonOf, weatherAtSite, yearNo } from "../weather.js";
import { ageOf } from "../liveness/common.js";
import { snowLies } from "./climate.js";
import { byIdOrder, type HuCtx } from "./ctx.js";
import { count, HU, huUnit } from "./state.js";

/** Is a day hot at a place (a clear summer day in a hard or dry summer, N86)? */
const hotDay = (realm: Realm, site: string, d: number): boolean => {
  const s = realm.settlements[site];
  if (!s || seasonOf(d) !== "summer" || weatherAtSite(realm, site, d) !== "clear") return false;
  const ch = characterAt(realm, s, d);
  return ch === "hard" || ch === "dry";
};

/**
 * X10 weather in daily life (N102). The week's weather as it was lived: rainy days fill the tavern (households spend a copper or so there,
 * purse to the innkeeper's purse: no coin made); snow stops the work outside and brings out the children with sleds (a memory, once a
 * winter); a hot spell takes people to the river. Shown (from today's weather, `crowdsOf`): crowds at the tavern door in the rain, at the
 * water in the heat, children sledding in the snow.
 */
export function weatherLifeWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  const days = [1, 2, 3, 4, 5, 6, 7].map((k) => day - k);
  const rain = days.filter((d) => ["rain", "storm"].includes(weatherAtSite(realm, s.id, d))).length;
  const snow = days.filter((d) => weatherAtSite(realm, s.id, d) === "snow").length;
  const hot = days.filter((d) => hotDay(realm, s.id, d)).length;
  pl.weather = { rain, snow, hot };
  // The tavern full in a wet week.
  const keeper = c.adults.filter((r) => r.job === "innkeeper").sort(byIdOrder)[0];
  if (rain >= 3 && keeper && keeper.home !== null && HU.ale() > 0) {
    const kp = c.purseOf(`hh:${s.id}:${keeper.home}`);
    let n = 0;
    // No purse kept for the innkeeper's household: nothing to move the coin to, so nobody spends it.
    if (!kp) return void sled(c);
    for (const h of c.households) {
      if (n >= 6 || h.lot === keeper.home) continue;
      const p = c.purseOf(h.key);
      if (!p || p.coin < HU.ale() * 5) continue;
      p.coin -= HU.ale();
      kp.coin += HU.ale();
      n++;
    }
    if (n > 0) {
      c.evt("tavern-rain", keeper.id, `tavern:${s.id}:${day}`, `A wet week at ${s.name}: the tavern was full every night and ${keeper.name} could hardly pour fast enough`, 1);
      count(realm, "wet-weeks");
    }
  }
  sled(c);
}

/** Sledding once a winter, when snow lies. */
function sled(c: HuCtx): void {
  const { realm, s, day } = c;
  const snow = c.pl.weather?.snow ?? 0;
  if (c.pl.sled === yearNo(day)) return;
  if (snow >= 3 || (snowLies(realm, day) && snow >= 1)) {
    c.pl.sled = yearNo(day);
    const kids = c.rows.filter((r) => ageOf(r, day) >= 5 && ageOf(r, day) < 14).sort(byIdOrder);
    const kid = kids[Math.floor(huUnit(realm, "sled", s.id, yearNo(day)) * kids.length)];
    if (kid) c.evt("sledding", kid.id, `sled:${s.id}:${yearNo(day)}`, `${kid.name} went sledding down the hill at ${s.name} with the other children when the snow came`, 1);
  }
}

/** Where the crowds are today at a place, by the day's weather (for the view): the tavern, the river, the sledding hill. */
export function crowdsOf(realm: Realm, site: string, day: number): { tavern: number; river: number; sled: number; indoors: boolean } | null {
  const w = weatherAtSite(realm, site, day);
  if (w === "rain" || w === "storm") return { tavern: w === "storm" ? 8 : 6, river: 0, sled: 0, indoors: true };
  if (w === "snow" || (snowLies(realm, day) && seasonOf(day) === "winter")) return { tavern: 3, river: 0, sled: 5, indoors: false };
  if (hotDay(realm, site, day) || (seasonOf(day) === "summer" && w === "clear")) return { tavern: 0, river: hotDay(realm, site, day) ? 7 : 3, sled: 0, indoors: false };
  return null;
}
