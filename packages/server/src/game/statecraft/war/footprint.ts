import { departHouseholds } from "../../people/migration.js";
import { lazySites } from "../../people/live.js";
import { catchUp } from "../../people/world.js";
import { realmNews } from "../../realm/log.js";
import type { Realm, Settlement } from "../../realm/types.js";
import type { WorldStore } from "../../db.js";
import { peekArmies } from "../../war/armies.js";
import { campOfArmy } from "../../war/campaign.js";
import { byIdOrder, type ScCtx } from "../ctx.js";
import { clamp, count, note, SC, scDice, scUnit } from "../state.js";

/** An enemy army camped near a place this week (within a day's march), and the war it fights. */
export function enemyNear(realm: Realm, s: Settlement): { party: string; war: string } | null {
  if (!s.kingdom) return null;
  const mine = `k:${s.kingdom}`;
  for (const a of peekArmies(realm)) {
    if (a.status === "disbanded") continue;
    const w = realm.wars.find((x) => x.id === a.war);
    const c = campOfArmy(a);
    if (!w || w.end !== undefined || !c) continue;
    const enemy = (a.side === "attackers" ? w.defenders : w.attackers).includes(mine);
    if (enemy && Math.hypot(c.pos.x - s.pos.x, c.pos.y - s.pos.y) <= 45) return { party: a.party, war: w.id };
  }
  return null;
}

/** Is a place ready to take people today (brought up to yesterday first; one left behind is not used)? As N98's moves ask. */
function ready(store: WorldStore, realm: Realm, site: string, day: number): boolean {
  if (store.people.count(site) === 0) return false;
  if (lazySites().has(site) && store.people.seq(site).stepped > 0) catchUp({ realm, store }, site, day - 1);
  const stepped = store.people.seq(site).stepped;
  return !(stepped > 0 && stepped < day - 1);
}

/**
 * W5 war's footprint (N101). An enemy army camped near a place forages its land (N55's camps already eat its stores when they forage) and
 * now and then burns its fields and drives off its stock: the place's stores fall, its fields stand black for weeks, and some of its
 * households take to the road as refugees, away from the front to the nearest place of their own crown that the army is not near (N62's
 * migration: tracked travellers on the road, as a column). Dearer bread follows of itself (N94's prices read the stores). Shown: burned fields
 * and farms along the army's path, and refugee columns on the roads.
 */
export function footprintWeek(c: ScCtx): void {
  const { realm, s, day, pl, store } = c;
  const foe = enemyNear(realm, s);
  if (!foe || scUnit(realm, "scorch", s.id, day) >= SC.scorch()) return;
  pl.scorched = day + 21;
  s.food = clamp(s.food - SC.scorchFood(), 0, 100);
  const farmer = c.adults.filter((r) => r.job === "farmer" || r.job === "herder" || r.job === "farmhand").sort(byIdOrder)[0] ?? c.adults[0];
  if (farmer) c.evt("fields-burned", farmer.id, `scorched:${s.id}:${day}`, `Soldiers of ${realm.kingdoms[foe.party.slice(2)]?.name ?? "the enemy"} burned the fields about ${s.name} and drove off the stock`, 3, { why: "the war" });
  realmNews(realm, day, s.id, "war", `The enemy burned the fields about ${s.name}.`, 2, [s.name]);
  count(realm, "fields-burned");
  note(realm, day, s.id, "fields burned by the enemy");
  // Refugees: to the nearest place of the same crown with no enemy by it.
  const safe = Object.values(realm.settlements)
    .filter((t) => t.id !== s.id && t.kingdom === s.kingdom && !t.way && !t.abandoned && !t.fallen && !enemyNear(realm, t))
    .sort((a, b) => Math.hypot(a.pos.x - s.pos.x, a.pos.y - s.pos.y) - Math.hypot(b.pos.x - s.pos.x, b.pos.y - s.pos.y) || (a.id < b.id ? -1 : 1))[0];
  if (!safe || !ready(store, realm, safe.id, day)) return;
  const want = Math.max(2, Math.round(c.rows.length * 0.04 * SC.refugees() * 4));
  const gone = departHouseholds({ realm, store }, s, safe, want, scDice(realm, "refugees", s.id, day), day, { purpose: "refugees" });
  if (gone <= 0) return;
  s.population = store.people.livingCount(s.id);
  safe.population = store.people.livingCount(safe.id);
  pl.refugees = { n: gone, to: safe.id, day };
  const head = c.adults.filter((r) => scUnit(realm, "refugee-head", r.id, day) < 0.5).sort(byIdOrder)[0];
  if (head) c.evt("refugees", head.id, `refugees:${s.id}:${day}`, `${gone} of ${s.name} took to the road for ${safe.name}, fleeing the war`, 3, { target: safe.id });
  realmNews(realm, day, s.id, "refugees", `${gone} refugees from ${s.name} are on the road to ${safe.name}, fleeing the war.`, 2, [s.name, safe.name]);
  count(realm, "refugees", gone);
}
