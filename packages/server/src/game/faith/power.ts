import type { PersonRow } from "../../store/peopleStore.js";
import { unitFor } from "../dice.js";
import { peekEpidemics } from "../epidemic/model.js";
import { FAMINE } from "../realm/economy.js";
import { policyAt } from "../realm/policy.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { beliefOf, faithOfPlace } from "./model.js";
import { devotionAround, figureDevotion, pietyOf } from "./piety.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Church power and the drift of piety (N76 steps 1–2, plans/n76-churches-with-power.md decisions 1–3).
 *
 * `churchPower(realm, faith, kingdom)` is 0..100: how hard a church can lean on a crown. Its parts: the share of the kingdom's people in its
 * flock × their mean devotion (the biggest, up to 70), its clergy and temples there (12), its coffer against the crown's treasury (10),
 * and whether it is the state faith (8). It is recomputed each season (`faithSeason`) and cached in `realm.society.churchPower`, with the
 * sampled flock the power was worked out from (`realm.society.piety`): a season samples a few places of each kingdom rather than every row.
 * The same season moves each kingdom's `piety` toward the sampled flock's mean devotion, up in plague, famine and war, down in a long peace.
 */

export interface PowerParts {
  flock: number;
  clergy: number;
  coffer: number;
  state: number;
}

/** What a season's sample of a kingdom's people showed. */
export interface FlockSample {
  day: number;
  /** Rows looked at (0: the shares are worked out from the places' faiths and the kingdom's piety). */
  n: number;
  /** Mean devotion of all of them. */
  mean: number;
  /** Per faith: its share of the kingdom's people and its flock's mean devotion. */
  faiths: Record<string, { share: number; devotion: number }>;
  /** What moved the piety this season: "plague", "famine", "war", "alms", "peace", "prosperity". */
  drivers: string[];
}

export interface PowerEntry {
  faith: string | null;
  power: number;
  parts: PowerParts;
  day: number;
}

interface PowerState {
  samples: Record<string, FlockSample>;
  power: Record<string, PowerEntry>;
}
const stateOf = (realm: Realm): PowerState => {
  const soc = (realm.society ??= {}) as { flockSamples?: Record<string, FlockSample>; churchPower?: Record<string, PowerEntry> };
  return { samples: (soc.flockSamples ??= {}), power: (soc.churchPower ??= {}) };
};
export const peekSample = (realm: Realm, kingdom: string): FlockSample | undefined => (realm.society?.flockSamples as Record<string, FlockSample> | undefined)?.[kingdom];

const round = (n: number, d = 10): number => Math.round(n * d) / d;
const placesOf = (realm: Realm, k: Kingdom) => Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.abandoned && !s.way).sort((a, b) => a.id.localeCompare(b.id));

/** The faith's flock in a kingdom, from the season's sample, else worked out from its places' faiths at the kingdom's piety. */
function flockIn(realm: Realm, faith: string, k: Kingdom): { share: number; devotion: number } {
  const have = peekSample(realm, k.id)?.faiths[faith];
  if (have) return have;
  if (peekSample(realm, k.id)) return { share: 0, devotion: 0 };
  const places = placesOf(realm, k);
  const total = places.reduce((t, s) => t + s.population, 0);
  const mine = places.filter((s) => faithOfPlace(realm, s.id) === faith).reduce((t, s) => t + s.population, 0);
  return { share: total > 0 ? mine / total : 0, devotion: pietyOf(realm, k.id) };
}

