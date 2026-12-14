import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { streamFor } from "../dice.js";
import { timberCost } from "../ecology/model.js";
import { worksMod } from "../office/posts.js";
import { crowdHands } from "../realm/crowd.js";
import { addDeed, addRenown } from "../realm/figures.js";
import { sink } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { KIND_POPULATION, type Realm, type Settlement } from "../realm/types.js";
import { hire, HAND_WAGE } from "../roles/hire.js";
import { squalorOf } from "../upkeep/model.js";
import { seasonDays, seasonOf } from "../weather.js";
import { digForBuilding, materialCost } from "../wild/deposits.js";
import { landDay } from "./growth.js";
import { crewSize, labourOf, logWork, WORK_JOBS, WORK_ROLE, WORK_WORDS, WORKS, worksOf, type WorkKind, type Works } from "./model.js";
import { threatOf } from "./threat.js";
import { buildDay } from "./build.js";

/**
 * The works' day (N91), after the economy: every standing place weighs its fear, wears its ditch and palisade, counts the raids it had,
 * carries on with its job (the crew's man-days), and when idle starts what it needs and can pay for: a ditch, a palisade, stone walls, or
 * mending; or, waiting to grow, the ring it lacks. A place's crew is its own people by row id (`crowdHands`), hired as N73 hands.
 */
export interface WorksDayOptions {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

/** Stone walls in coin: as the economy's building cost, by the place's steward, timber and stone at hand. */
export function stoneCost(realm: Realm, s: Settlement): number {
  const scale: Record<string, number> = { hamlet: 0.5, village: 1, town: 2.5, city: 5, capital: 7 };
  const base = ((s.buildings.walls ?? 0) + 1) ** 2 * 250 * (scale[s.kind] ?? 1);
  return Math.round(base * worksMod(realm, s) * timberCost(realm, s.id) * materialCost(realm, s.id));
}

/** A palisade's timber and nails in coin. */
export const palisadeCost = (realm: Realm, s: Settlement): number => Math.round((40 + s.population * 0.8) * timberCost(realm, s.id) * worksMod(realm, s));

/** Coin a work costs before wages. */
function materials(realm: Realm, s: Settlement, kind: WorkKind): number {
  if (kind === "palisade") return palisadeCost(realm, s);
  if (kind === "mend_palisade") return Math.round(palisadeCost(realm, s) * (1 - (s.works?.palisade ?? 0) / 100) * 0.6);
  if (kind === "stone") return stoneCost(realm, s);
  return 0;
}

/** Wages for the crew over the work (the ditch is dug as a levy, unpaid). */
function wagesFor(kind: WorkKind, crew: number, need: number): number {
  if (kind === "ditch" || kind === "mend_ditch") return 0;
  return HAND_WAGE() * crew * Math.ceil(need / Math.max(1, crew));
}

export function worksDay(realm: Realm, day: number, opts: WorksDayOptions = {}): void {
  if (config.society.works) {
    for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (s.abandoned || s.fallen || s.nomadic || s.way) continue;
      placeDay(realm, s, day, opts);
    }
  }
  // Everything else built by someone (N96): sites, houses, works, charters, votes, roads, bridges, inns, beacons, drill.
  buildDay(realm, day, opts);
}

/**
 * The store and live places of the day being run, for sites the economy starts (it is called without them): set by `withBuildOpts`
 * around the realm's day. Empty outside it (a test calling the economy alone): its sites then count hands as a number.
 */
let current: WorksDayOptions = {};
export const buildOpts = (realm: Realm): WorksDayOptions => (void realm, current);
export function withBuildOpts<T>(opts: WorksDayOptions, f: () => T): T {
  const was = current;
  current = opts;
  try {
    return f();
  } finally {
    current = was;
  }
}

function placeDay(realm: Realm, s: Settlement, day: number, opts: WorksDayOptions): void {
  const t = threatOf(realm, s, day);
  const had = s.works;
  // Nothing to fear and nothing built: nothing kept.
  if (!had && t.level < 0.05) {
    landDay(realm, s, day, s.kind === "capital" ? KIND_POPULATION.city : KIND_POPULATION[s.kind]);
    return;
  }
  const w = worksOf(s);
  w.fear = Math.round(Math.max(t.level, w.fear * WORKS.fade) * 1000) / 1000;
  if (w.fear >= WORKS.highAt) w.high ??= day;
  else if (w.fear < WORKS.ditchAt) delete w.high;
  raidsSeen(realm, s, w, day);
  wear(realm, s, w, day);
  if (w.job) work(realm, s, w, day, opts);
  else start(realm, s, w, t.why, day, opts);
  landDay(realm, s, day, s.kind === "capital" ? KIND_POPULATION.city : KIND_POPULATION[s.kind]);
  // Fear gone, nothing built and nothing to do: drop the record (saves stay small).
  if (w.fear < 0.01 && !w.job && w.ditch === undefined && w.palisade === undefined && !w.land?.length && !w.log?.length && !w.waiting) delete s.works;
}

