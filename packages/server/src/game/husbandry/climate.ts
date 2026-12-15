import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { dayOfYear, seasonDays, seasonOf, yearNo } from "../weather.js";
import { gridSize, cellKey } from "../wild/cells.js";
import { canLive } from "../wild/fit.js";
import { kindOf } from "../wild/roster.js";
import { bandsList } from "../wild/bands.js";
import { peekWild } from "../wild/state.js";
import type { HuCtx } from "./ctx.js";
import { clamp, count, HU, husbandryPart, note, peekHusbandry, r2 } from "./state.js";

/** The decade a day falls in (years 1–10 are the first). */
export const decadeOf = (day: number): number => Math.floor((yearNo(day) - 1) / 10);

/** The decade's lean, -1 (cold) .. 1 (warm): rolled from the seed and the decade, so it needs nothing kept to be the same. */
export const leanOf = (realm: Pick<Realm, "seed">, decade: number): number => r2((unitFor(realm.seed, "husbandry102-climate", decade) * 2 - 1) * HU.swing());

export const coldDecade = (lean: number): boolean => lean <= -0.35;
export const warmDecade = (lean: number): boolean => lean >= 0.35;

/** Is it the short end of the growing season (the first third of spring, the last third of autumn)? */
function shoulder(day: number): boolean {
  const sd = seasonDays();
  const into = dayOfYear(day) % sd;
  const season = seasonOf(day);
  return (season === "spring" && into < sd / 3) || (season === "autumn" && into >= (sd * 2) / 3);
}

/** Does snow lie at a place today (winter, and in a cold decade the short ends of spring and autumn too)? For the view. */
export function snowLies(realm: Realm, day: number): boolean {
  if (seasonOf(day) === "winter") return true;
  const lean = peekHusbandry(realm)?.climate.lean ?? 0;
  return config.society.husbandry && coldDecade(lean) && shoulder(day);
}

/**
 * X6 long climate swings, the realm's week (N102). Decades lean warm or cold over each year's own character (N86): a new decade's lean is
 * told in the news when it is marked. In the first week of each year of a cold decade, the warbands of the north (peoples' bands, not the
 * wild's own wolf and bear ranges) are pushed a cell south, where they can live there (at most three a year).
 */
export function climateRealmWeek(realm: Realm, day: number): void {
  const st = husbandryPart(realm);
  const decade = decadeOf(day);
  if (st.climate.decade !== decade) {
    const was = st.climate.decade;
    st.climate = { decade, lean: leanOf(realm, decade) };
    if (was >= 0 && (coldDecade(st.climate.lean) || warmDecade(st.climate.lean))) {
      realmNews(realm, day, null, "climate", coldDecade(st.climate.lean) ? "The old folk say the winters are coming harder and longer these years; the snow lies late into spring." : "A run of mild years: the springs come early and the autumns linger.", 3);
      count(realm, coldDecade(st.climate.lean) ? "cold-decades" : "warm-decades");
    }
  }
  if (!coldDecade(st.climate.lean) || dayOfYear(day) >= 7) return;
  const wild = peekWild(realm);
  if (!wild) return;
  const { rows } = gridSize();
  let moved = 0;
  for (const p of bandsList(realm).filter((x) => !x.range && x.cell && x.count > 0).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (moved >= 3) break;
    const here = wild.cells[p.cell!];
    const k = kindOf(p.kind ?? p.species);
    if (!here || !k || here.cy > rows / 3) continue;
    const south = wild.cells[cellKey(here.cx, here.cy + 1)];
    if (!south || !canLive(k, south)) continue;
    p.cell = south.id;
    moved++;
    note(realm, day, south.owner ?? "wild", `a band of ${k.plural} pushed south by the cold`);
  }
  if (moved > 0) count(realm, "bands-south", moved);
}

/**
 * X6, a place's week: in a cold decade the short ends of the growing season are lost (a little of the stores a week then); in a warm one
 * they give a little more. Shown: snow lying longer on the map in a cold decade.
 */
export function climateWeek(c: HuCtx): void {
  const lean = husbandryPart(c.realm).climate.lean;
  if (!shoulder(c.day)) return;
  if (coldDecade(lean)) c.s.food = clamp(c.s.food - HU.coldFood(), 0, 100);
  else if (warmDecade(lean)) c.s.food = clamp(c.s.food + HU.coldFood() * 0.5, 0, 100);
}
