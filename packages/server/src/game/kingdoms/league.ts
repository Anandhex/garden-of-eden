import { config } from "../../config.js";
import { sign, warOf } from "../realm/diplomacy.js";
import { travelDays } from "../realm/generate.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { kingdomsOf, peekKingdoms, type League } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Allied free places (N64): free places (no kingdom, no liege) that sit within a day's walk of each other and have held out a fortnight
 * swear mutual defence and band into a **league**. A league is not under one seat, but it stands together: a pact of mutual defence between
 * neighbours (renewed each year while they hold out), and when the league together has the people, coin and defenders of a kingdom, its
 * strongest place (the seat) can rise to be one with the others under it (kingdoms/day.ts `qualifies` and `foundKingdom`). A place taken or
 * left falls out of the league; a league of one is dissolved.
 */

/** Days a free place must have held out before it will bind itself to its neighbours. */
export const LEAGUE_AFTER = knob("kingdoms.league_after", 14, [0, 56], "Allied free places (N64): free places (no kingdom, no liege) that sit within a day's walk of each other and have held out a fortnight swear mutual defence and band into a **league**. A league is not under one seat, but it stands...", { int: true });
/** Years a league's pact runs before it must be sworn again. */
export const PACT_YEARS = knob("kingdoms.pact_years", 2, [0, 8], "Years a league's pact runs before it must be sworn again.", { int: true });

/** Free places that stand on their own: no crown, no liege, no war on them, and living. */
export function standsFree(realm: Realm, s: Settlement, day: number, after = 0): boolean {
  if (s.kingdom !== null || s.liege !== null || s.freeSince === undefined || day - s.freeSince < after) return false;
  if (s.abandoned || s.way || s.species || s.nomadic || s.fallen) return false;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  return !!lead?.alive;
}

export const leaguesOf = (realm: Realm): League[] => peekKingdoms(realm)?.leagues ?? [];

/** The league a place belongs to, if any, still standing. */
export const leagueOf = (realm: Realm, site: string): League | undefined => leaguesOf(realm).find((l) => !l.ended && l.members.includes(site));

/** A league's seat: its most populous member (then by id), the one that would be the kingdom's capital. */
export function leagueSeat(realm: Realm, l: League): Settlement | undefined {
  return l.members
    .map((m) => realm.settlements[m])
    .filter((s): s is Settlement => !!s)
    .sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0];
}

/** Weekly: places leave leagues they no longer stand in, new ones band, and the pacts are renewed. */
export function leaguesWeek(realm: Realm, day: number): void {
  const st = kingdomsOf(realm);
  const leagues = (st.leagues ??= []);
  // Those who've gone: taken, abandoned, under a crown or a liege, or at war are out of it (a place at war still stands with its allies).
  for (const l of leagues) {
    if (l.ended) continue;
    const gone = l.members.filter((m) => !(realm.settlements[m] && standsFree(realm, realm.settlements[m]!, day)));
    if (gone.length > 0) l.members = l.members.filter((m) => !gone.includes(m));
    if (l.members.length < 2) {
      l.ended = { day, how: "dissolved" };
      realmNews(realm, day, l.members[0] ?? null, "politics", `${l.name} has broken up: too few of its free places still stand.`, 4, []);
      l.members = [];
      tally(realm, "leagues_dissolved");
    }
  }
  const free = Object.values(realm.settlements)
    .filter((s) => standsFree(realm, s, day, LEAGUE_AFTER()))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  if (free.length < 2) return;
  // Places within a day's walk of each other, joined into groups.
  const near = new Map<string, string[]>();
  for (let i = 0; i < free.length; i++)
    for (let j = i + 1; j < free.length; j++) {
      const a = free[i]!;
      const b = free[j]!;
      if (travelDays(realm, a.id, b.id) > 1 || warOf(realm, `s:${a.id}`) || warOf(realm, `s:${b.id}`)) continue;
      (near.get(a.id) ?? near.set(a.id, []).get(a.id)!).push(b.id);
      (near.get(b.id) ?? near.set(b.id, []).get(b.id)!).push(a.id);
    }
  const seen = new Set<string>();
  for (const s of free) {
    if (seen.has(s.id) || !near.has(s.id)) continue;
    const group = [s.id];
    for (let i = 0; i < group.length; i++) for (const n of near.get(group[i]!) ?? []) if (!group.includes(n)) group.push(n);
    for (const g of group) seen.add(g);
    // Join a league one of them is already in (or make one).
    let league = group.map((g) => leagueOf(realm, g)).find((l) => l);
    if (!league) {
      const seat = group.map((g) => realm.settlements[g]!).sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0]!;
      st.leagueSeq = (st.leagueSeq ?? 0) + 1;
      league = { id: `league_${st.leagueSeq}`, name: `the league of ${seat.name}`, members: [], since: day };
      leagues.push(league);
      tally(realm, "leagues_formed");
      realmNews(realm, day, seat.id, "politics", `${group.map((g) => realm.settlements[g]!.name).join(", ").replace(/, ([^,]*)$/, " and $1")} stand free and close: they have sworn to defend one another, as ${league.name}.`, 6, group.map((g) => realm.settlements[g]!.name));
    }
    for (const g of group) {
      if (league.members.includes(g)) continue;
      league.members.push(g);
      if (league.since !== day) realmNews(realm, day, g, "politics", `${realm.settlements[g]!.name} has joined ${league.name}.`, 4, [realm.settlements[g]!.name]);
    }
  }
  // The pacts: each member with the neighbours of its league within a day's walk (renewed while it lasts).
  for (const l of leagues) {
    if (l.ended) continue;
    for (const a of l.members) for (const b of near.get(a) ?? []) if (a < b && l.members.includes(b)) sign(realm, "mutual_defense", `s:${a}`, `s:${b}`, day, PACT_YEARS() * config.daysPerYear, `free places of ${l.name}`);
  }
}
