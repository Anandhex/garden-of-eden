import type { Journey } from "@garden-of-eden/shared";
import { immuneShare } from "../commons/immunity.js";
import { knob } from "../../catalog/tuning.js";
import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import type { WorldStore } from "../db.js";
import { faithFactions } from "../faith/model.js";
import { FAMINE, atWar } from "../realm/economy.js";
import { crowding } from "../realm/houses.js";
import { realmNews, tally } from "../realm/log.js";
import { decidePolicy, policyAt } from "../realm/policy.js";
import type { Realm, Settlement } from "../realm/types.js";
import { journeysOf } from "../road/journeys.js";
import { dailyChance, seasonOf } from "../weather.js";
import { flightDay } from "./flight.js";
import { contactFactor, diseaseOf, nursedFactor, epidemicsOf, squalorOf, type Disease, type EpidemicState, type Outbreak } from "./model.js";

/**
 * The epidemics' day (N61), for the whole realm, run by society/day.ts:
 *
 * 1. Each open outbreak steps its counts (SEIR): new exposures β·S·I/N with β = r0 / infectious days × how closely people live there
 *    (size, crowded houses, winter, dirt), cut to a sixth behind shut gates; the exposed fall sick after the incubation; the sick recover or die.
 *    Where a place's people are a number, its dead come off its population here; where they are rows, the life step kills them (one
 *    source of deaths, not two). It ends when nobody is sick or sickening.
 * 2. It spreads only with carriers: journeys that set out from a sick place (live places), and the road's travellers between places whose
 *    people are numbers (a sick traveller among them, by the share sick at home). Shut gates stop both.
 * 3. New outbreaks start rarely, from what makes them: rats in a crowded town's granaries in summer, the flux in a besieged or warring
 *    place, a plague on a famine's heels, the pox among the crowds of a big place, and dirt (N71's squalor) on all of them.
 * 4. Places answer: the sickness becomes news once its dead are talked of; a head shuts the gates; a cult with a foothold is blamed.
 */

/** A place's yearly chance of a new outbreak, before what raises it. */
export const START_YEARLY = knob("epidemic.start_yearly", 0.02, [0, 1], "A place's yearly chance of a new outbreak, before what raises it.");
/** Share sick past which the head may shut the gates, and the dead that make it news. */
export const SHUT_AT = knob("epidemic.shut_at", 0.02, [0, 1], "Share sick past which the head may shut the gates, and the dead that make it news.");
export const NEWS_DEAD = knob("epidemic.news_dead", 3, [0, 12], "NEWS_DEAD in game/epidemic/day.ts", { int: true });
/** Contact left behind shut gates: the sick kept in, doors marked, markets closed. */
export const QUARANTINE = knob("epidemic.quarantine", 0.15, [0, 1], "Contact left behind shut gates: the sick kept in, doors marked, markets closed.");
/** The road's travellers a day between two places, per head of the smaller (at least half a traveller). */
export const TRAFFIC_PER_HEAD = knob("epidemic.traffic_per_head", 1 / 300, [0, 1], "The road's travellers a day between two places, per head of the smaller (at least half a traveller).");

/** How much a place that has lived with a sickness for two years has cut its spread by (from its first year on). */
export const LEARNED = knob("epidemic.learned", 0.5, [0, 1], "How much a place that has lived with a sickness for two years has cut its spread by, rising from nothing at one year.");

export interface EpidemicDayOptions {
  /** Places whose people are rows (their deaths are the life step's). */
  live?: ReadonlySet<string>;
  /** The people's table, where there is one (the well-off flee a sick town as households: N61). */
  store?: WorldStore;
}

export function epidemicsDay(realm: Realm, day: number, opts: EpidemicDayOptions = {}): void {
  const st = epidemicsOf(realm);
  const live = opts.live ?? new Set<string>();
  carriersArrive(realm, st, day);
  carriersLeave(realm, st, day);
  for (const o of st.outbreaks.filter((x) => x.ended === undefined)) {
    const s = realm.settlements[o.site];
    if (!s || s.abandoned) {
      o.ended = day;
      continue;
    }
    // The ague is the autumn's: when the damp season is over it dies down until the next (an endemic fever comes back, it doesn't smoulder).
    if (diseaseOf(o.disease).endemic && seasonOf(day) !== "autumn" && day > o.since) {
      o.ended = day;
      continue;
    }
    stepOutbreak(realm, s, o, day, live.has(s.id));
    // Travellers set out at dawn, before the head hears of the day's dead and shuts the gates.
    if (o.ended === undefined) {
      roadSpread(realm, st, s, o, day, live);
      respond(realm, s, o, day);
    }
  }
  starts(realm, st, day);
  flightDay(realm, day, live, opts.store);
  if (st.outbreaks.length > 200) st.outbreaks = st.outbreaks.filter((o) => o.ended === undefined || day - o.ended < 4 * 48);
  if (st.carrying) for (const j of Object.keys(st.carrying)) if (!journeysOf(realm).some((x) => x.id === j)) delete st.carrying[j];
}

