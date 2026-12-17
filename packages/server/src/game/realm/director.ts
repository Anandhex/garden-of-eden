import { broken } from "../../balance/break.js";
import { putUp, sink, transfer } from "./ledger.js";
import { config } from "../../config.js";
import { canHost, hostTournament } from "../leisure/events.js";
import { plural } from "./names.js";
import { z } from "zod";
import { structured } from "../../director/structured.js";
import type { LLMProvider } from "../../llm/provider.js";
import type { Rng } from "../dice.js";
import { tierIndex, type Tier } from "../life.js";
import { atWar } from "./economy.js";
import { addRenown, figurePower, residents, titled } from "./figures.js";
import { foundFaction } from "./factions.js";
import { atPeace, partiesOf, sign, treatiesBetween, warOf } from "./diplomacy.js";
import { neighbours, travelDays } from "./generate.js";
import { logPush, realmNews, tally } from "./log.js";
import { gangSide, settlementSide } from "./military.js";
import type { DirectorPush, Figure, Realm, Settlement } from "./types.js";
import { sendArrival } from "./arrivals.js";
import { fromCrowd } from "./crowd.js";
import { charterFailedLately, merge } from "../office/charter.js";
import { memberCount } from "../office/members.js";
import { policyAt } from "./policy.js";
import { dayLog } from "./directorDay.js";
import { faithPushes } from "../faith/life.js";
import { packsNear } from "./packIndex.js";
import { renewalCandidates } from "../wild/renew.js";
import { knob } from "../../catalog/tuning.js";

/**
 * An active director (N13.8). The nightly chronicle (N12) only reacts; this one
 * looks at what people need every morning and pushes something to happen: a
 * faction for the poor, the angry or the ambitious, a pact for the raided, a
 * trade road between friends, a caravan for the hungry, a bounty on beasts and
 * dungeons, a sword for hire in a war. Every push is a rule in code, with a
 * reason, logged; at most PUSHES_PER_DAY a day, the most pressing first.
 *
 * The model's part is words only: it may rename a faction code founded, with a
 * creed, through the invented-name check (nameFaction), else code's name stands.
 */
/**
 * N72: the director's budget grows with the people. Each kingdom (and the free places together) gets `1 + people / PEOPLE_PER_PUSH`
 * pushes a day, spent only on its own places, at most one push a place a day. With some 20,000 people that is 15 or so a day, not 3.
 */
export const PEOPLE_PER_PUSH = Number(process.env.DIRECTOR_PEOPLE_PER_PUSH) > 0 ? Number(process.env.DIRECTOR_PEOPLE_PER_PUSH) : 1500;
/** The old realm-wide count, kept as the floor a tiny realm still gets. */
export const PUSHES_PER_DAY = knob("realm.pushes_per_day", 3, [0, 12], "The old realm-wide count, kept as the floor a tiny realm still gets.", { int: true });
/**
 * Pushes that can start a fight (gangs, rebels, tribute, a sword sold to a war) keep realm-wide caps however big the realm: more pushes
 * must not mean more bloodshed (N56's lesson: a 4%-a-day grievance made every place rise and wars follow).
 */
export const HEAVY: ReadonlySet<string> = new Set(["found_gang", "found_rebels", "tribute", "service", "muster", "rivalry", "bless", "denounce", "excommunicate", "seize", "mediate", "holy_war"]);
/** Heavy pushes a kingdom gets a day (N72 decision 2). */
export const HEAVY_PER_KINGDOM = knob("realm.heavy_per_kingdom", 1, [0, 5], "Heavy pushes a kingdom gets a day (N72 decision 2).", { int: true });
export const HEAVY_PER_DAY = knob("realm.heavy_per_day", 2, [0, 8], "HEAVY_PER_DAY in game/realm/director.ts", { int: true });
/** Days before the director pushes the same thing at the same place again (N72 decision 4: by kind; the rest take `COOLDOWN_DAYS`). */
export const COOLDOWN_DAYS = knob("realm.cooldown_days", 10, [0, 40], "Days before the director pushes the same thing at the same place again (N72 decision 4: by kind; the rest take `COOLDOWN_DAYS`).", { int: true });
export const COOLDOWNS: Record<string, number> = { hire_hands: 12, caravan: 4, bounty: 8, treaty: 15, festival: 24, open_branch: 20, muster: 16, rivalry: 20, alms: 8, mission: 12, bless: 24, denounce: 30, excommunicate: 96, seize: 96, mediate: 24, holy_war: 240, renew_game: 12, closed_season: 12, renew_kind: 12, new_seam: 12, plant_wood: 12 };
const cooldownOf = (kind: string) => (kind.startsWith("found_") ? 2 * COOLDOWN_DAYS() : (COOLDOWNS[kind] ?? COOLDOWN_DAYS()));
/**
 * Most factions alive at once: past it, nobody founds a new one (splits still happen). N72: 36, was 24, which seed 1 sat at from its
 * first year, so no adventurers' or merchants' guild could be founded however great the need.
 */
