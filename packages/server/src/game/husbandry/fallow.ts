import { config } from "../../config.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { plotsOf } from "../farm/fields.js";
import { landStateOf } from "../wild/deposits.js";
import { peekWild } from "../wild/state.js";
import { seedOf, yearOf } from "@garden-of-eden/shared";
import { someone, type HuCtx } from "./ctx.js";
import { clamp, count, HU, note, peekHusbandry, r2 } from "./state.js";

/** The fields that lie fallow this year under the three-field course (N26G's `cropFor`: course 2 of the plot's field). */
const fallowCourse = (field: number, year: number): boolean => (field + year) % 3 === 2;

/**
 * Is this plot, fallow by the course this year, sown anyway because the lord forces the land (X4)? Read by the fields (farm/day.ts) when
 * the course leaves a strip fallow. The course is the one the place's week chose for this year (none yet: kept).
 */
export function forcedPlot(realm: Realm, site: string, year: number, plot: { id: string; kind: string }): boolean {
  if (!config.society.husbandry || plot.kind === "meadow" || plot.kind === "orchard" || plot.kind === "paddock") return false;
  const c = peekHusbandry(realm)?.places[site]?.course;
  if (!c || c.year !== year || !c.forced) return false;
  // A forced course still rests a few strips (the forced share).
  return (seedOf(plot.id) >>> 0) % 100 >= HU.forced() * 300;
}

/**
 * X4 tired soil and fallow (N102). Each year a place's land is kept in the old three-field course, a third lying fallow with sheep on it
 * (its soil comes back week by week), or a greedy lord, or a hungry place, forces it: the fallow field is sown too (the fields read
 * `forcedPlot`), so the harvest is bigger this year and the soil (N79) is drawn down every year. Years of forcing running give a poor decade
 * (the land is worn out: news, and the soil tells in every harvest). Shown: fallow strips with grazing sheep in the field pattern, or none.
 */
export function fallowWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  const year = yearOf(day, config.daysPerYear);
  if (!pl.course || pl.course.year !== year) {
    const lord = s.leader ? realm.figures[s.leader] : undefined;
    const greedy = !!lord?.alive && lord.greed >= 0.75;
    const forced = greedy || s.food < 20;
    if (pl.course) pl.forcedYears = pl.course.forced ? pl.forcedYears + 1 : Math.max(0, pl.forcedYears - 1);
    pl.course = { year, rest: forced ? HU.forced() : HU.fallow(), forced, plots: [] };
    if (forced) {
      const who = lord?.alive ? lord.person ?? lord.id : someone(c, ["farmer"], "forced")?.id;
      if (who) c.evt("land-forced", who, `forced:${s.id}:${year}`, greedy ? `${lord!.name} will have every field of ${s.name} sown this year, the fallow too` : `${s.name} is so short of bread that the fallow field is sown this year`, 2, { why: greedy ? "greed" : "hunger" });
      count(realm, "forced-years");
    } else count(realm, "fallow-years");
    if (pl.forcedYears >= HU.poorYears() && (pl.poorUntil ?? 0) <= day) {
      pl.poorUntil = day + 10 * config.daysPerYear;
      pl.forcedYears = 0;
      const who = someone(c, ["farmer", "herder"], "poor");
      if (who) c.evt("land-forced", who.id, `worn:${s.id}:${year}`, `The land about ${s.name} is worn out from being sown every year; the old folk say it will take ten years to come back`, 3, { why: "the land forced" });
      realmNews(realm, day, s.id, "land", `The fields of ${s.name} are worn out, forced too hard for too long; a poor decade is feared.`, 3, [s.name]);
      count(realm, "poor-decades");
      note(realm, day, s.id, "the land is worn out: a poor decade");
    }
  }
  const course = pl.course;
  if (!s.fields?.kept) return;
  const wild = peekWild(realm);
  if (!wild) return;
  const soil = landStateOf(wild).soil;
  const fallow: number[] = [];
  plotsOf(realm, s, day).forEach((p, i) => {
    if (p.kind === "meadow" || p.kind === "orchard" || p.kind === "paddock") return;
    const v = soil[p.id];
    const resting = fallowCourse(p.field, year) && !(course.forced && forcedPlot(realm, s.id, year, p));
    if (resting) {
      if (fallow.length < 12) fallow.push(i);
      if (v !== undefined) soil[p.id] = r2(clamp(v + HU.restWeek(), 0, 0.95));
    } else if (course.forced && v !== undefined) soil[p.id] = r2(clamp(v - HU.drainWeek()));
  });
  course.plots = fallow;
  // A worn-out decade: the harvest's weeks come in thin besides what the soil does.
  if (pl.poorUntil !== undefined && pl.poorUntil > day) s.food = clamp(s.food - 0.1, 0, 100);
}
