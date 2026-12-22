import { config } from "../config.js";
import { WorldStore } from "../game/db.js";
import { worldHash } from "../game/hash.js";
import { liveSites } from "../game/people/live.js";
import { advanceWorld } from "../game/people/world.js";
import { generateRealm } from "../game/realm/generate.js";
import { bookOf, totalCoin } from "../game/realm/ledger.js";
import { pickStartSite } from "../game/realm/start.js";
import type { Realm } from "../game/realm/types.js";
import { checkN26fBounds, checkRoadBounds } from "../game/road/bounds.js";
import { checkFieldBounds } from "../game/farm/bounds.js";
import { checkSeasonBounds } from "../game/realm/seasonBounds.js";
import { checkWildBounds } from "../game/road/wildPlaces.js";
import { checkNatureBounds } from "../game/nature/wild.js";
import { checkMarkBounds } from "../game/marks/rules.js";
import { checkGoodsBounds } from "../game/interior/inside.js";
import { checkMoodBounds } from "../game/mood/model.js";
import { checkLeisureBounds } from "../game/leisure/bounds.js";
import { checkMarketBounds } from "../game/market/bounds.js";
import { checkItemBounds } from "../game/items/bounds.js";
import { checkNemesisBounds } from "../game/nemesis/bounds.js";
import { checkSocietyBounds } from "../game/society/bounds.js";
import { checkLifeBounds } from "../game/people/bounds.js";
import { checkGossipBounds } from "../game/gossip/bounds.js";
import { checkDistrictBounds } from "../game/town/bounds.js";
import { captivesAccounted } from "../game/realm/fall.js";
import type { PersonRow } from "../store/peopleStore.js";
import { ensureLivePeople, materialisePeople } from "../store/materialise.js";
import { type BoundResult, checkAll } from "./bounds.js";
import { type Sample, sampleWorld } from "./sample.js";
import { livenessAverages, livenessDays } from "../game/stories/liveness.js";

/**
 * The long-run runner (N22 step 1): a fresh world from a seed, run a day at a time through the same entry point the
 * game and the sims use (`advanceWorld`: the realm's day, then everyone's), sampled every day, with no model
 * (director and planning off). `sim:years` prints what it returns; tests/n22.test.ts runs a short one.
 */
export interface RunOptions {
  seed: number;
  years: number;
  /** Where people live as rows: "slice" (the start town and its neighbour; fast), "all", or a list (config.peopleLive's forms). */
  live?: string;
  /** Called after each day (for progress). */
  onDay?: (day: number, sample: Sample) => void;
}

export interface RunResult {
  seed: number;
  days: number;
  series: Sample[];
  bounds: BoundResult[];
  hash: string;
  ms: number;
  realm: Realm;
  store: WorldStore;
}

export function runYears(o: RunOptions): RunResult {
  const director = config.director;
  const planning = config.planning;
  config.director = false;
  config.planning = false;
  try {
    const realm = generateRealm(o.seed, 1);
    const store = new WorldStore(":memory:");
    const start = pickStartSite(realm, realm.seed);
    let live = liveSites(realm, start, o.live ?? "slice");
    materialisePeople(realm, store.people, 1);
    const ctx = { coinStart: totalCoin(realm), bookStart: { ...bookOf(realm) } };
    const series: Sample[] = [sampleWorld(realm, store, realm.day, ctx)];
    const days = o.years * config.daysPerYear;
    const t0 = performance.now();
    for (let d = realm.day + 1; d <= days + 1; d++) {
      // Places are founded as the years go: with everyone living, theirs do too, as in the game.
      if (o.live === "all") {
        live = liveSites(realm, start, "all");
        ensureLivePeople(realm, store.people, live, d);
      }
      advanceWorld(realm, store, d, { live });
      const s = sampleWorld(realm, store, d, ctx);
      series.push(s);
      o.onDay?.(d, s);
    }
    const bounds = [...checkAll(series, { daysPerYear: config.daysPerYear, seed: o.seed }), ...endBounds(realm, store, (o.live ?? "slice") === "all")];
    return { seed: o.seed, days, series, bounds, hash: worldHash({ realm }, store), ms: performance.now() - t0, realm, store };
  } finally {
    config.director = director;
    config.planning = planning;
  }
}

