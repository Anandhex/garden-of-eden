import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { festivalOn } from "../events-calendar.js";
import { peekDisasters, type Disaster } from "../disaster/model.js";
import { diseaseOf, peekEpidemics, type Outbreak } from "../epidemic/model.js";
import { CONTEST } from "../leisure/contests.js";
import { gameById } from "../leisure/games.js";
import { post, reopen } from "../market/jobs.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { errandWanted, postErrands } from "./errand.js";
import { bestRival, championTier, PAY_FLOOR, payForTier, RANK } from "./rank.js";
import { BOARD, championDay, CHAMPION_JOB, CURE_JOB, ERRAND_JOB, cureHerb, RESCUE_JOB, type RescueWhat } from "./model.js";

/**
 * What the realm's troubles post on the boards (the market's day, before parties choose): a cure for a sick place, a rescue for a fallen
 * mine, a flood or a fire that burned homes, a champion before a town's festival. And what is over comes down: a cure when the outbreak
 * ends, a rescue when the miners are all out or dead or the days are past, a champion's job once its festival is held.
 */

/** Champion's games: the three every contest day has. */
export const CHAMPION_GAMES = ["archery", "wrestling", "foot_race"] as const;

const TIER = (danger: number): string => (danger >= 3 ? "D" : danger >= 2 ? "E" : "F");

export function postBoardJobs(realm: Realm, store: WorldStore, day: number): string[] {
  const out: string[] = [];
  const live = new Set(store.jobs.list((j) => j.status === "open" || j.status === "held").map((j) => j.target));
  // Cures (N61): a place sick enough to talk of it, and with coin to pay.
  if (config.society.epidemics) {
    for (const o of (peekEpidemics(realm)?.outbreaks ?? []).filter((x) => x.ended === undefined).sort((a, b) => a.id.localeCompare(b.id))) {
      const s = realm.settlements[o.site];
      if (!s || s.abandoned || s.fallen || live.has(o.id) || o.share < BOARD.cureShare) continue;
      const tier = TIER(diseaseOf(o.disease).mortality >= 0.1 ? 2 : 1);
      const reward = payForTier(tier, Math.min(120, Math.floor(s.treasury * 0.05)), s.treasury);
      if (reward <= 0) continue;
      const herb = cureHerb(o.disease);
      post(store, { id: `cure:${o.id}`, site: s.id, kind: CURE_JOB, giver: `s:${s.id}`, title: `Bring ${herb} for the sick of ${s.name} (${diseaseOf(o.disease).name})`, target: o.id, tier, reward, day, deadline: 10 });
      live.add(o.id);
      out.push(`cure:${o.id}`);
      tally(realm, "board_cures_posted");
    }
  }
  // Rescues (N62): a fallen mine, a flood, a fire that burned homes.
  if (config.society.disasters) {
    for (const d of (peekDisasters(realm)?.list ?? []).filter((x) => x.day >= day - 1 || x.ended === undefined).sort((a, b) => a.id.localeCompare(b.id))) {
      const s = realm.settlements[d.site];
      if (!s || s.abandoned || live.has(d.id) || store.jobs.job(`rescue:${d.id}`)) continue;
      const what = rescueWhat(d, day);
      if (!what) continue;
      const tier = TIER(what === "collapse" ? 3 : what === "flood" ? 2 : 1);
      const reward = payForTier(tier, Math.min(what === "collapse" ? 150 : 80, Math.floor(s.treasury * 0.04)), s.treasury);
      if (reward <= 0) continue;
      const title = what === "collapse" ? `Dig out the miners trapped at ${s.name}` : what === "flood" ? `Get the stranded out of ${s.name}'s flooded streets` : `Clear the burned-out homes of ${s.name}`;
      const deadline = what === "collapse" ? 6 : what === "flood" ? Math.max(1, (d.ended ?? day + 2) - day) : BOARD.fireDays;
      post(store, { id: `rescue:${d.id}`, site: s.id, kind: RESCUE_JOB, giver: `s:${s.id}`, title, target: d.id, tier, reward, day, deadline });
      live.add(d.id);
      out.push(`rescue:${d.id}`);
      tally(realm, "board_rescues_posted");
    }
  }
  // Champions (N41): a town posts before its festival.
  if (config.leisure) {
    const fest = Array.from({ length: BOARD.championLead }, (_, i) => day + 1 + i).find((d) => festivalOn(d));
    if (fest !== undefined) {
      for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
        if (s.abandoned || s.fallen || s.way || !["town", "city", "capital"].includes(s.kind)) continue;
        const id = `champion:${s.id}:${fest}`;
        if (store.jobs.job(id)) continue;
        const game = CHAMPION_GAMES[Math.floor(unitFor(realm.seed, "champion-game", s.id, fest) * CHAMPION_GAMES.length)]!;
        // Its rank: the festival's size and the best of the place's own people at that game. Its pay: the prize twice over, at least
        // the rank's least; a place that can't pay that from its coffers posts no champion.
        const g = gameById(game);
        const rows = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive);
        const tier = championTier(s, bestRival(rows, g, fest));
        const reward = Math.min(Math.max((CONTEST.prize[s.kind] ?? 0) * BOARD.championTimes, PAY_FLOOR[tier]), Math.floor(s.treasury * RANK.championPurse));
        if (reward < PAY_FLOOR[tier]) continue;
        post(store, { id, site: s.id, kind: CHAMPION_JOB, giver: `s:${s.id}`, title: `Champion wanted: win ${g.name} for ${s.name} at the festival (day ${fest})`, target: game, tier, reward, day, deadline: fest - day });
        out.push(id);
        tally(realm, "board_champions_posted");
      }
    }
  }
  // Errands: rats, hauling, a patrol, the low-grade work of every place.
  out.push(...postErrands(realm, store, day));
  return out;
}

