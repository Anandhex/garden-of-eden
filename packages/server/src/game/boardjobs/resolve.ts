import type { JobRow } from "../../store/jobStore.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { endCollapse } from "../disaster/day.js";
import { peekDisasters, type Disaster } from "../disaster/model.js";
import { diseaseOf, peekEpidemics, type Outbreak } from "../epidemic/model.js";
import { realmNews, tally } from "../realm/log.js";
import type { Figure, Realm } from "../realm/types.js";
import { figurePower } from "../realm/figures.js";
import { BOARD, CURE_JOB, cureHerb, ERRAND_JOB, PLEA_JOB, RESCUE_JOB } from "./model.js";
import { pleaJobDanger, pleaJobDone, pleaJobWanted } from "../pleas/job.js";
import { errandDanger, errandDone, errandWanted } from "./errand.js";
import { rescueWhat } from "./post.js";

/**
 * Doing a cure or a rescue (whoever does it: an NPC party, the player's faction, the player): what changes in the world. The pay, grades
 * and records are the market's (market/day.ts `finish`) or the player's (boardjobs/player.ts).
 */

const outbreakOf = (realm: Realm, id: string | null): Outbreak | undefined => (peekEpidemics(realm)?.outbreaks ?? []).find((o) => o.id === id && o.ended === undefined);
const disasterOf = (realm: Realm, id: string | null): Disaster | undefined => (peekDisasters(realm)?.list ?? []).find((d) => d.id === id);

/** Is what the job was for still there? */
export function stillNeeded(realm: Realm, job: Pick<JobRow, "kind" | "target" | "posted">, day: number, store?: Pick<WorldStore, "records">): boolean {
  if (job.kind === PLEA_JOB) return store ? pleaJobWanted(store, job) : true;
  if (job.kind === CURE_JOB) return !!outbreakOf(realm, job.target);
  if (job.kind === RESCUE_JOB) {
    const d = disasterOf(realm, job.target);
    return !!d && !!rescueWhat(d, day);
  }
  if (job.kind === ERRAND_JOB) return errandWanted(job, day);
  return true;
}

/** How hard a cure or rescue is for a party's scoring (against their strength): a little, a mine's rock most. */
export function boardDanger(realm: Realm, job: Pick<JobRow, "kind" | "target" | "tier">, day: number): number {
  if (job.kind === CURE_JOB) return 6;
  if (job.kind === ERRAND_JOB) return errandDanger(realm, job);
  if (job.kind === PLEA_JOB) return pleaJobDanger(job);
  const d = disasterOf(realm, job.target);
  const what = d ? rescueWhat(d, day) : null;
  return what === "collapse" ? 18 : what === "flood" ? 10 : 6;
}

/** The herbs are brought: the sick are nursed with them for days (N61's nursing, with herbs), and fewer die. */
export function cureDone(realm: Realm, job: Pick<JobRow, "target" | "site">, by: string, byName: string, day: number): boolean {
  const o = outbreakOf(realm, job.target);
  if (!o) return false;
  o.nursed = { until: day + BOARD.cureDays - 1, herbs: true, by };
  tally(realm, "board_cures_done");
  const s = realm.settlements[o.site];
  realmNews(realm, day, o.site, "sickness", `${byName} brought ${cureHerb(o.disease)} for the sick of ${s?.name ?? "the place"}; fewer will die of ${diseaseOf(o.disease).name}.`, 3, [byName, s?.name ?? ""].filter(Boolean));
  return true;
}

/**
 * A rescue, done with this much strength (a party's power, a faction's hands, the player's): miners brought out of a fallen mine (one or
 * two, by the strength), the stranded out of a flood and half the spoiled stores saved, a fire's burned-out homes cleared so they are
 * rebuilt in half the time. Returns whether it came to anything and what, in words.
 */