/** The parts of a church's power in a kingdom. */
export function churchPowerParts(realm: Realm, faith: string, kingdom: string): PowerParts {
  const k = realm.kingdoms[kingdom];
  const f = realm.factions[faith];
  if (!k || !f || f.dissolved !== undefined) return { flock: 0, clergy: 0, coffer: 0, state: 0 };
  const flock = flockIn(realm, faith, k);
  const places = placesOf(realm, k);
  let temples = 0;
  for (const s of places) {
    if (faithOfPlace(realm, s.id) !== faith) continue;
    const b = s.buildings as Record<string, number | undefined>;
    temples += (b.temple ?? 0) + (b.shrine ?? 0) + (b.chapel ?? 0) + 2 * (b.cathedral ?? 0);
  }
  const ids = new Set(places.map((s) => s.id));
  let priests = 0;
  for (const x of Object.values(realm.figures)) if (x.alive && x.role === "priest" && x.home && ids.has(x.home)) priests++;
  const treasury = (realm.factions[k.crown]?.wealth ?? 0) + (realm.settlements[k.capital]?.treasury ?? 0);
  return {
    flock: round(70 * flock.share * flock.devotion),
    clergy: round(Math.min(12, 1.2 * temples + 0.8 * priests)),
    coffer: round((10 * f.wealth) / (f.wealth + treasury + 100)),
    state: policyAt(realm, k.capital, "state_faith") === faith ? 8 : 0,
  };
}

/** A standing change to a church's power in a kingdom (N76 steps 3-4): a crowning's +5 for the reign, a seizure's -20 and a failed excommunication's -10 for two years. */
export interface PowerMod {
  n: number;
  why: string;
  /** The day it runs out; none: until it is taken off (a reign's end). */
  until?: number;
}

const modsOf = (realm: Realm): Record<string, PowerMod[]> => (((realm.society ??= {}) as { powerMods?: Record<string, PowerMod[]> }).powerMods ??= {});

/** Add a standing change to a church's power in a kingdom. Takes effect at once (the cached power is worked out again). */
export function addPowerMod(realm: Realm, faith: string, kingdom: string, mod: PowerMod): void {
  (modsOf(realm)[`${faith}:${kingdom}`] ??= []).push(mod);
  refreshPower(realm, kingdom);
}

/** Take off a kingdom's changes of a kind (by their `why` starting with a prefix). */
export function dropPowerMods(realm: Realm, faith: string, kingdom: string, whyStarts: string): void {
  const key = `${faith}:${kingdom}`;
  const all = modsOf(realm);
  if (!all[key]) return;
  all[key] = all[key]!.filter((m) => !m.why.startsWith(whyStarts));
  refreshPower(realm, kingdom);
}

/** The sum of the changes in force now, and the crown's own hand on the bishops (investiture) when it names them. */
export function powerMods(realm: Realm, faith: string, kingdom: string, day = realm.day): number {
  const live = (modsOf(realm)[`${faith}:${kingdom}`] ?? []).filter((m) => m.until === undefined || m.until > day);
  const k = realm.kingdoms[kingdom];
  const crownNames = !!k && policyAt(realm, k.capital, "state_faith", day) === faith && policyAt(realm, k.capital, "investiture", day) === "crown";
  return live.reduce((t, m) => t + m.n, 0) - (crownNames ? 8 : 0);
}

/** The cached power of a kingdom is worked out again at the next look. */
export function refreshPower(realm: Realm, kingdom: string): void {
  delete stateOf(realm).power[kingdom];
}

/** A church's power in a kingdom, 0..100. */
export function churchPower(realm: Realm, faith: string, kingdom: string): number {
  const p = churchPowerParts(realm, faith, kingdom);
  return Math.max(0, Math.min(100, round(p.flock + p.clergy + p.coffer + p.state + powerMods(realm, faith, kingdom))));
}

/** The church a kingdom's power is read for: its state faith, else the church of its capital. */
export function churchOf(realm: Realm, k: Kingdom, day = realm.day): string | null {
  const state = policyAt(realm, k.capital, "state_faith", day);
  if (state && state !== "none" && realm.factions[state]?.dissolved === undefined && realm.factions[state]) return state;
  return faithOfPlace(realm, k.capital);
}