/** A new outbreak: a few exposed in the place. Never two of one disease open in one place. */
export function seedOutbreak(realm: Realm, site: string, disease: string, day: number, how: { via: string; origin?: string; from?: string; id?: string }, exposed = 2): Outbreak | null {
  const st = epidemicsOf(realm);
  const s = realm.settlements[site];
  if (!s || s.abandoned || s.population <= 0) return null;
  if (st.outbreaks.some((o) => o.site === site && o.disease === disease && o.ended === undefined)) return null;
  // Those who had it here lately are spared a second round for a while: a place that just came through it isn't struck again at once.
  if (st.outbreaks.some((o) => o.site === site && o.disease === disease && o.ended !== undefined && day - o.ended < 48)) return null;
  const n = s.population;
  // Those who came through it before are safe from it (N104 M3): the place's survivors' share, waning.
  // An id may be given (an army's camp fever names its own), so the realm's running count, and every outbreak's dice after it, stay as they were.
  const o: Outbreak = { id: how.id ?? `ob${st.next++}`, disease, site, since: day, origin: how.origin ?? site, ...(how.from ? { from: how.from } : {}), via: how.via, share: 0, dead: 0, S: r3((n - exposed) * (1 - immuneShare(realm, site, disease))), E: exposed, I: 0, R: 0, peak: 0 };
  st.outbreaks.push(o);
  tally(realm, how.from ? "outbreaks_spread" : "outbreaks_started");
  return o;
}

/** One day of an outbreak's counts. */
export function stepOutbreak(realm: Realm, s: Settlement, o: Outbreak, day: number, rowsDie: boolean): void {
  const d = diseaseOf(o.disease);
  const N = Math.max(1, s.population);
  let S = Math.min(o.S ?? N, N);
  let E = o.E ?? 0;
  let I = o.I ?? Math.round(o.share * N);
  let R = o.R ?? 0;
  // A place that has lived with a sickness a year learns its ways: the sick kept to one room, their bedding burned, the well moved. Past a
  // year the spread falls, to half by the end of the second (2026-12-17: plague held level for over two years in a city of 3,563, with
  // 31 exposed and 39 sick, its spread just at one).
  const age = day - o.since;
  const learned = 1 - LEARNED() * Math.max(0, Math.min(1, (age - config.daysPerYear) / config.daysPerYear));
  const beta = (d.r0 / d.infectiousDays) * contactFactor(s, d, crowding(s), seasonOf(day) === "winter") * (o.quarantine !== undefined ? QUARANTINE() : 1) * learned;
  const exposed = Math.min(S, (beta * S * I) / N);
  const sicken = E / d.incubationDays;
  const leave = I / d.infectiousDays;
  const care = nursedFactor(o, day);
  const died = leave * d.mortality * care;
  if (care < 1) o.saved = r3((o.saved ?? 0) + leave * d.mortality * (1 - care));
  S -= exposed;
  E += exposed - sicken;
  I += sicken - leave;
  R += leave - died;
  o.S = r3(S);
  o.E = r3(E);
  o.I = r3(I);
  o.R = r3(R);
  o.dead = r3(o.dead + died);
  o.share = r3(Math.max(0, I) / N);
  o.peak = Math.max(o.peak ?? 0, o.share);
  // Where its people are a number, the dead come off it here (stochastically rounded, by the place's own dice).
  if (!rowsDie && died > 0) {
    const whole = Math.floor(died) + (unitFor(realm.seed, "sir-dead", o.id, day) < died - Math.floor(died) ? 1 : 0);
    s.population = Math.max(0, s.population - whole);
    tally(realm, "died_of_sickness", whole);
  }
  // A handful of cases is a chain that breaks: the counts here are a mean, and with two or three sick the real chance that none passes it on
  // is high. Without this an outbreak whose spread just held level smouldered on one case for years (2026-12-17: plague at one place two
  // years with 0.7 exposed and 1.1 sick, another with 1.4 and 2.4 in a place of 442). The chance a day rises from nothing at five cases to
  // one in five at none.
  const few = E + I < 5 && day > o.since + d.incubationDays && unitFor(realm.seed, "sir-fade", o.id, day) < (5 - (E + I)) / 25;
  if ((E + I < 1 || few) && day > o.since) {
    o.ended = day;
    o.share = 0;
    if (o.known !== undefined) realmNews(realm, day, s.id, "sickness", `${cap(d.name)} has passed from ${s.name}${o.dead >= 1 ? `, leaving ${Math.round(o.dead)} dead` : ""}.`, 4, [s.name]);
    if (o.quarantine !== undefined) realmNews(realm, day, s.id, "sickness", `${s.name} has opened its gates again.`, 3, [s.name]);
  }
}