export function rescueDone(realm: Realm, store: WorldStore | undefined, job: Pick<JobRow, "target" | "site">, by: string, byName: string, strength: number, day: number, rng: Rng): { ok: boolean; words: string; saved: string[] } {
  const d = disasterOf(realm, job.target);
  const what = d ? rescueWhat(d, day) : null;
  if (!d || !what) return { ok: false, words: "it was over before they got there", saved: [] };
  const s = realm.settlements[d.site];
  const name = s?.name ?? d.site;
  let words = "";
  const saved: string[] = [];
  if (what === "collapse") {
    const odds = strength / (strength + 18);
    if (rng() >= odds) return { ok: false, words: "the rock kept coming down; nobody was reached", saved };
    const n = strength >= 30 ? 2 : 1;
    if (d.trapped) {
      const still = d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id));
      saved.push(...still.slice(0, n));
    } else if ((d.trappedCount ?? 0) > 0) {
      const k = Math.min(n, d.trappedCount!);
      d.trappedCount! -= k;
      saved.push(...Array.from({ length: k }, () => "a miner"));
    }
    if (saved.length === 0) return { ok: false, words: "nobody was left to reach", saved };
    d.rescued!.push(...saved);
    const names = saved.map((id) => store?.people.get(id)?.name ?? id);
    words = `brought ${names.join(" and ")} out of the fallen mine`;
    realmNews(realm, day, d.site, "disaster", `${byName} dug ${names.join(" and ")} out of the fallen mine at ${name}.`, 5, [byName, ...names]);
    const left = d.trapped ? d.trapped.filter((id) => !d.rescued!.includes(id) && !d.lost!.includes(id)).length : (d.trappedCount ?? 0);
    if (left === 0) endCollapse(realm, d, day);
  } else if (what === "flood") {
    const saveFood = Math.ceil((d.food ?? 0) / 2);
    if (s) s.food += saveFood;
    words = `got the stranded out of the low streets${saveFood > 0 ? ` and saved ${saveFood} of the spoiled stores` : ""}`;
    realmNews(realm, day, d.site, "disaster", `${byName} ${words} of ${name}.`, 3, [byName, name]);
  } else {
    const ref = `fire:${d.day}:${d.site}`;
    let cleared = 0;
    for (const m of store?.marks.active(d.site, day).filter((x) => x.ref === ref && x.ends !== null && x.ends > day) ?? []) {
      store!.marks.update(d.site, m.id, { ends: day + Math.ceil((m.ends! - day) / 2) });
      cleared++;
    }
    words = `cleared ${cleared > 0 ? `${cleared} burned-out building${cleared === 1 ? "" : "s"}` : "the burned-out homes"} so they go up again sooner`;
    realmNews(realm, day, d.site, "disaster", `${byName} ${words} in ${name}.`, 2, [byName, name]);
  }
  (d.helped ??= []).push({ by, day, what: words });
  tally(realm, "board_rescues_done");
  return { ok: true, words, saved };
}

/**
 * A party that reached its cure or rescue does it (market/day.ts `resolveJobs`): a cure by foraging (their scouts help: hunters know the
 * herbs), a rescue by their strength. `gone` when it was over before they came.
 */
export function partyBoardJob(realm: Realm, store: WorldStore, job: JobRow, ms: Figure[], lead: Figure, day: number, rng: Rng): { ok: boolean; gone: boolean } {
  if (!stillNeeded(realm, job, day, store)) return { ok: true, gone: true };
  if (job.kind === CURE_JOB) {
    const scouts = ms.filter((f) => f.role === "hunter").length;
    if (rng() >= Math.min(0.9, 0.45 + 0.15 * scouts + 0.05 * ms.length)) return { ok: false, gone: false };
    return { ok: cureDone(realm, job, lead.id, `${lead.name}'s party`, day), gone: false };
  }
  const strength = ms.reduce((a, f) => a + figurePower(f), 0);
  if (job.kind === ERRAND_JOB) return { ok: errandDone(realm, job, strength, rng).ok, gone: false };
  if (job.kind === PLEA_JOB) return { ok: pleaJobDone(realm, store, job, lead.id, `${lead.name}'s party`, strength, day, rng).ok, gone: false };
  return { ok: rescueDone(realm, store, job, lead.id, `${lead.name}'s party`, strength, day, rng).ok, gone: false };
}