export const MAX_FACTIONS = 36;
/** New outlaw bands (gangs, rebels) a day in the whole realm, at most; other foundings, one a day per kingdom. */
export const FOUNDINGS_PER_DAY = knob("realm.foundings_per_day", 1, [0, 5], "New outlaw bands (gangs, rebels) a day in the whole realm, at most; other foundings, one a day per kingdom.", { int: true });
/** N72 decision 3: a place with no news of note for days is pushed first: +0.5 a day after two quiet days, up to +4. */
export const QUIET_GRACE = knob("realm.quiet_grace", 2, [0, 8], "N72 decision 3: a place with no news of note for days is pushed first: +0.5 a day after two quiet days, up to +4.", { int: true });
export const QUIET_MAX = knob("realm.quiet_max", 4, [0, 16], "QUIET_MAX in game/realm/director.ts", { int: true });

export interface Candidate {
  kind: string;
  target: string;
  /** The place it is for (null for a crown's own pushes), and whose budget pays for it: a kingdom id, or "" for the free places. */
  place?: string | null;
  kingdom?: string;
  reason: string;
  /** How pressing, 0..10. */
  score: number;
  run: () => boolean;
}

/** A faction like this already has its seat or a hall within `days` of the place. */
function within(realm: Realm, id: string, days: number, pred: (f: Realm["factions"][string]) => boolean): boolean {
  return Object.values(realm.factions).some((f) => !f.dissolved && pred(f) && [f.seat, ...f.branches].some((b) => b !== null && travelDays(realm, b, id) <= days));
}

/** A few of the place's people follow a new gang or rebels: its townsfolk, by row where they are rows (realm/crowd.ts). */
function followers(realm: Realm, s: Settlement, factionId: string, rng: Rng, day: number, role: Figure["role"], n: number): void {
  const fac = realm.factions[factionId];
  if (!fac) return;
  for (let i = 0; i < n; i++) {
    const f = fromCrowd(realm, rng, { role, home: role === "bandit" ? null : s.id, tier: rng() < 0.7 ? "G" : "F", age: 17 + Math.floor(rng() * 25), faction: factionId, superior: fac.leader }, day, {
      site: s.id,
      jobs: role === "bandit" ? ["labourer", "carter", "miner", "hunter", "sellsword", "beggar"] : ["labourer", "farmer", "miner", "carter", "apprentice"],
      why: `followed ${fac.name}`,
      ref: `follow:${factionId}:${i}`,
    });
    if (!f) break;
    f.loyalty = Math.min(f.loyalty, 0.4);
    if (!fac.members.includes(f.id)) fac.members.push(f.id);
  }
}

/** Someone to found it: a resident who suits it, or one of the place's people stepping forward (null: nobody can). */
function founderFor(realm: Realm, s: Settlement, rng: Rng, day: number, pick: (f: Figure) => number, role: Figure["role"], jobs: readonly string[] = []): Figure | null {
  const options = residents(realm, s.id).filter((f) => !f.talks && s.leader !== f.id && !["ruler", "lord"].includes(f.role));
  options.sort((a, b) => pick(b) - pick(a));
  const best = options[0];
  if (best && pick(best) > 0.5) return best;
  const f = fromCrowd(realm, rng, { role, home: s.id, tier: "F", age: 22 + Math.floor(rng() * 20) }, day, { site: s.id, jobs, why: `stepped forward in ${s.name}`, ref: `found:${role}` });
  if (f) f.ambition = Math.max(f.ambition, 0.7);
  return f;
}

/** Members a new adventurers' guild starts with besides its master (N72: was 2; N73's rosters fill it out over its first season). */
export const GUILD_FOUNDERS = knob("realm.guild_founders", 5, [0, 20], "Members a new adventurers' guild starts with besides its master (N72: was 2; N73's rosters fill it out over its first season).", { int: true });
/** Coin a hall costs a guild (as factionsDay's own openings). */
const HALL_COST = knob("realm.hall_cost", 800, [0, 3200], "Coin a hall costs a guild (as factionsDay's own openings).", { int: true });

/** The nearest town or city to a place, by road (its guild hall or market serves it). */
function nearestTown(realm: Realm, s: Settlement): Settlement | undefined {
  return Object.values(realm.settlements)
    .filter((x) => !x.abandoned && !x.fallen && (x.kind === "town" || x.kind === "city") && x.kingdom === s.kingdom)
    .map((x) => ({ x, d: travelDays(realm, s.id, x.id) }))
    .filter((o) => o.d <= 3)
    .sort((a, b) => a.d - b.d || a.x.id.localeCompare(b.x.id))[0]?.x;
}

/**
 * N72's new light pushes for a place, besides the old ones: a guild with coin opens a hall where its trade is wanted, and a quiet town's
 * lord puts on a tournament (N41). Each is a rule with a reason, like the rest.
 */
