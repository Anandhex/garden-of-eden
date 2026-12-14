import { config } from "../../config.js";
import { isBand } from "../wild/bands.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { sink, balanceOf } from "../realm/ledger.js";
import { openWanted } from "../gangs/day.js";
import type { WeekCtx } from "./ctx.js";
import { clamp, count, JUS, justicePart, note, peekJustice, r2, roadId } from "./state.js";

/**
 * R7 road safety that moves (N100). Each road has a danger, worked out weekly by the place at its first end (the road's `a`, so one place
 * writes it): the wild's bands near either end (N79), outlaw camps by it (G8), a raid on either end of late, a wanted gang leader who ran
 * down it (N88); a patrol on it takes much of that away. The danger follows the trouble: it rises fast and falls back slowly. Where it runs
 * high and the place can pay, the lord sends a patrol (a week's wages from the treasury, sunk); where it is deadly, travellers shun it: the
 * market and caravan trips go round (`shunnedRoads`), and the road stands empty. Shown: patrols riding the road, a gibbet at the
 * crossroads, and a road with nobody on it.
 */
export function roadsWeek(c: WeekCtx): void {
  const { realm, s, day } = c;
  const st = justicePart(realm);
  const bandsBy = (site: string) => Object.values(realm.packs).filter((p) => isBand(p) && p.count >= 2 && (p.near === site || p.foe === site)).length;
  const wanted = openWanted(c.store);
  for (const to of [...s.roads].sort()) {
    if (to <= s.id) continue;
    const t = realm.settlements[to];
    if (!t || t.way) continue;
    const id = roadId(s.id, to);
    const rd = (st.roads[id] ??= { danger: 0, week: 0 });
    const camps = Object.values(st.outlaws).filter((o) => !o.fate && o.road === id).length;
    const raided = [s, t].some((x) => x.lastRaided !== undefined && day - x.lastRaided <= 14);
    const ran = wanted.some((w) => w.data.fled > 0 && (w.data.at === s.id || w.data.at === to) && w.data.lastFled !== undefined && day - w.data.lastFled <= 28);
    const patrolled = rd.patrol !== undefined && rd.patrol >= day;
    const now = clamp(0.2 * Math.min(3, bandsBy(s.id) + bandsBy(to)) + 0.3 * Math.min(2, camps) + (raided ? 0.2 : 0) + (ran ? 0.1 : 0) - (patrolled ? 0.4 : 0));
    const was = rd.danger;
    rd.danger = r2(now > was ? 0.4 * was + 0.6 * now : 0.8 * was + 0.2 * now);
    rd.week = day;
    if (rd.gibbet !== undefined && rd.gibbet < day) delete rd.gibbet;
    // A patrol, where the place can pay for it.
    if (rd.danger >= JUS.patrolAt() && !patrolled && balanceOf(realm, `s:${s.id}`) >= JUS.patrolCost() * 4) {
      const paid = sink(realm, `s:${s.id}`, JUS.patrolCost(), `a patrol on the road to ${t.name}`, undefined, day);
      if (paid > 0) {
        rd.patrol = day + 7;
        const lead = c.adults.find((r) => r.job === "guard");
        if (lead) c.evt("road-patrol", lead.id, `patrol:${id}:${day}`, `${lead.name} rode out with a patrol on the road from ${s.name} to ${t.name}`, 1, { why: `danger ${rd.danger}` });
        count(realm, "patrols");
      }
    }
    if (was < JUS.deadlyAt() && rd.danger >= JUS.deadlyAt()) {
      realmNews(realm, day, s.id, "road", `Travellers shun the road from ${s.name} to ${t.name}: it is too dangerous.`, 2, [s.name, t.name]);
      count(realm, "roads-deadly");
      note(realm, day, s.id, `the road to ${t.name} is deadly (${rd.danger})`);
    }
  }
}

/** The roads travellers shun (R7), added to those a place does not know of: market and caravan trips go round them. */
export function shunnedRoads(realm: Realm, known: ReadonlySet<string> | undefined): ReadonlySet<string> | undefined {
  const st = config.society.justice ? peekJustice(realm) : undefined;
  if (!st) return known;
  const deadly = Object.entries(st.roads)
    .filter(([, r]) => r.danger >= JUS.deadlyAt())
    .map(([id]) => id);
  if (deadly.length === 0) return known;
  return new Set([...(known ?? []), ...deadly]);
}

/** The roads out of a place as the view shows them: the most dangerous, a patrol, a gibbet. */
export function roadsFrom(realm: Realm, site: string): Array<{ to: string; danger: number; patrol: boolean; gibbet: boolean }> {
  const st = peekJustice(realm);
  const s = realm.settlements[site];
  if (!st || !s) return [];
  const day = realm.day;
  return s.roads
    .map((to) => ({ to, r: st.roads[roadId(site, to)] }))
    .filter((x): x is { to: string; r: NonNullable<typeof x.r> } => !!x.r)
    .map(({ to, r }) => ({ to, danger: r.danger, patrol: r.patrol !== undefined && r.patrol >= day, gibbet: r.gibbet !== undefined && r.gibbet >= day }))
    .sort((a, b) => b.danger - a.danger || (a.to < b.to ? -1 : 1));
}
