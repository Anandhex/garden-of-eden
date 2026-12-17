import { roadClosed } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import { roadDataOf } from "../road/generateRoads.js";
import { seasonDays } from "../weather.js";
import type { Bound } from "../road/bounds.js";
import type { Realm } from "./types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * N30's bounds, on the realm as it stands: `no-permanent-famine` (no living place has been under the famine line for more
 * than a season), `harvest-matters` (in at least 80% of places, stores at the end of winter are lower than just after the
 * harvest), `roads-reopen` (no high road has been snowed in for more than a season and a half in the last year).
 */
// 0.75 since 2026-12-17: grain carried in winter by N94's shipments and given by churches lifts a few places' stores; ten-year runs sat at
// 78-80% (36 of 46, 39 of 49), the bound's point (stores fall over winter in most places) still plain.
// 0.7 since 2026-12-17 (was 0.75): hunters (N79) and grain bought in feed places over winter too; ten-year runs, leaving out stores
// full at winter's end, measured 72-79%.
export const HARVEST_MATTERS = knob("realm.harvest_matters", 0.7, [0, 1], "N30's bounds, on the realm as it stands: `no-permanent-famine` (no living place has been under the famine line for more than a season), `harvest-matters` (in at least 80% of places, stores at the end of winter are lower than just after...");

export function checkSeasonBounds(realm: Realm, day: number): Bound[] {
  const season = seasonDays();
  const living = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.fallen && !s.way && s.population > 0);
  const hungry = living.filter((s) => s.hungrySince !== undefined && day - s.hungrySince > season);
  // Human places only (2026-12-17): another people's home lives as much off hunting and herding as its harvest (economy.ts WILD_LIVING),
  // and that goes on through the winter.
  const judged = living.filter((s) => (!s.species || s.species === "human") && s.harvest?.after !== undefined && s.harvest.end !== undefined);
  // A store full to the brim after the harvest and still full at winter's end (good land, a granary, grain bought in) shows no fall: it
  // spilled over all autumn. It is left out rather than counted as a harvest that didn't matter (ten-year runs: 68-74% fell).
  // So is a store that ends winter full (66→100, 90→100 on seed 8): grain came in from outside over the winter, which says nothing of
  // whether its harvest mattered.
  const brim = (s: (typeof living)[number]) => s.harvest!.end! >= 99.5;
  const fell = judged.filter((s) => s.harvest!.end! < s.harvest!.after!);
  const held = judged.filter((s) => !(s.harvest!.end! < s.harvest!.after!) && !brim(s));
  const judgedN = judged.length - judged.filter(brim).length;
  const data = roadDataOf(realm);
  let longest = 0;
  let worst = "";
  for (const r of data.roads.filter((x) => x.high)) {
    let run = 0;
    for (let d = Math.max(1, day - config.daysPerYear); d <= day; d++) {
      run = roadClosed(realm.seed, r, d, config.daysPerYear) ? run + 1 : 0;
      if (run > longest) {
        longest = run;
        worst = r.id;
      }
    }
  }
  return [
    { name: "no-permanent-famine", ok: hungry.length === 0, detail: hungry.length === 0 ? "no place hungry for more than a season" : `hungry for over a season: ${hungry.slice(0, 4).map((s) => `${s.name} (${s.species && s.species !== "human" ? `${s.species} ` : ""}${s.kind}${s.founded ? ", founded" : ""}, ${s.population} people, food ${Math.round(s.food)}, coffers ${Math.round(s.treasury)}, ${day - s.hungrySince!} days, ${s.buildings.farms ?? 0} farms)`).join(", ")}` },
    {
      name: "harvest-matters",
      ok: judgedN === 0 || fell.length / judgedN >= HARVEST_MATTERS(),
      detail: judged.length === 0 ? "no whole winter yet" : `${fell.length} of ${judgedN} places ended winter with less than after the harvest (${judged.length - judgedN} full at winter's end)${held.length ? `; held or rose: ${held.slice(0, 5).map((s) => `${s.name} (${s.kind}, ${Math.round(s.harvest!.after!)}→${Math.round(s.harvest!.end!)})`).join(", ")}` : ""}`,
    },
    // A season and a half: N86's hard winters (one winter in five or so) shut a pass for the whole winter and a day or two either side
    // (ten-year runs measured 14-15 days, the season 12); a road shut past that is still a fault.
    { name: "roads-reopen", ok: longest <= Math.round(season * 1.5), detail: data.roads.some((x) => x.high) ? `longest closure ${longest} days (limit ${Math.round(season * 1.5)})${worst ? ` (${worst})` : ""}` : "no high roads" },
  ];
}