function pushesOf(realm: Realm, s: Settlement, day: number, _rng: Rng, out: Candidate[]): void {
  if (s.fallen || s.kind === "hamlet") return;
  // A guild opens a hall where its trade is wanted: adventurers near danger, merchants at a busy market.
  const danger = Object.values(realm.dungeons).some((d) => d.near === s.id && d.danger >= 50) || packsNear(realm, s.id).some((p) => p.count >= p.cap * 0.6);
  for (const fac of Object.values(realm.factions).sort((a, b) => a.id.localeCompare(b.id))) {
    if (fac.dissolved !== undefined || fac.charter || fac.kind !== "guild" || fac.branches.includes(s.id) || fac.seat === s.id || fac.wealth < HALL_COST() * 1.5) continue;
    const wanted = fac.trade === "adventurers" ? danger : fac.trade === "merchants" ? (s.buildings.market ?? 0) >= 1 && s.prosperity > 50 : false;
    if (!wanted || within(realm, s.id, 1, (f) => f.trade === fac.trade)) continue;
    if (![fac.seat, ...fac.branches].some((b) => b && travelDays(realm, b, s.id) <= 2)) continue;
    out.push({ kind: "open_branch", target: s.id, reason: fac.trade === "adventurers" ? `${s.name} has monsters at its door and ${fac.name} has coin` : `${s.name}'s market is busy and ${fac.name} has coin`, score: 3 + (fac.trade === "adventurers" ? 1 : 0), run: () => {
      if (fac.wealth < HALL_COST()) return false;
      fac.branches.push(s.id);
      s.buildings.guildhall = Math.max(1, s.buildings.guildhall ?? 0);
      sink(realm, `f:${fac.id}`, HALL_COST(), `a hall in ${s.name}`, undefined, day);
      tally(realm, "branches");
      realmNews(realm, day, s.id, "faction", `${fac.name[0]!.toUpperCase()}${fac.name.slice(1)} has opened a hall in ${s.name}.`, 3, [fac.name, s.name]);
      return true;
    } });
  }
  // Muster (heavy): after a raid, or while the crown cracks down on thieves, the captain calls up watchmen for the troubled streets
  // (roles/watch.ts `musterWatch` hires them in the place's own day, from its treasury).
  const raided = s.lastRaided !== undefined && day - s.lastRaided <= 4;
  const crackdown = policyAt(realm, s.id, "crackdown", day) === "on";
  if ((raided || crackdown) && s.treasury >= 120 && !(s.muster && s.muster.until >= day)) {
    out.push({ kind: "muster", target: s.id, reason: raided ? `${s.name} was raided and its streets are afraid` : `thieves have the run of ${s.name}'s streets`, score: 4 + (raided && day - s.lastRaided! <= 2 ? 2 : 0) + (crackdown ? 1 : 0), run: () => {
      const n = s.kind === "village" ? 2 : s.kind === "town" ? 3 : 4;
      s.muster = { from: day, until: day + 12, n, why: raided ? "the watch called up after the raid" : "the watch called up against the thieves" };
      tally(realm, "musters");
      realmNews(realm, day, s.id, "watch", `The captain of ${s.name}'s watch has called up ${n} watchmen for the ${raided ? "streets after the raid" : "streets the thieves work"}.`, 3, [s.name]);
      return true;
    } });
  }
  // Hire hands (light, N73): a trading guild with coin and a hall here takes on porters for a spell (roles/hire.ts `handsDay` does it
  // in the place's own day, from the coffer); with nobody to hire, the work goes short-handed.
  if (!(s.hands && s.hands.until >= day)) {
    const house = Object.values(realm.factions)
      .filter((f) => f.seat === s.id && f.dissolved === undefined && f.kind === "guild" && f.trade === "merchants" && f.wealth >= 150 && f.leader && realm.figures[f.leader]?.alive)
      .sort((x, y) => y.wealth - x.wealth || x.id.localeCompare(y.id))[0];
    if (house) {
      out.push({ kind: "hire_hands", target: s.id, reason: `${house.name} has coin and goods to move in ${s.name}`, score: 2 + Math.min(1.5, house.wealth / 600), run: () => {
        s.hands = { faction: house.id, from: day, until: day + 8, n: s.kind === "village" ? 1 : s.kind === "town" ? 2 : 3, why: "porters for the guild's goods" };
        tally(realm, "hands_wanted");
        return true;
      } });
    }
  }
  // Rivalry (heavy): two guilds of one trade seated within a day of each other undercut each other; when it has gone too far, the
  // stronger buys the weaker out (N69 `merge`), or they are left at daggers drawn.
  for (const a of Object.values(realm.factions).filter((f) => f.seat === s.id && f.dissolved === undefined && !f.charter && f.kind === "guild" && f.trade && f.trade !== "mages").sort((x, y) => x.id.localeCompare(y.id))) {
    const b = Object.values(realm.factions)
      .filter((f) => f.id > a.id && f.dissolved === undefined && !f.charter && f.kind === "guild" && f.trade === a.trade && f.seat && travelDays(realm, s.id, f.seat) <= 1 && (a.stances[f.id] ?? 0) > -90)
      .sort((x, y) => x.id.localeCompare(y.id))[0];
    if (!b) continue;
    out.push({ kind: "rivalry", target: `${a.id}~${b.id}`, place: s.id, reason: `${a.name} and ${b.name} fight over the same ${a.trade} trade`, score: 3 + Math.max(0, -(a.stances[b.id] ?? 0)) / 40, run: () => {
      a.stances[b.id] = Math.max(-100, (a.stances[b.id] ?? 0) - 25);
      b.stances[a.id] = Math.max(-100, (b.stances[a.id] ?? 0) - 25);
      for (const f of [a, b]) sink(realm, `f:${f.id}`, Math.floor(f.wealth * 0.04), `prices cut to win ${f.trade} trade from a rival`, undefined, day);
      tally(realm, "rivalries");
      const strength = (f: typeof a) => memberCount(realm, f) * 50 + f.wealth;
      const [big, small] = strength(a) >= strength(b) ? [a, b] : [b, a];
      if ((a.stances[b.id] ?? 0) <= -60 && strength(big) >= 2 * strength(small)) {
        merge(realm, small, big, day, `undercut by ${big.name} until it could not go on`);
        return true;
      }
      realmNews(realm, day, s.id, "faction", (a.stances[b.id] ?? 0) <= -60 ? `${cap(a.name)} and ${b.name} are at daggers drawn over the ${a.trade} trade.` : `${cap(a.name)} and ${b.name} are cutting their prices to win each other's custom.`, 3, [a.name, b.name]);
      return true;
    } });
  }
  // N74: alms, missions, and (heavy) blessings and denunciations.
  faithPushes(realm, s, day, out);
  // A quiet, well-off town: its lord puts on a tournament (people travel, meet, fight, court).
  if (config.leisure && canHost(realm, s, day) && s.prosperity >= 45 && quietDays(realm, s.id, day) >= 6) {
    out.push({ kind: "festival", target: s.id, reason: `${s.name} has been quiet and its coffers are full`, score: 2.5, run: () => hostTournament(realm, undefined, s.id, day, "to liven up a quiet season") !== null });
  }
}