/** A raid since yesterday: it is counted, the palisade is broken and the ditch filled in part. */
function raidsSeen(realm: Realm, s: Settlement, w: Works, day: number): void {
  if (s.lastRaided === undefined || s.lastRaided <= (w.seenRaid ?? -1)) return;
  w.seenRaid = s.lastRaided;
  const year = config.daysPerYear;
  w.raids = [...(w.raids ?? []).filter((d) => day - d < year), s.lastRaided];
  if (w.palisade !== undefined) {
    if (w.palisade >= 50) w.breached = s.lastRaided;
    w.palisade = Math.max(0, w.palisade - WORKS.raidPalisade);
  }
  if (w.ditch !== undefined) w.ditch = Math.max(0, w.ditch - WORKS.raidDitch);
  void realm;
}

/** A ditch silts up and a palisade rots; gone at nothing. */
function wear(realm: Realm, s: Settlement, w: Works, day: number): void {
  const spring = seasonOf(day) === "spring" ? 2 : 1;
  if (w.ditch !== undefined) {
    w.ditch = Math.round(Math.max(0, w.ditch - WORKS.ditchWear * spring) * 100) / 100;
    if (w.ditch <= 0 && w.job?.kind !== "mend_ditch") {
      delete w.ditch;
      logWork(w, day, "the ditch has silted up and is gone");
      realmNews(realm, day, s.id, "building", `The old ditch round ${s.name} has silted up and grassed over.`, 1, [s.name], { why: "nobody kept it once the danger had passed" });
    }
  }
  if (w.palisade !== undefined) {
    w.palisade = Math.round(Math.max(0, w.palisade - WORKS.palisadeWear * (1 + squalorOf(s))) * 100) / 100;
    if (w.palisade <= 0 && w.job?.kind !== "mend_palisade") {
      delete w.palisade;
      logWork(w, day, "the palisade has rotted away");
      realmNews(realm, day, s.id, "building", `What was left of the palisade of ${s.name} has rotted and been pulled down for firewood.`, 2, [s.name], { why: "nobody kept it once the danger had passed" });
    }
  }
}

/** Is the place for stone: raided often, its palisade broken through this year, or afraid for long. */
function forStone(s: Settlement, w: Works, day: number): boolean {
  const year = config.daysPerYear;
  if ((w.raids ?? []).filter((d) => day - d < year).length >= WORKS.raidsForStone) return true;
  if (w.breached !== undefined && day - w.breached < year) return true;
  return w.high !== undefined && day - w.high >= WORKS.highSeasons * seasonDays();
}

const MAX_WALLS: Record<string, number> = { hamlet: 1, village: 2, town: 3, city: 4, capital: 5 };

/** What the place should start now, and why, or null. */
function choose(realm: Realm, s: Settlement, w: Works, fearWhy: string | null, day: number): { kind: WorkKind; why: string } | null {
  const scared = fearWhy ?? "the danger";
  const walls = s.buildings.walls ?? 0;
  // Waiting to grow: the ring it lacks comes first, fear or not.
  if (w.waiting === "a palisade or walls" && w.palisade === undefined && s.population >= WORKS.palisadePeople) return { kind: "palisade", why: "to be a town" };
  if (w.waiting === "stone walls" && walls < 1) return { kind: "stone", why: "to be a city" };
  if (w.fear >= WORKS.mendAt) {
    if (w.ditch !== undefined && w.ditch < WORKS.mendBelow) return { kind: "mend_ditch", why: `against ${scared}` };
    if (w.palisade !== undefined && w.palisade < WORKS.mendBelow) return { kind: "mend_palisade", why: `against ${scared}` };
  }
  // Stone walls stand in for earthworks: a walled place goes straight to more stone.
  if (w.fear >= WORKS.ditchAt && w.ditch === undefined && walls === 0) return { kind: "ditch", why: `against ${scared}` };
  if (w.fear >= WORKS.palisadeAt && w.ditch !== undefined && w.palisade === undefined && walls === 0 && s.population >= WORKS.palisadePeople) return { kind: "palisade", why: `against ${scared}` };
  if (w.fear >= WORKS.ditchAt && s.kind !== "hamlet" && s.population >= WORKS.stonePeople && walls < (MAX_WALLS[s.kind] ?? 1) && (walls > 0 || w.palisade !== undefined) && forStone(s, w, day)) return { kind: "stone", why: `against ${scared}` };
  void realm;
  return null;
}