/** The cached power of a kingdom's church (worked out and kept when there is none yet). */
export function powerEntry(realm: Realm, kingdom: string, day = realm.day): PowerEntry | undefined {
  const k = realm.kingdoms[kingdom];
  if (!k) return undefined;
  const st = stateOf(realm);
  const faith = churchOf(realm, k, day);
  const have = st.power[kingdom];
  if (have && have.faith === faith) return have;
  const parts = faith ? churchPowerParts(realm, faith, kingdom) : { flock: 0, clergy: 0, coffer: 0, state: 0 };
  return (st.power[kingdom] = { faith, power: faith ? churchPower(realm, faith, kingdom) : 0, parts, day });
}

/** The power of the church a ruler weighs: of the state faith only (a kingdom with none has no church the crown answers to). */
export function statePower(realm: Realm, kingdom: string, day = realm.day): number {
  const k = realm.kingdoms[kingdom];
  if (!k) return 0;
  const state = policyAt(realm, k.capital, "state_faith", day);
  if (!state || state === "none") return 0;
  const e = powerEntry(realm, kingdom, day);
  return e && e.faith === state ? e.power : 0;
}

/** A church's power, in words (the player's page). */
export function powerWords(power: number): string {
  if (power >= 70) return "the church's word is law here";
  if (power >= 50) return "the church is heard";
  if (power >= 30) return "the church is listened to, no more";
  if (power >= 12) return "the church is tolerated";
  return "the church has little say";
}

/** A kingdom's piety, in a word. */
export const pietyWords = (piety: number): string => (piety >= 0.65 ? "devout" : piety <= 0.35 ? "worldly" : "middling in faith");

// ---- The season: sample the flock, move piety, work out power, write the figures' faith ----

type SeasonStore = { people: { loadSite(site: string, mode: "full"): unknown[]; get(id: string): PersonRow | null | undefined } };

const SAMPLE_PLACES = knob("faith.sample_places", 5, [0, 20], "SAMPLE_PLACES in game/faith/power.ts", { int: true });
const SAMPLE_ROWS = 60;
/** Days of peace that count as a long peace: two years. */
const LONG_PEACE = knob("faith.long_peace", 96, [0, 384], "Days of peace that count as a long peace: two years.", { int: true });

/** What pushes a kingdom's piety this season: the drift each season and the words for it. */
export function pietyPush(realm: Realm, k: Kingdom, day: number): { delta: number; drivers: string[] } {
  const places = placesOf(realm, k);
  const drivers: string[] = [];
  let delta = 0;
  const wars = realm.wars.filter((w) => [...w.attackers, ...w.defenders].some((p) => p === `k:${k.id}`));
  const warring = wars.some((w) => w.end === undefined);
  if (warring) {
    delta += 0.012;
    drivers.push("war");
  }
  const hungry = places.filter((s) => s.food < FAMINE()).length;
  if (places.length > 0 && hungry / places.length >= 0.2) {
    delta += 0.012;
    drivers.push("famine");
  }
  const sick = new Set(places.map((s) => s.id));
  if ((peekEpidemics(realm)?.outbreaks ?? []).some((o) => o.ended === undefined && sick.has(o.site))) {
    delta += 0.015;
    drivers.push("plague");
  }
  if (places.some((s) => s.alms !== undefined && day - s.alms <= seasonDays())) {
    delta += 0.005;
    drivers.push("alms");
  }
  if (!warring && wars.every((w) => (w.end ?? 0) < day - LONG_PEACE())) {
    delta -= 0.008;
    drivers.push("peace");
  }
  const prosperity = places.length > 0 ? places.reduce((t, s) => t + s.prosperity, 0) / places.length : 0;
  if (!drivers.includes("famine") && !drivers.includes("plague") && prosperity >= 60) {
    delta -= 0.006;
    drivers.push("prosperity");
  }
  return { delta, drivers };
}