/** Days since a place had news of note (importance 3 or more), from the realm's news (N72 decision 3). */
export function quietDays(realm: Realm, site: string, day: number): number {
  let last = -Infinity;
  for (const n of realm.news) if (n.at === site && n.importance >= 3 && n.day > last) last = n.day;
  return last === -Infinity ? 30 : day - last;
}

/** What a place's quiet adds to a push's score there. */
export const quietBonus = (days: number): number => Math.min(QUIET_MAX(), Math.max(0, (days - QUIET_GRACE()) * 0.5));

/** What each settlement needs, as pushes code could make. */
export function candidates(realm: Realm, day: number, rng: Rng): Candidate[] {
  const out: Candidate[] = [];
  const live = Object.values(realm.settlements).filter((s) => !s.abandoned);
  // No new band of a kind that is already two in five of the realm's factions (N22's factions-band: no outlaw, rebel or cult kind
  // above half; seed 1's ten years reached 52%).
  const standing = Object.values(realm.factions).filter((f) => f.dissolved === undefined);
  const roomFor = (kind: string) => standing.filter((f) => f.kind === kind).length < 0.4 * Math.max(5, standing.length);
  for (const s of live) {
    const first = out.length;
    pushesOf(realm, s, day, rng, out);
    // The desperate turn outlaw.
    if (s.prosperity < 30 && s.food < 30 && roomFor("gang") && !within(realm, s.id, 2, (f) => f.kind === "gang")) {
      out.push({ kind: "found_gang", target: s.id, reason: `${s.name} is poor and hungry`, score: 6 + (30 - s.food) / 10, run: () => {
        const f = founderFor(realm, s, rng, day, (x) => x.greed * x.bravery, "bandit chief", ["sellsword", "hunter", "labourer"]);
        if (!f) return false;
        const g = foundFaction(realm, rng, { kind: "gang", founder: f, seat: s.id, creed: "the roads owe us a living", why: `${s.name} is starving and nobody helps` }, day);
        f.home = null;
        followers(realm, s, g.id, rng, day, "bandit", 2 + Math.floor(rng() * 3));
        return true;
      } });
    }
    // Heavy taxes on a poor place breed rebels.
    if (s.liege && s.prosperity < 32 && (s.arrears > 0 || s.taxRate >= 0.15) && roomFor("rebels") && !within(realm, s.id, 1, (f) => f.kind === "rebels")) {
      out.push({ kind: "found_rebels", target: s.id, reason: `${s.name} can't bear its taxes`, score: 5 + s.arrears * 2 + (35 - s.prosperity) / 10, run: () => {
        const f = founderFor(realm, s, rng, day, (x) => x.ambition * (1 - x.loyalty), "rebel", ["labourer", "farmer", "miner"]);
        if (!f) return false;
        const r = foundFaction(realm, rng, { kind: "rebels", founder: f, seat: s.id, creed: "no more taxes for lords who give nothing back", why: `${s.name} is bled dry by taxes` }, day);
        followers(realm, s, r.id, rng, day, "rebel", 2 + Math.floor(rng() * 3));
        return true;
      } });
    }
    // Danger nearby and no adventurers to meet it.
    const danger = Object.values(realm.dungeons).some((d) => d.near === s.id && d.danger >= 60) || packsNear(realm, s.id).some((p) => p.count >= p.cap * 0.7);
    const advNear = within(realm, s.id, 2, (f) => f.trade === "adventurers");
    // N72: a village in danger counts too (its guild sits in the nearest town), and the worse the danger the likelier.
    const seatFor = s.kind === "town" || s.kind === "city" ? s : (s.kind === "village" || s.kind === "hamlet") && danger ? nearestTown(realm, s) : undefined;
    if (danger && !advNear && seatFor && !within(realm, seatFor.id, 1, (f) => f.trade === "adventurers") && !charterFailedLately(realm, seatFor.id, "adventurers", day)) {
      const worst = Math.max(0, ...Object.values(realm.dungeons).filter((d) => d.near === s.id).map((d) => d.danger), ...packsNear(realm, s.id).map((p) => (100 * p.count) / Math.max(1, p.cap)));
      const seat = seatFor;
      out.push({ kind: "found_guild", target: seat.id, reason: seat === s ? `monsters near ${s.name} and no adventurers within reach` : `monsters near ${s.name} and no adventurers within reach of it or ${seat.name}`, score: 4 + worst / 25, run: () => {
        const f = founderFor(realm, seat, rng, day, (x) => (x.role === "adventurer" || x.role === "hunter" ? 1 : 0) * (0.5 + x.bravery), "adventurer", ["adventurer", "hunter", "sellsword", "guard"]);
        if (!f) return false;
        f.role = "adventurer";
        foundFaction(realm, rng, { kind: "guild", trade: "adventurers", founder: f, seat: seat.id, creed: "the wilds made safe, for a price", why: `the beasts and the deep places near ${s.name} need dealing with` }, day);
        for (let i = 0; i < GUILD_FOUNDERS(); i++) {
          const a = fromCrowd(realm, rng, { role: "adventurer", home: seat.id, tier: (["G", "F", "E"] as Tier[])[Math.floor(rng() * 3)]!, age: 18 + Math.floor(rng() * 15), faction: f.faction!, superior: f.id }, day, { site: seat.id, jobs: ["adventurer", "hunter", "sellsword", "guard"], why: `joined ${realm.factions[f.faction!]!.name}`, ref: `guild:${f.faction}:${i}` });
          if (a && !realm.factions[f.faction!]!.members.includes(a.id)) realm.factions[f.faction!]!.members.push(a.id);
        }
        return true;
      } });
    }
    // Rich traders band together.
    if (s.prosperity > 62 && (s.buildings.market ?? 0) >= 2 && !within(realm, s.id, 2, (f) => f.trade === "merchants") && !charterFailedLately(realm, s.id, "merchants", day)) {
      out.push({ kind: "found_guild", target: s.id, reason: `${s.name}'s market is thriving`, score: 3, run: () => {
        const f = founderFor(realm, s, rng, day, (x) => (x.role === "merchant" ? 1 : 0) + x.greed * 0.3, "merchant", ["merchant", "stallholder", "carter"]);
        if (!f) return false;
        foundFaction(realm, rng, { kind: "guild", trade: "merchants", founder: f, seat: s.id, creed: "fair scales and open roads", why: `${s.name}'s traders want a say` }, day);
        return true;
      } });
    }
    // Hungry villages band together to share seed and grain.
    if ((s.kind === "village" || s.kind === "hamlet") && s.food < 30 && !within(realm, s.id, 2, (f) => f.trade === "farmers") && !charterFailedLately(realm, s.id, "farmers", day)) {
      out.push({ kind: "found_association", target: s.id, reason: `${s.name}'s granary is nearly empty`, score: 3 + (30 - s.food) / 10, run: () => {
        const f = founderFor(realm, s, rng, day, (x) => (x.role === "farmer" ? 1 : 0) + (1 - x.greed) * 0.3, "farmer", ["farmer"]);
        if (!f) return false;
        foundFaction(realm, rng, { kind: "association", trade: "farmers", founder: f, seat: s.id, creed: "no one goes hungry while a neighbour has grain", why: `the fields of ${s.name} failed` }, day);
        return true;
      } });
    }
    // Raided and alone: look for an ally.
    if (s.lastRaided !== undefined && day - s.lastRaided <= 5 && treatiesBetween(realm, partiesOf(realm, s), Object.values(realm.settlements).map((x) => `s:${x.id}` as const), day, ["mutual_defense"]).length === 0) {
      const ally = neighbours(realm, s.id).filter((n) => n.kingdom === s.kingdom && n.id !== s.liege).sort((a, b) => settlementSide(realm, b).strength - settlementSide(realm, a).strength)[0];
      if (ally) out.push({ kind: "treaty", target: s.id, reason: `${s.name} was raided and wants friends`, score: 6, run: () => (sign(realm, "mutual_defense", `s:${s.id}`, `s:${ally.id}`, day, 40, `after the raid on ${s.name}`), true) });
    }
    // Hungry: a caravan from a neighbour with grain to spare.
    if (s.food < 20 && !broken("no-famine-relief")) {
      const giver = neighbours(realm, s.id).filter((n) => n.food > 60 && !atPeaceBroken(realm, n, s, day)).sort((a, b) => b.food - a.food)[0];
      if (giver) out.push({ kind: "caravan", target: s.id, reason: `${s.name} is starving and ${giver.name} has grain`, score: 7, run: () => {
        transfer(realm, `s:${s.id}`, `s:${giver.id}`, Math.round(s.population * 1.5), "grain caravan", undefined, day);
        s.food = Math.min(100, s.food + 20);
        giver.food -= 10;
        tally(realm, "caravans");
        sendArrival(realm, s.id, { day, kind: "caravan", count: 1, by: giver.name });
        realmNews(realm, day, s.id, "caravan", `A grain caravan from ${giver.name} reached hungry ${s.name}.`, 4, [giver.name, s.name]);
        return true;
      } });
    }
    // Beasts or a dungeon too full: whoever can pay puts up a bounty.
    // N72: a place that has been quiet a while puts one up sooner (work for its adventurers).
    const restless = quietDays(realm, s.id, day) >= 4;
    for (const p of packsNear(realm, s.id).filter((x) => x.count >= x.cap * (restless ? 0.5 : 0.7) && x.bounty === 0)) {
      out.push({ kind: "bounty", target: p.id, reason: `the ${plural(p.species)} near ${s.name} are too many`, score: 4 + p.count / p.cap, run: () => {
        if (Math.min(Math.round(s.treasury * 0.2), 400) < 40) return false;
        const amount = putUp(realm, `s:${s.id}`, Math.min(Math.round(s.treasury * 0.2), 400), `pack ${p.id}`, day);
        p.bounty += amount;
        realmNews(realm, day, s.id, "bounty", `${s.name} has put a bounty of ${Math.round(amount / 100)} gold on the ${plural(p.species)} in its woods.`, 4, [s.name]);
        return true;
      } });
    }
    for (const d of Object.values(realm.dungeons).filter((x) => x.near === s.id && x.danger >= (restless ? 55 : 70) && x.bounty === 0)) {
      out.push({ kind: "bounty", target: d.id, reason: `${d.name} near ${s.name} is filling up`, score: 4 + d.danger / 30, run: () => {
        if (Math.min(Math.round(s.treasury * 0.25), 600) < 40) return false;
        const amount = putUp(realm, `s:${s.id}`, Math.min(Math.round(s.treasury * 0.25), 600), `dungeon ${d.id}`, day);
        d.bounty += amount;
        realmNews(realm, day, s.id, "bounty", `${s.name} will pay ${Math.round(amount / 100)} gold to whoever clears ${d.name}.`, 4, [s.name, d.name]);
        return true;
      } });
    }
    // A gang leans on a weak village: pay us and we'll leave you be.
    const gangs = Object.values(realm.factions).filter((f) => !f.dissolved && f.kind === "gang" && f.seat && (f.seat === s.id || neighbours(realm, f.seat).some((n) => n.id === s.id)));
    for (const g of gangs) {
      if (atPeace(realm, [`f:${g.id}`], partiesOf(realm, s), day) || s.kind === "capital" || s.kind === "city") continue;
      const gs = gangSide(realm, g.id).strength;
      if (gs < settlementSide(realm, s).strength * 2) continue;
      out.push({ kind: "tribute", target: s.id, reason: `${g.name} is stronger than ${s.name}'s watch`, score: 3, run: () => (sign(realm, "tribute", `s:${s.id}`, `f:${g.id}`, day, 30, `protection from ${g.name}`, Math.max(10, Math.round(s.treasury * 0.03))), true) });
    }
    for (let i = first; i < out.length; i++) Object.assign(out[i]!, { place: s.id, kingdom: s.kingdom ?? "" });
  }
  // Friends across a border trade.
  for (const a of Object.values(realm.kingdoms)) {
    for (const b of Object.values(realm.kingdoms)) {
      if (a.id >= b.id || (a.opinion[b.id] ?? 0) < 15 || treatiesBetween(realm, [`k:${a.id}`], [`k:${b.id}`], day, ["trade"]).length > 0 || warOf(realm, `k:${a.id}`)?.war.defenders.includes(`k:${b.id}`)) continue;
      out.push({ kind: "treaty", target: a.id, place: null, kingdom: a.id, reason: `${a.name} and ${b.name} are on good terms`, score: 3, run: () => (sign(realm, "trade", `k:${a.id}`, `k:${b.id}`, day, 60, "good terms between their crowns"), true) });
    }
  }
  // A kingdom at war hires the strongest free swords.
  for (const k of Object.values(realm.kingdoms)) {
    if (!warOf(realm, `k:${k.id}`)) continue;
    const swords = Object.values(realm.figures)
      .filter((f) => f.alive && !f.talks && ["adventurer", "captain", "hunter"].includes(f.role) && f.faction !== k.crown && tierIndex(f.life.tier as Tier) >= 2 && realm.settlements[f.home ?? ""]?.kingdom === k.id)
      .filter((f) => !realm.treaties.some((t) => t.kind === "service" && t.a === `p:${f.id}` && !t.broken && t.until >= day))
      .sort((a, b) => figurePower(b) - figurePower(a));
    const f = swords[0];
    if (f) out.push({ kind: "service", target: f.id, place: null, kingdom: k.id, reason: `${k.name} needs fighters`, score: 6, run: () => (sign(realm, "service", `p:${f.id}`, `k:${k.id}`, day, 30, `${titled(f)} sells their sword to the crown`, 80), addRenown(f, 3), true) });
  }
  // When the wild runs low, renew it (N79 decision 24).
  out.push(...renewalCandidates(realm, day));
  return out;
}