/** Start the work the place needs, if it has the hands and the coin. */
function start(realm: Realm, s: Settlement, w: Works, fearWhy: string | null, day: number, opts: WorksDayOptions): void {
  const pick = choose(realm, s, w, fearWhy, day);
  if (!pick) return;
  const { kind, why } = pick;
  const need = labourOf(kind, s.population);
  const want = crewSize(kind, s.population);
  const mats = materials(realm, s, kind);
  const wages = wagesFor(kind, want, need);
  // Paid works wait for the coin (a fifth over, kept back for the place's own needs).
  if (mats + wages > 0 && s.treasury < (mats + wages) * 1.2) return;
  // The crew: the place's own people, by id where they are rows; a count where they are a number.
  const ref = `works:${kind}:${s.id}`;
  const rows = crowdHands(realm, day, { site: s.id, n: want, jobs: WORK_JOBS[kind], ref });
  const crew: PersonRow[] = rows ?? [];
  const count = rows ? rows.length : Math.min(want, Math.max(0, Math.floor(s.population * 0.3)));
  if (count <= 0) return;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  let paidWages = 0;
  if (rows && opts.store && rows.length > 0) {
    const employer = { id: lead?.id ?? `s:${s.id}`, name: lead?.name ?? `the folk of ${s.name}` } as PersonRow;
    const paid = !(kind === "ditch" || kind === "mend_ditch");
    hire(realm, opts.store, { employer, inst: paid ? `s:${s.id}` : null, role: WORK_ROLE[kind], pool: rows, n: rows.length, days: Math.ceil(need / rows.length) + 1, day, why: `${WORK_WORDS[kind]} ${s.name}`, rng: streamFor(realm.seed, "works-hire", s.id, day), site: s.id, now: true });
    if (paid) paidWages = HAND_WAGE() * rows.length * (Math.ceil(need / rows.length) + 1);
  } else if (wages > 0) {
    // Hands that are a number are paid all the same.
    paidWages = sink(realm, `s:${s.id}`, wagesFor(kind, count, need), `wages for ${WORK_ROLE[kind]}s`, undefined, day);
  }
  if (mats > 0) sink(realm, `s:${s.id}`, mats, kind === "stone" ? "stone walls" : "timber for the palisade", undefined, day);
  if (kind === "stone") digForBuilding(realm, s, mats, "stone walls", day);
  w.job = { kind, start: day, need, done: 0, crew: crew.map((r) => r.id), count, cost: mats + paidWages, why };
  tally(realm, "works_started");
  logWork(w, day, `began ${WORK_WORDS[kind]} the place ${why}, ${count} hands${mats + paidWages > 0 ? `, ${mats + paidWages} copper` : ""}`);
  const big = kind === "stone" || kind === "palisade";
  realmNews(realm, day, s.id, "building", `The people of ${s.name} are ${WORK_WORDS[kind]} it ${why}${crew.length > 0 ? `: ${crew.slice(0, 3).map((r) => r.name).join(", ")}${crew.length > 3 ? ` and ${crew.length - 3} more` : ""} at the work` : ""}.`, big ? 3 : 2, [s.name], { why, people: crew.slice(0, 3).map((r) => r.id) });
}

/** A day of work: each living hand a man-day (less in winter). Done, the work stands. */
function work(realm: Realm, s: Settlement, w: Works, day: number, opts: WorksDayOptions): void {
  const job = w.job!;
  let hands = job.count;
  if (opts.store && job.crew.length > 0) hands = job.crew.filter((id) => opts.store!.people.get(id)?.death === null).length;
  const pace = seasonOf(day) === "winter" ? 0.6 : 1;
  job.done = Math.round((job.done + hands * pace) * 100) / 100;
  // A crew all gone (dead, or the place emptied): the work is left half done.
  if (hands <= 0 || day - job.start > 6 * seasonDays()) {
    logWork(w, day, `left off ${WORK_WORDS[job.kind]} the place`);
    delete w.job;
    return;
  }
  if (job.done < job.need) return;
  finish(realm, s, w, day);
}

function finish(realm: Realm, s: Settlement, w: Works, day: number): void {
  const job = w.job!;
  delete w.job;
  let text: string;
  switch (job.kind) {
    case "ditch":
      w.ditch = 100;
      w.ring = s.population;
      text = `${s.name} has dug a ditch round itself ${job.why}.`;
      break;
    case "mend_ditch":
      w.ditch = 100;
      text = `${s.name} has cleared its ditch again ${job.why}.`;
      break;
    case "palisade":
      w.palisade = 100;
      w.ring = s.population;
      text = `${s.name} has raised a palisade of sharpened stakes round itself ${job.why}.`;
      break;
    case "mend_palisade":
      w.palisade = 100;
      text = `${s.name} has mended its palisade ${job.why}.`;
      break;
    case "stone": {
      s.buildings.walls = Math.min(MAX_WALLS[s.kind] ?? 1, (s.buildings.walls ?? 0) + 1);
      w.ring = s.population;
      // The stone replaces the stakes: the ditch stays before it.
      delete w.palisade;
      delete w.breached;
      text = `${s.name} has finished ${s.buildings.walls === 1 ? "stone walls" : "raising its stone walls higher"} ${job.why}.`;
      tally(realm, "buildings");
      break;
    }
  }
  tally(realm, "works_done");
  logWork(w, day, text.replace(`${s.name} has `, ""));
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  if (lead && (job.kind === "palisade" || job.kind === "stone")) {
    addRenown(lead, job.kind === "stone" ? 3 : 1);
    addDeed(lead, job.kind === "stone" ? `built the stone walls of ${s.name}` : `raised the palisade of ${s.name}`);
  }
  realmNews(realm, day, s.id, "building", text, job.kind === "stone" ? 4 : job.kind === "palisade" ? 3 : 2, [s.name], { why: job.why });
}
