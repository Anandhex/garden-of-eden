import { config } from "../../config.js";
import { packsNear } from "../realm/packIndex.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { bandsList, cellsNear } from "../wild/bands.js";
import { RAID } from "../wild/raids.js";
import { kindOf } from "../wild/roster.js";
import { peekWild } from "../wild/state.js";

/**
 * How threatened a place is today (N91 decision 2), 0..1, and the biggest reason: raiding bands of the wild within reach (by their size
 * against the place's people), a full pack by it, a raid on it in the last two seasons, a raid on a road neighbour in the last season, a
 * war its kingdom is in. The parts are put together as chances are (1 − the product of what each leaves).
 */
export interface Threat {
  level: number;
  why: string | null;
}

/** Bands' weight by place, made once a day. */
let bandMap: { realm: Realm; day: number; map: Map<string, { w: number; name: string }> } | null = null;

function bandWeights(realm: Realm, day: number): Map<string, { w: number; name: string }> {
  if (bandMap && bandMap.realm === realm && bandMap.day === day) return bandMap.map;
  const map = new Map<string, { w: number; name: string }>();
  const st = config.society.wild ? peekWild(realm) : undefined;
  if (st) {
    for (const p of bandsList(realm).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (p.count <= 0 || !p.cell) continue;
      const k = p.kind ? kindOf(p.kind) : undefined;
      if (!k || !(k.raids || k.group === "monster" || k.group === "undead")) continue;
      const here = st.cells[p.cell];
      if (!here) continue;
      // Warbands and the dead are feared for what they are; beasts for their hunger.
      const mood = (k.group === "monster" || k.group === "undead" ? 1 : 0.4 + (p.hunger ?? 0)) * (p.timid !== undefined && p.timid >= day ? 0.5 : 1);
      for (const c of cellsNear(st, here, RAID.raidReach)) {
        if (!c.owner) continue;
        const d = Math.max(Math.abs(c.cx - here.cx), Math.abs(c.cy - here.cy));
        const w = p.count * mood * (d <= 1 ? 1 : d === 2 ? 0.6 : 0.35);
        const was = map.get(c.owner);
        if (!was || was.w < w) map.set(c.owner, { w, name: k.plural });
      }
    }
  }
  bandMap = { realm, day, map };
  return map;
}

export const forgetThreats = (): void => {
  bandMap = null;
};

const atWar = (realm: Realm, s: Settlement): boolean =>
  realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].some((p) => p === `k:${s.kingdom}` || p === `s:${s.id}`));

export function threatOf(realm: Realm, s: Settlement, day: number): Threat {
  const parts: Array<[number, string]> = [];
  const band = bandWeights(realm, day).get(s.id);
  if (band) parts.push([Math.min(0.9, band.w / (3 + s.population * 0.03)), `${band.name} out in the country near it`]);
  if (packsNear(realm, s.id).some((p) => p.count > 0 && p.count >= p.cap * 0.7)) parts.push([0.35, "a pack grown big at its door"]);
  const season = seasonDays();
  if (s.lastRaided !== undefined && day - s.lastRaided <= 2 * season) parts.push([0.2 + 0.6 * (1 - (day - s.lastRaided) / (2 * season)), "it was raided"]);
  const near = (s.roads ?? []).map((r) => realm.settlements[r]).find((n) => n && !n.abandoned && n.lastRaided !== undefined && day - n.lastRaided <= season);
  if (near) parts.push([0.25, `${near.name} was raided`]);
  if (atWar(realm, s)) parts.push([0.45, "the war"]);
  if (parts.length === 0) return { level: 0, why: null };
  const level = 1 - parts.reduce((a, [p]) => a * (1 - Math.max(0, Math.min(1, p))), 1);
  const why = parts.sort((a, b) => b[0] - a[0])[0]![1];
  return { level: Math.round(level * 1000) / 1000, why };
}