/** Raided by them, or at war: no caravans. */
function atPeaceBroken(realm: Realm, a: Settlement, b: Settlement, day: number): boolean {
  return (a.kingdom !== b.kingdom && (atWar(realm, a) || atWar(realm, b))) || (a.lastRaided === day && b.lastRaided === day);
}

/** A kingdom's pushes a day (N72 decision 1): one, and one more for each `PEOPLE_PER_PUSH` of its people. "" is the free places together. */
export function budgetOf(realm: Realm, kingdom: string): number {
  const people = Object.values(realm.settlements).filter((s) => !s.abandoned && (s.kingdom ?? "") === kingdom).reduce((t, s) => t + s.population, 0);
  return people > 0 ? 1 + Math.floor(people / PEOPLE_PER_PUSH) : 0;
}

/**
 * The director's morning (N72): each kingdom spends its own budget on its own places, the most pressing first, quiet places before busy
 * ones, some luck in which so the same pressure doesn't always win; one push a place a day; heavy pushes and outlaw foundings under
 * realm-wide caps. Returns what it did.
 */
export function directorDay(realm: Realm, day: number, rng: Rng): DirectorPush[] {
  // The morning opens the day's log for all three directors (N72 decision 8).
  const log = dayLog(realm, day);
  // The trades' own bodies (roles/customary.ts) are not the director's foundings: they don't fill its ceiling.
  let alive = Object.values(realm.factions).filter((f) => !f.dissolved && !f.custom).length;
  const quiet = new Map<string, number>();
  const quietOf = (site: string | null | undefined) => {
    if (!site) return 0;
    if (!quiet.has(site)) quiet.set(site, quietBonus(quietDays(realm, site, day)));
    return quiet.get(site)!;
  };
  const pool = candidates(realm, day, rng)
    .filter((c) => (realm.cooldowns[`${c.kind}:${c.target}`] ?? 0) <= day)
    .filter((c) => !c.kind.startsWith("found_") || alive < MAX_FACTIONS)
    .map((c) => ({ c, w: c.score + quietOf(c.place) + rng() * 3 }));
  pool.sort((a, b) => b.w - a.w);
  // Budgets: each kingdom's own, and a realm that small still gets the old three between them.
  const left = new Map<string, number>();
  for (const { c } of pool) if (!left.has(c.kingdom ?? "")) left.set(c.kingdom ?? "", budgetOf(realm, c.kingdom ?? ""));
  const total = [...left.values()].reduce((a, b) => a + b, 0);
  if (total < PUSHES_PER_DAY() && left.size > 0) for (const k of [...left.keys()].sort()) left.set(k, left.get(k)! + Math.ceil((PUSHES_PER_DAY() - total) / left.size));
  let heavy = 0;
  const heavyBy = new Map<string, number>();
  let outlaws = 0;
  const founded = new Set<string>();
  const done: DirectorPush[] = [];
  const touched = new Set<string>();
  for (const { c } of pool) {
    const k = c.kingdom ?? "";
    if ((left.get(k) ?? 0) <= 0) continue;
    if (touched.has(c.target) || (c.place && touched.has(`place:${c.place}`))) continue;
    const isHeavy = HEAVY.has(c.kind);
    if (isHeavy && (heavy >= HEAVY_PER_DAY() || (heavyBy.get(k) ?? 0) >= HEAVY_PER_KINGDOM())) continue;
    const outlaw = c.kind === "found_gang" || c.kind === "found_rebels";
    if (outlaw && outlaws >= FOUNDINGS_PER_DAY()) continue;
    if (c.kind.startsWith("found_") && !outlaw && (founded.has(k) || alive >= MAX_FACTIONS)) continue;
    touched.add(c.target);
    if (c.place) touched.add(`place:${c.place}`);
    left.set(k, left.get(k)! - 1);
    const nextBefore = realm.next;
    const ok = c.run();
    // News the push caused carries the push's reason (N17: the admin view shows why).
    for (const n of realm.news) if (!n.why && Number(n.id.slice(2)) >= nextBefore) n.why = c.reason;
    realm.cooldowns[`${c.kind}:${c.target}`] = day + cooldownOf(c.kind);
    if (isHeavy) {
      heavy += 1;
      heavyBy.set(k, (heavyBy.get(k) ?? 0) + 1);
    }
    if (ok && outlaw) outlaws += 1;
    if (ok && c.kind.startsWith("found_")) {
      alive += 1;
      if (!outlaw) founded.add(k);
    }
    const push = { day, kind: c.kind, target: c.target, reason: c.reason, ok };
    logPush(realm, push);
    log.pushes.push({ kind: c.kind, target: c.target, place: c.place ?? null, kingdom: c.kingdom ?? null, why: c.reason, ok });
    done.push(push);
    tally(realm, `push_${c.kind}`);
  }
  return done;
}

