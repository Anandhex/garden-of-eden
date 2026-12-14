import { config } from "../../../config.js";
import { sign } from "../../realm/diplomacy.js";
import { realmNews } from "../../realm/log.js";
import { sink } from "../../realm/ledger.js";
import { peekTies } from "../../realm/ties.js";
import type { Realm } from "../../realm/types.js";
import { byIdOrder, type ScCtx } from "../ctx.js";
import { addTie, clamp, count, note, SC, scUnit, statecraftPart } from "../state.js";

/**
 * W8 after the war, the realm's part (once a week): a peace between two crowns made this week may be sealed with a marriage between the
 * houses (an N78 marriage treaty, and warmer ties for a while). Tribute (reparations) and the exchange of prisoners are diplomacy's and
 * N55's already.
 */
export function peaceRealmWeek(realm: Realm, day: number): void {
  const st = statecraftPart(realm);
  for (const w of realm.wars.filter((x) => x.end !== undefined && x.end < day && day - x.end <= 7 && !st.peace[x.id]).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    st.peace[w.id] = { day };
    const a = w.attackers.find((p) => p.startsWith("k:"))?.slice(2);
    const d = w.defenders.find((p) => p.startsWith("k:"))?.slice(2);
    const ka = a ? realm.kingdoms[a] : undefined;
    const kd = d ? realm.kingdoms[d] : undefined;
    if (!ka || !kd || ka.fallen || kd.fallen || scUnit(realm, "peace-marriage", w.id) >= SC.peaceMarriage()) continue;
    sign(realm, "marriage_alliance", `k:${ka.id}`, `k:${kd.id}`, day, 3 * config.daysPerYear, `a marriage to seal the peace`);
    addTie(realm, ka.id, kd.id, 5, "a marriage sealed the peace", day + 3 * config.daysPerYear);
    addTie(realm, kd.id, ka.id, 5, "a marriage sealed the peace", day + 3 * config.daysPerYear);
    st.peace[w.id]!.marriage = `${ka.id}~${kd.id}`;
    realmNews(realm, day, ka.capital, "politics", `The peace between ${ka.name} and ${kd.name} is sealed with a marriage between the houses.`, 3, [ka.name, kd.name]);
    count(realm, "peace-marriages");
  }
  const keep = Object.entries(st.peace).sort((x, y) => x[1].day - y[1].day);
  for (const [id] of keep.slice(0, Math.max(0, keep.length - 200))) delete st.peace[id];
}

/**
 * W8 after the war, a place's week. A place the war touched (raided, besieged, its fields burned) rebuilds for some weeks after the peace:
 * its coffers pay the masons (sunk) and its stores and trade come back a little each week. Its prisoners come home in the exchange (N55):
 * shown as a homecoming. A town that changed hands keeps mixed loyalties for a generation (crown law takes slower: G7). N55's memorial
 * stone in the square is drawn from its mark. Shown: rebuilding, returning prisoners, and a memorial stone in the square.
 */
export function peaceWeek(c: ScCtx): void {
  const { realm, s, day, pl, store } = c;
  const mine = s.kingdom ? `k:${s.kingdom}` : `s:${s.id}`;
  // Rebuilding: after a war this place's crown fought, where it was touched.
  for (const w of realm.wars.filter((x) => x.end !== undefined && x.end < day && day - x.end <= 14 && (x.attackers.includes(mine) || x.defenders.includes(mine))).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const touched = (s.lastRaided !== undefined && s.lastRaided >= w.start) || statecraftPart(realm).sieges[s.id]?.war === w.id || (pl.scorched !== undefined && pl.scorched - 21 >= w.start);
    if (!touched || (pl.rebuild !== undefined && pl.rebuild > w.end!)) continue;
    pl.rebuild = day + 7 * SC.rebuildWeeks();
    const mason = c.adults.filter((r) => r.job === "labourer" || r.job === "smith").sort(byIdOrder)[0] ?? c.adults[0];
    if (mason) c.evt("rebuilt", mason.id, `rebuild:${s.id}:${w.id}`, `${s.name} set to rebuilding what the war broke`, 2, { why: w.outcome ?? "the peace" });
    count(realm, "rebuilds");
    note(realm, day, s.id, "rebuilding after the war");
  }
  if (pl.rebuild !== undefined && pl.rebuild > day) {
    const paid = sink(realm, `s:${s.id}`, 3, "rebuilding after the war", undefined, day);
    if (paid > 0) {
      s.prosperity = clamp(s.prosperity + 1, 0, 100);
      s.food = clamp(s.food + 1, 0, 100);
    }
  }
  // Prisoners home in the exchange this past week.
  const back = store.records.list("prisoner", (x) => x.site === s.id && x.status === "exchanged" && x.ended !== null && x.ended < day && day - x.ended <= 7);
  if (back.length > 0) {
    pl.returned = { n: back.length, day };
    const first = back.map((x) => x.a).filter((x): x is string => !!x).sort()[0];
    if (first) c.evt("prisoners-exchanged", first, `exchanged:${s.id}:${day}`, `${back.length} of ${s.name} came home in the exchange of prisoners, to a crowd at the gate`, 3);
    count(realm, "prisoners-home", back.length);
  }
  // Mixed loyalties in a town taken in war.
  const lost = (peekTies(realm)?.lost ?? []).filter((l) => l.town === s.id && s.kingdom === l.to).sort((a, b) => b.day - a.day)[0];
  if (lost) {
    const until = lost.day + SC.mixedYears() * config.daysPerYear;
    if (until > day) pl.mixed = { until, from: lost.from };
  }
  if (pl.mixed && pl.mixed.until <= day) delete pl.mixed;
}
