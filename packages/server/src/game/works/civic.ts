import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import { KIND_SCALE } from "../realm/economy.js";
import { addDeed } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { bodiesOf, sitting } from "../rule/council.js";
import { MARKET_EVERY, marketOffsetOf } from "../events-calendar.js";
import { buildOf, builtOf, has, logBuilt, logRealm, peekBuilt, type Site } from "./built.js";
import { kindCost, sitesAt, startSite, type SiteOpts } from "./sites.js";

/**
 * Charters, votes, beacons and drill (N96 B6, B10, W7, W9).
 *
 * - B6: a village with a market or a good trade asks its lord for a market charter, for a fee; granted, its market day (the place's
 *   weekday) fills the square. A big chartered town asks once a year for a fair, held on a day of its year.
 * - B10: where a council sits (N75), its members vote on a town hall and then a bell tower; a fine one is a town's pride, and a
 *   neighbour's bell stirs a council to build its own. The bell rings on market days.
 * - W7: a raid lights the beacons: from the raided place along the roads, through every place with a watchtower, warning each (a better
 *   defence for three days) faster than a rider.
 * - W9: a place with archery butts drills its militia each week, and fights better for it; without, the skill fades.
 */

/** The places whose council sits (a council kingdom's capital, a free city). */
export function councilSites(realm: Realm): Set<string> {
  return new Set(bodiesOf(realm).map((b) => b.site));
}

/** Does a market meet here (by charter, or in its own market place)? */
export const hasMarket = (s: Settlement): boolean => peekBuilt(s)?.charter !== undefined || (s.buildings.market ?? 0) > 0;

/** Is it this place's market day: the one the sellers walk to, the gossips wait for and the stalls go up for (N122: once there were two). */
export function marketDay(s: Settlement, day: number): boolean {
  return hasMarket(s) && (day + marketOffsetOf(s.id)) % MARKET_EVERY() === 0;
}

/** Is it this place's fair day (a day of its year). */
export function fairDay(realm: Realm, s: Settlement, day: number): boolean {
  if (peekBuilt(s)?.charter?.fair === undefined) return false;
  return day % config.daysPerYear === Math.floor(unitFor(realm.seed, "fair-day", s.id) * config.daysPerYear);
}

/** B6: a place's week of its market: asking for a charter, market day and fair. */
export function charterWeek(realm: Realm, s: Settlement, day: number, store?: WorldStore): void {
  if (s.nomadic || s.way || s.species || s.kind === "hamlet") return;
  if (!peekBuilt(s)?.charter && (s.buildings.market ?? 0) < 1 && s.prosperity < 50) return;
  const b = builtOf(s);
  const year = config.daysPerYear;
  if (!b.charter) {
    if (b.asked !== undefined && day - b.asked < year) return;
    b.asked = day;
    const liege = s.liege ? realm.settlements[s.liege] : undefined;
    const lord = liege?.leader ? realm.figures[liege.leader] : undefined;
    // A free place (no liege) charters itself.
    const yes = !liege || unitFor(realm.seed, "charter", s.id, day) < 0.5 + (0.3 * (s.prosperity - 50)) / 50;
    if (!yes) {
      realmNews(realm, day, s.id, "building", `${liege!.name} has refused ${s.name} a market charter, this year.`, 1, [s.name, liege!.name]);
      return;
    }
    const fee = Math.round(20 * KIND_SCALE[s.kind]);
    if (liege) transfer(realm, `s:${s.id}`, `s:${liege.id}`, fee, `the fee for a market charter`, undefined, day);
    b.charter = { day, from: liege?.id ?? s.id };
    tally(realm, "charters");
    logBuilt(b, day, `granted a market charter${liege ? ` by ${liege.name}` : ""}`);
    if (lord && store && s.leader) recordLifeEvent(realm, store, { kind: "charter", actor: lord.id, target: s.leader, site: s.id, day, key: `charter:${s.id}`, details: `${lord.name} granted ${s.name} a market charter`, importance: 3 });
    realmNews(realm, day, s.id, "building", `${s.name} has been granted a market charter${liege ? ` by ${liege.name}` : ""}: on its market day the stalls will fill the square, and people come in from round about.`, 3, [s.name, ...(liege ? [liege.name] : [])], { why: "its trade has grown" });
    return;
  }
  // A big chartered town asks for a yearly fair.
  if (b.charter.fair === undefined && s.kind !== "village" && s.prosperity >= 60 && (b.asked === undefined || day - b.asked >= year)) {
    b.asked = day;
    if (unitFor(realm.seed, "fair", s.id, day) < 0.4) {
      b.charter.fair = day;
      tally(realm, "fairs_granted");
      realmNews(realm, day, s.id, "building", `${s.name} has won the right to hold a yearly fair.`, 3, [s.name]);
    }
  }
  // The week's market lifts how the place lives a little; a fair day more so, with news.
  if (hasMarket(s)) s.prosperity = Math.min(100, s.prosperity + 0.5);
}

/** The fair, on its day (any day of the week). */
export function fairsToday(realm: Realm, day: number): void {
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned || !fairDay(realm, s, day)) continue;
    s.prosperity = Math.min(100, s.prosperity + 2);
    tally(realm, "fairs_held");
    realmNews(realm, day, s.id, "building", `The yearly fair is held at ${s.name}: traders and folk from all round crowd its streets.`, 2, [s.name]);
  }
}