// ---- A place's needs, for the quest boards of its talkers (game/realm/needs.ts) ----

export type Need = "beasts" | "walls" | "food" | "dungeon" | "raiders" | "stronghold";

/**
 * What a place needs now, most pressing first. `opening`: a new game's first day, when the head wants something
 * done even if nothing is pressing yet (the pack near it, the dungeon past it).
 */
export function needsOf(realm: Realm, site: string, day: number, opts: { opening?: boolean } = {}): Array<{ need: Need; why: string }> {
  const s = realm.settlements[site];
  if (!s) return [];
  const out: Array<{ need: Need; why: string }> = [];
  const pack = packsNear(realm, site)[0];
  if (pack && (pack.count >= pack.cap * 0.6 || (opts.opening && pack.count >= 2))) out.push({ need: "beasts", why: `the ${plural(pack.species)} in the woods are ${pack.count >= pack.cap * 0.6 ? "breeding" : "troubling the flocks"} (${pack.count} of them)` });
  if (s.lastRaided !== undefined && day - s.lastRaided <= 6) out.push({ need: "raiders", why: `raiders hit ${s.name}` });
  if (s.project?.building === "walls" || s.works?.job?.kind === "stone" || s.works?.job?.kind === "palisade" || (s.lastRaided !== undefined && day - s.lastRaided <= 12 && (s.buildings.walls ?? 0) < 2)) out.push({ need: "walls", why: `${s.name} is putting up walls` });
  if (s.food < 35) out.push({ need: "food", why: `${s.name}'s stores are running low` });
  const d = Object.values(realm.dungeons).find((x) => x.near === site);
  if (d && (d.danger >= 70 || opts.opening)) out.push({ need: "dungeon", why: `${d.name} is ${d.danger >= 70 ? "filling up with things" : "close by, and nobody has cleared it"}` });
  // A stronghold a road away (N26I): the place wants it broken, and its people brought home.
  const hold = s.roads.map((id) => realm.settlements[id]).find((x) => x?.fallen?.to === "gang");
  if (hold) out.push({ need: "stronghold", why: `${realm.factions[hold.fallen!.id]?.name ?? "bandits"} hold ${hold.name}` });
  return out;
}

