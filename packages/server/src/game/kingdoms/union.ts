import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { warOf } from "../realm/diplomacy.js";
import { liveMarriages, type Marriage } from "../realm/crowns.js";
import { realmNews, tally } from "../realm/log.js";
import type { Kingdom, Realm } from "../realm/types.js";
import { kingdomsOf, standing } from "./model.js";
import { playerKingdom } from "./player.js";

/**
 * Merging kingdoms by royal marriage (N64). A royal marriage (N78, game/realm/crowns.ts) binds two crowns in an alliance. When it has
 * lasted `UNION.years`, has given the two houses a living child, and the crowns are at peace and warm to each other, the smaller crown
 * may be folded into the larger one (once a year, by a hashed chance): its places answer to the larger crown's capital, its ruler becomes
 * a lord under the other's, its crown is dissolved and the kingdom is gone, as one that merged back (kingdoms/day.ts). The player's own
 * crown is never folded in by the realm: it is theirs to keep.
 */
export const UNION = { years: 6, opinion: 40, chance: 0.2 };

/** A marriage between crowns that could become a union today: who would keep their crown, who would be folded in, or why not. */
export function unionOf(realm: Realm, m: Marriage, day: number): { keep: Kingdom; join: Kingdom } | null {
  const ka = realm.kingdoms[m.ka];
  const kb = realm.kingdoms[m.kb];
  if (!ka || !kb || ka.fallen || kb.fallen || day - m.day < UNION.years * config.daysPerYear) return null;
  if ((ka.species ?? "human") !== (kb.species ?? "human")) return null;
  if ((ka.opinion[kb.id] ?? 0) < UNION.opinion || (kb.opinion[ka.id] ?? 0) < UNION.opinion) return null;
  for (const k of [ka, kb]) {
    const w = warOf(realm, `k:${k.id}`);
    if (w && ([...w.war.attackers, ...w.war.defenders].includes(`k:${k === ka ? kb.id : ka.id}`))) return null;
  }
  // A child of both, alive: the heir of both houses.
  if (!Object.values(realm.figures).some((f) => f.alive && f.parents?.includes(m.a) && f.parents?.includes(m.b))) return null;
  const size = (k: Kingdom) => Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.abandoned).length;
  const [keep, join] = size(ka) > size(kb) || (size(ka) === size(kb) && ka.id < kb.id) ? [ka, kb] : [kb, ka];
  return { keep, join };
}

/** Yearly: a marriage may join two crowns, one at most. */
export function unionsYear(realm: Realm, day: number): void {
  const player = playerKingdom(realm)?.id;
  for (const m of [...liveMarriages(realm)].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const u = unionOf(realm, m, day);
    if (!u || u.join.id === player || u.keep.id === player) continue;
    if (standing(realm) < 3 || unitFor(realm.seed, "union", m.id, day) >= UNION.chance) continue;
    mergeByMarriage(realm, u.keep, u.join, m, day);
    return;
  }
}

/** Fold `join` into `keep`. Exported for tests. */
export function mergeByMarriage(realm: Realm, keep: Kingdom, join: Kingdom, m: Marriage, day: number): void {
  const st = kingdomsOf(realm);
  const keepCapital = realm.settlements[keep.capital];
  const places = Object.values(realm.settlements).filter((x) => x.kingdom === join.id);
  for (const x of places) x.kingdom = keep.id;
  const seat = realm.settlements[join.capital];
  if (seat) seat.liege = keepCapital?.id ?? null;
  const ruler = join.ruler ? realm.figures[join.ruler] : undefined;
  const crown = keep.ruler ? realm.figures[keep.ruler] : undefined;
  if (ruler?.alive) {
    ruler.role = "lord";
    ruler.superior = crown?.id ?? null;
  }
  join.fallen = true;
  const jc = realm.factions[join.crown];
  if (jc && !jc.dissolved) {
    jc.dissolved = day;
    jc.mergedInto = keep.crown;
  }
  // Its wars go on under the crown it joined (unless that crown is in them already); its pacts end, so nobody is called to a dead crown's side.
  for (const w of realm.wars) {
    if (w.end !== undefined) continue;
    for (const side of ["attackers", "defenders"] as const) {
      if (!w[side].includes(`k:${join.id}`)) continue;
      w[side] = w[side].flatMap((p) => (p === `k:${join.id}` ? (w.attackers.includes(`k:${keep.id}`) || w.defenders.includes(`k:${keep.id}`) ? [] : [`k:${keep.id}` as const]) : [p]));
    }
  }
  for (const t of realm.treaties) if (!t.broken && (t.a === `k:${join.id}` || t.b === `k:${join.id}`)) t.until = Math.min(t.until, day - 1);
  for (const o of Object.values(realm.kingdoms)) delete o.opinion[join.id];
  const nk = st.born.find((b) => b.id === join.id);
  if (nk && !nk.ended) nk.ended = { day, how: "merged", by: keep.id };
  (st.unions ??= []).push({ day, kept: keep.id, joined: join.id, marriage: m.id });
  tally(realm, "kingdoms_united");
  const fa = realm.figures[m.a];
  const fb = realm.figures[m.b];
  realmNews(realm, day, keep.capital, "politics", `${join.name} and ${keep.name} are one: the marriage of ${fa?.name ?? "their houses"} and ${fb?.name ?? ""} has given both crowns an heir, and ${join.name}'s places now answer to ${keepCapital?.name ?? keep.name}.`, 9, [join.name, keep.name], { why: "a royal marriage joined the crowns" });
}