/** Look at a few places of the kingdom (the capital always) and count the faiths and devotion of the people there. */
function sampleFlock(realm: Realm, k: Kingdom, day: number, store: SeasonStore | undefined): Pick<FlockSample, "n" | "mean" | "faiths"> {
  const places = placesOf(realm, k);
  if (store) {
    const pick = places
      .map((s) => ({ s, u: s.id === k.capital ? -1 : unitFor(realm.seed, "flock-sample", k.id, s.id, day) }))
      .sort((a, b) => a.u - b.u)
      .slice(0, SAMPLE_PLACES())
      .map((x) => x.s);
    const tally = new Map<string, { n: number; sum: number }>();
    let n = 0;
    let sum = 0;
    for (const s of pick) {
      const rows = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child").slice(0, SAMPLE_ROWS);
      for (const r of rows) {
        const b = beliefOf(r);
        if (!b) continue;
        n++;
        sum += b.devotion;
        const t = tally.get(b.faith) ?? { n: 0, sum: 0 };
        t.n++;
        t.sum += b.devotion;
        tally.set(b.faith, t);
      }
    }
    if (n >= 20) {
      const faiths: FlockSample["faiths"] = {};
      for (const [id, t] of [...tally].sort((a, b) => a[0].localeCompare(b[0]))) faiths[id] = { share: round(t.n / n, 100), devotion: round(t.sum / t.n, 100) };
      return { n, mean: round(sum / n, 100), faiths };
    }
  }
  // No people to count (a realm run without them): the places' faiths, at the kingdom's piety.
  const total = places.reduce((t, s) => t + s.population, 0);
  const faiths: FlockSample["faiths"] = {};
  const piety = pietyOf(realm, k.id);
  if (total > 0) for (const s of places) {
    const f = faithOfPlace(realm, s.id);
    if (f) faiths[f] = { share: round(((faiths[f]?.share ?? 0) * total + s.population) / total, 100), devotion: piety };
  }
  return { n: 0, mean: piety, faiths };
}

/** A figure's faith and devotion, from their row when they rose from one, else their place's faith at their kingdom's piety. */
export function syncFigureFaith(realm: Realm, fig: Figure, store?: SeasonStore): void {
  const row = fig.person && store ? store.people.get(fig.person) : undefined;
  const b = row ? beliefOf(row) : null;
  if (b) {
    fig.faith = b.faith;
    fig.devotion = Math.round(b.devotion * 100) / 100;
    return;
  }
  if (fig.devotion === undefined) fig.devotion = figureDevotion(realm, fig);
  if (fig.faith === undefined && fig.home) {
    const f = faithOfPlace(realm, fig.home);
    if (f) fig.faith = f;
  }
}

/**
 * The season (once, early in it): each kingdom's flock is sampled, its piety drifts toward the flock's mean devotion (a quarter of the way,
 * with plague, famine, war and alms pushing it up and a long peace and prosperity down), its church's power is worked out and cached, and
 * its rulers' faith is written down.
 */
export function faithSeason(realm: Realm, day: number, store?: SeasonStore): void {
  const st = stateOf(realm);
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    const sample = sampleFlock(realm, k, day, store);
    const push = pietyPush(realm, k, day);
    const piety = pietyOf(realm, k.id);
    // The first look at a kingdom only writes down what it was born with.
    const first = !st.samples[k.id];
    const pull = !first && sample.n >= 20 ? 0.25 * (sample.mean - piety) : 0;
    k.piety = first ? piety : Math.round(Math.max(0.02, Math.min(0.98, piety + pull + push.delta)) * 1000) / 1000;
    st.samples[k.id] = { day, ...sample, drivers: push.drivers };
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    if (ruler?.alive) syncFigureFaith(realm, ruler, store);
  }
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    delete st.power[k.id];
    powerEntry(realm, k.id, day);
  }
}

/** A person's devotion at birth or first faith: drawn around their kingdom's piety. Used by the place's faith day. */
export const bornDevotion = (realm: Realm, site: string, id: string): number => devotionAround(pietyOf(realm, realm.settlements[site]?.kingdom), unitFor(realm.seed, "devotion", id));