/** What a disaster wants rescuing from, today: trapped miners, a flood still up, a fire that burned homes lately. Null when nothing. */
export function rescueWhat(d: Disaster, day: number): RescueWhat | null {
  if (d.kind === "collapse") return d.ended === undefined ? "collapse" : null;
  if (d.kind === "flood") return (d.ended ?? day + 1) > day ? "flood" : null;
  if (d.kind === "fire") return (d.houses ?? 0) >= BOARD.fireHouses && day - d.day < BOARD.fireDays ? "fire" : null;
  return null;
}

/** Take down the jobs whose need is over (before the market's own expiry, which would keep them up). */
export function takeDownBoardJobs(realm: Realm, store: WorldStore, day: number): void {
  for (const j of store.jobs.list((x) => (x.status === "open" || x.status === "held") && (x.kind === CURE_JOB || x.kind === RESCUE_JOB || x.kind === CHAMPION_JOB || x.kind === ERRAND_JOB))) {
    if (j.kind === ERRAND_JOB) {
      if (j.status === "open" && !errandWanted(j, day)) reopen(store, j.id, day, "expired", "nobody took it", false);
    } else if (j.kind === CURE_JOB) {
      const o = (peekEpidemics(realm)?.outbreaks ?? []).find((x) => x.id === j.target) as Outbreak | undefined;
      if (!o || o.ended !== undefined) reopen(store, j.id, day, "expired", "the sickness has passed", false);
    } else if (j.kind === RESCUE_JOB) {
      const d = (peekDisasters(realm)?.list ?? []).find((x) => x.id === j.target);
      if (!d || !rescueWhat(d, day) || j.deadline < day) reopen(store, j.id, day, "expired", d?.kind === "collapse" ? "the digging is over" : "it's too late to help", false);
    } else {
      // A contest day is worked out in the place's next day's step (leisure/contests.ts): it comes down the day after that.
      if (day > championDay(j.id) + 1) reopen(store, j.id, day, "expired", "the festival is past", false);
    }
  }
}
