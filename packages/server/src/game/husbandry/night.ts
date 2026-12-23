import { roadsFrom } from "../justice/roads.js";
import { packsNear } from "../realm/packIndex.js";
import type { Realm, Settlement } from "../realm/types.js";
import { kindOf } from "../wild/roster.js";
import { animalsAt } from "./animals.js";
import { loseSheep } from "./herd.js";
import { byIdOrder, type HuCtx } from "./ctx.js";
import { clamp, count, HU, huUnit, note, r2 } from "./state.js";

/** How dangerous a place's night is (0..1): beasts and the restless dead near, the danger of its roads (N100), less behind walls and lit lanes. */
export function nightDanger(realm: Realm, s: Settlement, day: number): number {
  const near = [...packsNear(realm, s.id)].filter((p) => p.count > 0 && (p.timid ?? 0) <= day);
  const beasts = near.some((p) => kindOf(p.kind ?? p.species)?.group !== "undead") ? 0.35 : 0;
  const dead = near.some((p) => kindOf(p.kind ?? p.species)?.group === "undead") ? 0.3 : 0;
  const road = Math.max(0, ...roadsFrom(realm, s.id).map((r) => r.danger));
  const walls = (s.buildings.walls ?? 0) > 0 ? 0.2 : 0;
  const care = (s as { care?: number }).care ?? 50;
  return r2(clamp(beasts + dead + road * 0.4 - walls - (care > 60 ? 0.1 : 0)));
}

/**
 * X11 night is dangerous (N102). Each week a place weighs its night: beasts and the dead near, bandits on its roads. A walled place shuts its
 * gates at dusk; travellers hurry to reach an inn before dark. Now and then, by the danger, the night brings trouble: stock taken from a
 * pen or a late traveller run off the road in fright (nobody killed: N22); a household dog (X2) halves it. Shown: the gates closing at dusk
 * and barred by night, the roads empty after dark, a lantern hurrying to the inn.
 */
export function nightWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  pl.danger = nightDanger(realm, s, day);
  pl.gates = (s.buildings.walls ?? 0) > 0 || pl.danger >= 0.5;
  const dogs = animalsAt(realm, s.id).some((a) => a.kind === "dog");
  if (huUnit(realm, "night", s.id, day) >= HU.night() * pl.danger * (dogs ? 0.5 : 1)) return;
  const pool = c.adults.filter((r) => ["herder", "farmer", "merchant", "porter", "labourer", "courier"].includes(r.job)).sort(byIdOrder);
  const who = pool[Math.floor(huUnit(realm, "night-who", s.id, day) * pool.length)];
  if (!who) return;
  const stock = huUnit(realm, "night-what", s.id, day) < 0.5;
  if (stock) {
    s.food = clamp(s.food - 0.3, 0, 100);
    if (who.home !== null) loseSheep(realm, s.id, who.home, day, "taken in the night");
  }
  c.evt("night-scare", who.id, `night:${s.id}:${day}`, stock ? `Something came in the night at ${s.name} and took a sheep from ${who.name}'s pen; in the morning there were only tracks` : `${who.name}, caught on the road after dark, ran the last mile to ${s.name} with something following in the trees`, 2, { why: "the dark" });
  count(realm, "night-scares");
  note(realm, day, s.id, stock ? "stock taken in the night" : "a traveller frightened on the road after dark");
}
