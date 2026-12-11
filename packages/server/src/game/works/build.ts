import { config } from "../../config.js";
import { timed } from "../../metrics/timing.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";
import type { Realm } from "../realm/types.js";
import { dueToday } from "../liveness/common.js";
import { buildOf, peekBuild, type Site } from "./built.js";
import { finishOwn, holdProject, placeWorks, wellWeek } from "./builders.js";
import { beaconsDay, charterWeek, councilSites, councilWeek, drillWeek, fairsToday, finishCivic } from "./civic.js";
import { finishHouse, housesWeek } from "./houses.js";
import { finishRoad, innWeek, roadsDay } from "./roads.js";
import { siteWeek, type SiteOpts } from "./sites.js";

/**
 * Everything is built by someone (N95): the day, run from the works' day (N91, works/day.ts) after the economy. Each open site works its
 * week on its place's weekday; each place, on its weekday, weighs the works it lacks, its houses, its charter, its council's vote, its
 * drill and its inn; each road on its own weekday; beacons and fairs every day. A seventh of the realm a day, so the day stays quick.
 */
// The chronicle's heartbeats (N92): sites finished, roads mended, improved or grown over.
registerHeartbeat({ key: "sites", label: "Building sites finished", phase: "N95", stats: ["sites_done"], perYear: [0.5, 3000], quietDays: 96, on: () => config.society.projects });
registerHeartbeat({ key: "roads", label: "Roads mended, improved or grown over", phase: "N95", stats: ["roads_mended", "roads_improved", "roads_decayed", "bridges_built", "bridges_lost"], perYear: [0.2, 3000], quietDays: 192, on: () => config.society.roadWear });

export function buildDay(realm: Realm, day: number, opts: SiteOpts): void {
  const on = config.society.projects;
  if (!on && !config.society.roadWear) return;
  timed("works.sites", () => sitesDay(realm, day, opts));
  if (on) {
    timed("works.places", () => {
      let councils: Set<string> | undefined;
      for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
        if (s.abandoned || s.fallen || !dueToday(s.id, day)) continue;
        wellWeek(realm, s, day);
        housesWeek(realm, s, day, opts);
        placeWorks(realm, s, day, opts);
        charterWeek(realm, s, day, opts.store);
        councilWeek(realm, s, day, (councils ??= councilSites(realm)), opts);
        drillWeek(realm, s, day);
        innWeek(realm, s, day);
      }
    });
    beaconsDay(realm, day);
    fairsToday(realm, day);
  } else for (const s of Object.values(realm.settlements)) if (!s.abandoned && dueToday(s.id, day)) innWeek(realm, s, day);
  timed("works.roads", () => roadsDay(realm, day, opts));
}

/** Every open site on its place's weekday; the economy's buildings held open meanwhile. */
function sitesDay(realm: Realm, day: number, opts: SiteOpts): void {
  const st = peekBuild(realm);
  if (!st || st.sites.length === 0) return;
  const keep: Site[] = [];
  for (const x of [...st.sites]) {
    if (!dueToday(x.site, day)) {
      keep.push(x);
      continue;
    }
    let finished = false;
    const over = siteWeek(realm, x, day, opts, () => {
      finished = true;
      finish(realm, x, day);
    });
    if (x.kind === "building") holdProject(realm, x, day, finished);
    if (!over) keep.push(x);
  }
  buildOf(realm).sites = keep;
}

function finish(realm: Realm, x: Site, day: number): void {
  const s = realm.settlements[x.site];
  if (!s) return;
  switch (x.kind) {
    case "building":
      // The economy raises its level tomorrow (holdProject), with its own news.
      return;
    case "house":
    case "rebuild":
      return finishHouse(realm, s, x, day);
    case "hall":
    case "bell":
      return finishCivic(realm, s, x, day);
    case "road":
    case "mend_road":
    case "bridge":
      return finishRoad(realm, x, day);
    default:
      return finishOwn(realm, s, x, day);
  }
}