/** B10: a council's week: a vote on a hall, then a bell tower. */
export function councilWeek(realm: Realm, s: Settlement, day: number, councils: Set<string>, opts: SiteOpts): void {
  if (!config.society.projects || !councils.has(s.id)) return;
  const b = builtOf(s);
  if (sitesAt(realm, s.id).some((x) => x.kind === "hall" || x.kind === "bell")) return;
  if (b.voted !== undefined && day - b.voted < config.daysPerYear / 2) return;
  const kind = !has(s, "hall") ? "hall" : !has(s, "bell") ? "bell" : null;
  if (!kind) return;
  // A neighbour's bell stirs envy.
  const envy = s.roads.some((n) => {
    const o = realm.settlements[n];
    return !!o && has(o, "bell");
  });
  if (kind === "hall" ? s.prosperity < 45 : s.prosperity < 55 && !envy) return;
  const body = bodiesOf(realm).find((x) => x.site === s.id);
  const seats = body ? sitting(realm, body.h) : [];
  const n = Math.max(3, seats.length);
  const lean = 0.35 + s.prosperity / 200 + (envy ? 0.15 : 0);
  let yes = 0;
  for (let i = 0; i < n; i++) if (unitFor(realm.seed, "civic-vote", s.id, day, seats[i]?.id ?? i) < lean) yes++;
  b.voted = day;
  tally(realm, "civic_votes");
  const what = kind === "hall" ? "a town hall" : "a bell tower";
  if (yes * 2 <= n) {
    realmNews(realm, day, s.id, "politics", `The council of ${s.name} voted down ${what}, ${yes} to ${n - yes}: too dear, the burghers said.`, 2, [s.name]);
    return;
  }
  const cost = kindCost(realm, s, kind);
  const x = startSite(realm, s, day, { kind, by: { ref: `s:${s.id}`, name: `the council of ${s.name}`, kind: "council" }, why: `by a vote of ${yes} to ${n - yes}${envy && kind === "bell" ? ", not to be outdone by its neighbours" : ""}`, cost }, opts);
  if (x) realmNews(realm, day, s.id, "politics", `The council of ${s.name} voted ${yes} to ${n - yes} to build ${what}.`, 2, [s.name]);
}

/** A hall or bell tower done: the town's pride. */
export function finishCivic(realm: Realm, s: Settlement, x: Site, day: number): void {
  const b = builtOf(s);
  (b.things ??= {})[x.kind as "hall" | "bell"] = day;
  b.pride = (b.pride ?? 0) + 1;
  tally(realm, "civic_built");
  const speaker = s.leader ? realm.figures[s.leader] : undefined;
  if (speaker) addDeed(speaker, `saw the ${x.kind === "hall" ? "town hall" : "bell tower"} of ${s.name} built`);
  realmNews(realm, day, s.id, "building", x.kind === "hall" ? `The new town hall of ${s.name} is finished: the burghers are proud of it.` : `The bell tower of ${s.name} is finished, and its bell rings out on market days, heard in the villages round about.`, 3, [s.name], { why: x.why });
}

/** W7: a raid yesterday or today lights the beacons from the raided place, along the roads, through places with a watchtower. */
export function beaconsDay(realm: Realm, day: number): void {
  if (!config.society.projects) return;
  const st = buildOf(realm);
  for (const s of Object.values(realm.settlements).sort((a, c) => (a.id < c.id ? -1 : 1))) {
    if (s.abandoned || s.lastRaided === undefined || s.lastRaided < day - 1 || st.beacons[s.id] === s.lastRaided) continue;
    st.beacons[s.id] = s.lastRaided;
    // From the raided place: its own tower first, then on to neighbours that have one, up to four hops.
    const lit: Settlement[] = [];
    const seen = new Set([s.id]);
    let edge = has(s, "tower") ? [s] : [];
    if (edge.length > 0) lit.push(s);
    for (let hop = 0; hop < 4 && edge.length > 0; hop++) {
      const next: Settlement[] = [];
      for (const e of edge) {
        for (const n of e.roads) {
          const o = realm.settlements[n];
          if (!o || seen.has(n) || o.abandoned) continue;
          seen.add(n);
          const ob = builtOf(o);
          ob.warned = day;
          if (has(o, "tower")) {
            next.push(o);
            lit.push(o);
          }
        }
      }
      edge = next;
    }
    if (lit.length < 2) continue;
    for (const o of lit) builtOf(o).lit = day;
    tally(realm, "beacons_lit", lit.length);
    logRealm(st, day, `beacons lit from ${lit[0]!.name} to ${lit.at(-1)!.name}`);
    realmNews(realm, day, s.id, "war", `Beacons were lit one after another across the hills from ${lit[0]!.name} to ${lit.at(-1)!.name}, carrying word of the raid faster than any rider.`, 3, lit.slice(0, 4).map((x) => x.name), { why: `${s.name} was raided` });
  }
}

/** W9: the week's practice on the green. */
export function drillWeek(realm: Realm, s: Settlement, day: number): void {
  const b = peekBuilt(s);
  if (!b) return;
  if (b.things?.butts !== undefined) {
    const was = b.drill ?? 0;
    b.drill = Math.round(Math.min(1, was + 0.05) * 100) / 100;
    b.drilled = day;
    if (was < 0.5 && b.drill >= 0.5) realmNews(realm, day, s.id, "building", `The militia of ${s.name} has grown handy with the bow from its practice at the butts.`, 1, [s.name]);
  } else if (b.drill) b.drill = Math.max(0, Math.round((b.drill - 0.02) * 100) / 100);
  // Bathhouse and drains keep the place cleaner (B5).
  if (b.things?.bath !== undefined || b.things?.drain !== undefined) s.care = Math.min(100, (s.care ?? 65) + 0.3 * ((b.things.bath !== undefined ? 1 : 0) + (b.things.drain !== undefined ? 1 : 0)));
}