// ---- Words from the model (optional) ----

export const FactionWordsSchema = z.object({ name: z.string().min(4).max(50), creed: z.string().min(4).max(90) });

/**
 * The model names a faction code founded, and gives it a creed. Only words: the
 * name may use only names already in the realm (places, kingdoms, the founder),
 * plus ordinary words. Returns true if accepted; code's name stands otherwise.
 */
export async function nameFaction(llm: LLMProvider, realm: Realm, id: string): Promise<boolean> {
  const f = realm.factions[id];
  if (!f || f.named) return false;
  const founder = f.leader ? realm.figures[f.leader] : undefined;
  const seat = f.seat ? realm.settlements[f.seat] : undefined;
  const parent = f.parent ? realm.factions[f.parent] : undefined;
  const system = "You name factions in a small fantasy realm. Reply with a short name (2-6 words, starting with 'the') and a creed (one short line). Use only the place and person names you are given. No other proper names.";
  const prompt = [
    `A ${f.kind}${f.trade ? ` of ${f.trade}` : ""} was just founded${seat ? ` in ${seat.name}` : ""}${founder ? ` by ${founder.name}` : ""}.`,
    parent ? `It split off from ${parent.name}.` : null,
    `What they want: ${f.creed}.`,
    `Names you may use: ${allowedNames(realm, f.seat).join(", ")}.`,
  ]
    .filter(Boolean)
    .join("\n");
  const out = await structured(llm, FactionWordsSchema, { kind: "faction-name", system, prompt, maxTokens: 80, temperature: 0.8 });
  if (!out) return false;
  const name = out.name.trim().replace(/^The /, "the ");
  if (inventedWords(`${name} ${out.creed}`, allowedNames(realm, f.seat)).length > 0) return false;
  if (Object.values(realm.factions).some((o) => o !== f && o.name.toLowerCase() === name.toLowerCase())) return false;
  const old = f.name;
  f.name = name.startsWith("the ") ? name : `the ${name}`;
  f.creed = out.creed.replace(/\.$/, "");
  f.named = true;
  realmNews(realm, realm.day, f.seat, "faction", `${cap(old)} now call themselves ${f.name}: "${f.creed}".`, 3, [old, f.name]);
  return true;
}