/** Bounds the phases check on the world as it stands at the end (N26 Part E's road bounds). */
function endBounds(realm: Realm, store: WorldStore, everyone: boolean): BoundResult[] {
  const n26f = checkN26fBounds(realm, store.people).map((b) => ({ id: b.name, phase: "N26F", ok: b.ok, detail: b.detail }));
  const n26g = checkFieldBounds(realm, store, realm.day).map((b) => ({ id: b.name, phase: "N26G", ok: b.ok, detail: b.detail }));
  const live = Object.keys(realm.settlements).filter((id) => store.people.count(id) > 0);
  const n26h = checkDistrictBounds(realm, store, live, realm.day).map((b) => ({ id: b.name, phase: "N26H", ok: b.ok, detail: b.detail }));
  // N26I: places that fell are won back and resettled within the run; every captive is held by a gang that exists.
  const fell = realm.stats.fallen ?? 0;
  const back = realm.stats.retaken ?? 0;
  const rows = Object.keys(realm.settlements).flatMap((id) => (store.people.count(id) > 0 ? (store.people.loadSite(id, "full") as PersonRow[]) : []));
  const cap = captivesAccounted(realm, rows);
  const n26i: BoundResult[] = [
    { id: "fallen-turn-over", phase: "N26I", ok: fell === 0 || back > 0, detail: `${fell} places fell, ${back} were won back, ${realm.stats.resettled ?? 0} resettled` },
    { id: "captives-accounted", phase: "N26I", ok: cap.lost === 0, detail: `${cap.held} held captive, ${cap.lost} by a gang that's gone` },
  ];
  const n27 = checkWildBounds(realm).map((b) => ({ id: b.name, phase: "N27", ok: b.ok, detail: b.detail }));
  const n28 = checkNatureBounds(realm).map((b) => ({ id: b.name, phase: "N28", ok: b.ok, detail: b.detail }));
  const n31 = checkMarkBounds(realm, store, realm.day).map((b) => ({ id: b.name, phase: "N31", ok: b.ok, detail: b.detail }));
  const n36 = checkMoodBounds(realm, realm.day).map((b) => ({ id: b.name, phase: "N36", ok: b.ok, detail: b.detail }));
  const n32 = checkGoodsBounds(store).map((b) => ({ id: b.name, phase: "N32", ok: b.ok, detail: b.detail }));
  const n30 = checkSeasonBounds(realm, realm.day).map((b) => ({ id: b.name, phase: "N30", ok: b.ok, detail: b.detail }));
  const n41 = checkLeisureBounds(realm).map((b) => ({ id: b.name, phase: "N41", ok: b.ok, detail: b.detail }));
  const n42 = checkMarketBounds(realm, store).map((b) => ({ id: b.name, phase: "N42", ok: b.ok, detail: b.detail }));
  const n43 = checkItemBounds(realm, store).map((b) => ({ id: b.name, phase: "N43", ok: b.ok, detail: b.detail }));
  const n44 = checkNemesisBounds(realm).map((b) => ({ id: b.name, phase: "N44", ok: b.ok, detail: b.detail }));
  // N25's lives and N33's gossip. In a slice run every place has rows but only the slice lives, so births, deaths and the
  // roster count say nothing there: N25 is judged when everyone lives (`LIVE=all`).
  const n25 = checkLifeBounds(realm, store).map((b) => ({ id: b.name, phase: "N25", ok: everyone ? b.ok : true, detail: everyone ? b.detail : `not judged in a slice run (${b.detail})` }));
  const n33 = checkGossipBounds(realm, store).map((b) => ({ id: b.name, phase: "N33", ok: b.ok, detail: b.detail }));
  const society = checkSocietyBounds(realm, store).map((b) => ({ id: b.name, phase: b.phase, ok: b.ok, detail: b.detail }));
  // N20's liveness is the whole world's: in a slice run most people are rows that don't act, so (like N25) it is judged when everyone lives.
  const n20 = livenessBounds(store, config.daysPerYear).map((b) => (everyone ? b : { ...b, ok: true, detail: `not judged in a slice run (${b.detail})` }));
  return [...n20, ...n25, ...n33, ...society, ...n26f, ...n26g, ...n26h, ...n26i, ...n27, ...n28, ...n30, ...n31, ...n32, ...n36, ...n41, ...n42, ...n43, ...n44, ...checkRoadBounds(realm, store.people)].map((b) =>
    // Traffic and news travel with people: where most places don't live as rows (a slice run), there's hardly anyone on the
    // roads to carry it, so don't judge them.
    "phase" in b ? b : (b.name === "news-reaches" || b.name === "roads-not-empty") && !everyone ? { id: b.name, phase: "N26", ok: true, detail: `not judged in a slice run (${b.detail})` } : { id: b.name, phase: "N26", ok: b.ok, detail: b.detail },
  );
}

/** N20's numbers over the run (N22): the world keeps making chains of consequence every year, and no day stalls. */
export const LIVENESS = { chainsPerYear: 1, actionsFloor: 3 } as const;

function livenessBounds(store: WorldStore, daysPerYear: number): BoundResult[] {
  const days = livenessDays(store, 100000).filter((d) => d.day > 2);
  if (days.length === 0) return [];
  const years = new Map<number, number>();
  for (const d of days) years.set(Math.floor((d.day - 1) / daysPerYear), (years.get(Math.floor((d.day - 1) / daysPerYear)) ?? 0) + d.storiesGrew);
  // The last year is judged only when whole.
  const whole = [...years].filter(([y]) => (y + 1) * daysPerYear <= days.at(-1)!.day);
  // A world begins with no past for anything to follow from: its first year is told, not judged.
  const thin = whole.filter(([y, n]) => y > 0 && n < LIVENESS.chainsPerYear);
  const low = days.reduce((m, d) => (d.distinctActions < m.distinctActions ? d : m), days[0]!);
  const avg = livenessAverages(days);
  return [
    { id: "chains-each-year", phase: "N20", ok: thin.length === 0, detail: `chains longer than 3 that grew, by year: ${whole.map(([, n]) => n).join(", ") || "(no whole year)"}` },
    { id: "liveness-floor", phase: "N20", ok: low.distinctActions >= LIVENESS.actionsFloor, detail: `fewest distinct actions in a day: ${low.distinctActions} (day ${low.day}); a day's average: ${avg.distinctActions} actions, ${avg.events} events, ${avg.namedMoved} about named people` },
  ];
}