const r3 = (n: number) => Math.round(Math.max(0, n) * 1000) / 1000;

/** News, shut gates and blame. */
function respond(realm: Realm, s: Settlement, o: Outbreak, day: number): void {
  const d = diseaseOf(o.disease);
  // An endemic fever is the place's own: no gates shut, nobody blamed, and news only when it kills a good many.
  const newsAt = d.endemic ? NEWS_DEAD() * 4 : NEWS_DEAD();
  if (o.known === undefined && o.dead >= newsAt) {
    o.known = day;
    realmNews(realm, day, s.id, "sickness", `${cap(d.name)} is in ${s.name}: ${Math.round(o.dead)} dead of it already, and the sick marked with ${d.marks}.`, o.dead >= 20 ? 6 : 5, [s.name], { why: o.via ?? "a sickness" });
  }
  if (o.known === undefined || d.endemic) return;
  // The head shuts the gates: more readily in a big walled place, and the worse it is.
  if (o.quarantine === undefined && o.share >= SHUT_AT()) {
    const walls = (s.buildings.walls ?? 0) > 0 ? 0.15 : 0;
    const big = s.kind === "hamlet" ? 0 : s.kind === "village" ? 0.1 : 0.25;
    if (unitFor(realm.seed, "shut", o.id, day) < 0.15 + walls + big + o.share * 3) {
      o.quarantine = day;
      tally(realm, "gates_shut");
      realmNews(realm, day, s.id, "sickness", `${s.name} has shut its gates against ${d.name}: nobody goes in or out, and the caravans turn back.`, 5, [s.name], { why: `${d.name} in ${s.name}` });
    }
  }
  // Blame: a cult with a foothold there, if the crown will hear of it.
  if (!o.blamed && o.dead >= 8 && s.kingdom) {
    const cult = faithFactions(realm).find((f) => f.kind === "cult" && (f.seat === s.id || f.branches.includes(s.id)));
    if (cult && policyAt(realm, s.id, "heresy", day) !== "persecute") {
      o.blamed = cult.id;
      realmNews(realm, day, s.id, "faith", `${cult.name} is blamed for ${d.name} in ${s.name}.`, 4, [cult.name, s.name], { why: "a scapegoat for the sickness" });
      decidePolicy(realm, s.kingdom, "heresy", day, `plague-blame:${cult.id}:${o.id}`, { persecute: 0.5 }, `${cult.name} was blamed for ${d.name} in ${s.name}`);
    }
  }
}

/** The road's travellers carry it between places whose people are numbers: a sick one among them by the share sick at home. */
function roadSpread(realm: Realm, st: EpidemicState, s: Settlement, o: Outbreak, day: number, live: ReadonlySet<string>): void {
  if (o.quarantine !== undefined || o.share <= 0) return;
  for (const to of [...s.roads].sort()) {
    const t = realm.settlements[to];
    if (!t || t.abandoned || t.population <= 0 || (live.has(s.id) && live.has(to))) continue;
    if (st.outbreaks.some((x) => x.site === to && x.ended === undefined && (x.quarantine !== undefined || x.disease === o.disease))) continue;
    const traffic = Math.max(0.5, Math.min(s.population, t.population) * TRAFFIC_PER_HEAD()) * (atWar(realm, t) ? 0.7 : 1);
    // Only the sick still on their feet travel: a third of them.
    const chance = 1 - (1 - o.share / 3) ** traffic;
    if (unitFor(realm.seed, "carry", o.id, to, day) < chance) seedOutbreak(realm, to, o.disease, day, { via: `travellers on the road from ${s.name}`, origin: o.origin, from: o.id }, 1);
  }
}

/** Journeys that set out yesterday from a sick place may carry it (a sick traveller in the party). */
function carriersLeave(realm: Realm, st: EpidemicState, day: number): void {
  const from = (day - 2) * 1440;
  const to = (day - 1) * 1440;
  for (const j of journeysOf(realm)) {
    if (j.depart < from || j.depart >= to) continue;
    const home = j.path[0];
    const o = st.outbreaks.find((x) => x.site === home && x.ended === undefined);
    if (!o || o.share <= 0) continue;
    const chance = 1 - (1 - o.share / 3) ** Math.max(1, j.party.length);
    if (unitFor(realm.seed, "carrier", j.id) < chance) (st.carrying ??= {})[j.id] = o.id;
  }
}