/** Names the model may use: places near the seat, kingdoms, and living figures there. */
export function allowedNames(realm: Realm, seat: string | null): string[] {
  const s = seat ? realm.settlements[seat] : undefined;
  const places = s ? [s, ...neighbours(realm, s.id)].map((x) => x.name) : [];
  const people = s ? residents(realm, s.id).map((f) => f.name) : [];
  return [...new Set([...places, ...Object.values(realm.kingdoms).map((k) => k.name), ...people])];
}

/** Words a faction's name may use besides names the realm knows: ordinary words, not proper names. */
const ORDINARY = new Set(
  (
    "The Of And A An In For To Our We No All By With On At From " +
    "Free True New Old Last First United Common Commons Bold Brave Loyal Silent Quiet Hidden Golden Gold Silver Iron Steel Copper Bronze Brass " +
    "Red Black Grey Gray White Green Blue Scarlet Crimson Pale Dark Bright Broken Burning Rising Wild Deep High Low Long Lone " +
    "Brotherhood Sisterhood Company Guild League Hand Hands Fist Eye Heart Band Order Circle Fellowship Lodge Knights Wardens Watch Guard " +
    "Sons Daughters Children Folk People Crown Throne Blade Blades Sword Swords Shield Shields Spear Spears Axe Axes Bow Bows Arrow Arrows Banner Banners " +
    "Road Roads Wolves Wolf Crows Crow Ravens Raven Hawks Hawk Bear Bears Boar Stag Lion Lions Dogs Hounds Kings Hall Moot Society Bond Oath Sworn " +
    "Lantern Lanterns Torch Torches Light Lights Flame Flames Ember Embers Ash Ashes Oak Thorn Thorns River Stone Stones Rose Roses Dawn Dusk Night Storm Wind " +
    "Gate Gates Tower Wall Walls Bridge Coin Coins Purse Scales Scale Plough Ploughmen Grain Harvest Field Fields Mercy Hope Faith Truth Justice Honour Honor Glory Valour " +
    "Bone Bones Blood Fire Water Earth Sky Moon Sun Star Stars Shadow Shadows Riders Seekers Keepers Delvers Hunters Trackers Brothers Sisters Friends " +
    "Guardians Defenders Wanderers Pilgrims Merchants Traders Smiths Farmers Healers Hammer Hammers Anvil Unbowed Uprising Rebellion Revolt Pact Union Accord Covenant " +
    "Fang Fangs Claw Claws Teeth Tooth Mask Masks Cloak Cloaks Hood Hoods Rats Rat Foxes Fox Vipers Viper Serpents Serpent Spiders Spider Ditch Night Reformed"
  ).split(" "),
);

/** Capitalised words that aren't ordinary and aren't part of an allowed name. */
export function inventedWords(text: string, allowed: string[]): string[] {
  const ok = new Set(allowed.flatMap((n) => n.split(/[\s']+/)));
  return [...new Set((text.match(/\b[A-Z][a-z]+\b/g) ?? []).filter((w) => !ORDINARY.has(w) && !ok.has(w)))];
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