/** A sick party that reached its end yesterday brings the sickness with it. */
function carriersArrive(realm: Realm, st: EpidemicState, day: number): void {
  if (!st.carrying) return;
  const from = (day - 2) * 1440;
  const to = (day - 1) * 1440;
  for (const [jid, oid] of Object.entries(st.carrying)) {
    const j = journeysOf(realm).find((x) => x.id === jid) as Journey | undefined;
    const o = st.outbreaks.find((x) => x.id === oid);
    if (!j || !o) {
      delete st.carrying[jid];
      continue;
    }
    const where = j.turn ? { site: j.turn.site, at: j.turn.arrive } : { site: j.path[j.path.length - 1]!, at: j.arrive };
    if (where.at < from || where.at >= to) continue;
    delete st.carrying[jid];
    if (where.site === o.site) continue;
    const s = realm.settlements[o.site];
    seedOutbreak(realm, where.site, o.disease, day, { via: `${j.purpose ? `a party ${j.purpose}` : "a party of travellers"} from ${s?.name ?? "away"} (journey ${j.id})`, origin: o.origin, from: o.id }, 1);
  }
}

/** New outbreaks, rarely, from what makes them. */
function starts(realm: Realm, st: EpidemicState, day: number): void {
  const season = seasonOf(day);
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (s.abandoned || s.way || s.population < 30 || s.nomadic) continue;
    const dirt = 1 + 2 * squalorOf(s);
    const crowd = Math.max(0.5, Math.min(2, crowding(s)));
    const pick = (d: Disease, yearly: number, via: string): boolean => {
      if (unitFor(realm.seed, "outbreak", s.id, d.id, day) >= dailyChance(Math.min(0.5, yearly))) return false;
      return seedOutbreak(realm, s.id, d.id, day, { via }) !== null;
    };
    const big = s.kind === "town" || s.kind === "city" || s.kind === "capital";
    // Rats in the granaries of a crowded town in summer.
    if (big && season === "summer" && pick(diseaseOf("plague"), START_YEARLY() * 2 * crowd * dirt, `rats in the granaries of ${s.name}`)) continue;
    // A famine weakens people: the plague follows hunger.
    if (s.food < FAMINE() && pick(diseaseOf("plague"), START_YEARLY() * 3 * dirt, `the hunger in ${s.name}`)) continue;
    // The flux in a besieged or warring place (foul water, the camps).
    if (atWar(realm, s) && s.lastRaided !== undefined && day - s.lastRaided <= 3 && pick(diseaseOf("flux"), START_YEARLY() * 8 * dirt, `the siege of ${s.name}`)) continue;
    // The pox among the crowds of a big place.
    if (big && pick(diseaseOf("pox"), START_YEARLY() * crowd * dirt, `a pox among the crowds of ${s.name}`)) continue;
    // A caravan from far lands brings one in with its bales (N61): a trading place on a road, in the seasons the caravans run.
    if (big && s.roads.length > 0 && (season === "summer" || season === "autumn")) {
      const which = unitFor(realm.seed, "far-disease", s.id, day) < 0.5 ? "plague" : "pox";
      if (pick(diseaseOf(which), START_YEARLY() * (s.kind === "town" ? 2 : 3), `a caravan from far lands that came into ${s.name} with it`)) continue;
    }
    // The ague: endemic in dirty, crowded places, back each autumn.
    if (season === "autumn" && endemicStart(realm, s, crowd, day)) continue;
  }
  // A dungeon's delvers come up with something strange, and bring it to the place nearest (N61).
  for (const dg of Object.values(realm.dungeons).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const s = realm.settlements[dg.near];
    if (!s || s.abandoned || s.way || s.nomadic || s.population < 30 || dg.delves <= 0) continue;
    const yearly = START_YEARLY() * Math.min(3, 0.5 + dg.delves / 10);
    if (unitFor(realm.seed, "outbreak-dungeon", dg.id, day) >= dailyChance(Math.min(0.5, yearly))) continue;
    const which = unitFor(realm.seed, "dungeon-disease", dg.id, day) < 0.6 ? "plague" : "flux";
    seedOutbreak(realm, s.id, which, day, { via: `delvers who came up sick out of ${dg.name}` });
  }
}

/** The ague's autumn: each dirty, crowded place has some chance of its fever back, spread over the season's days. */
export const AGUE_BASE = knob("epidemic.ague_base", 0.12, [0, 1], "Each dirty, crowded place's chance of the ague's fever coming back in autumn.");
function endemicStart(realm: Realm, s: Settlement, crowd: number, day: number): boolean {
  const per = Math.min(0.85, (AGUE_BASE() + 0.7 * squalorOf(s)) * Math.min(1.4, crowd));
  const days = Math.max(1, Math.floor(config.daysPerYear / 4));
  if (unitFor(realm.seed, "ague", s.id, day) >= 1 - (1 - per) ** (1 / days)) return false;
  return seedOutbreak(realm, s.id, "ague", day, { via: `the autumn damp in ${s.name}` }, 3) !== null;
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
