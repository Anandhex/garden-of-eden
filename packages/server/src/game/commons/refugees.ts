import { config } from "../../config.js";
import { plagueAt } from "../epidemic/model.js";
import { FAMINE } from "../realm/economy.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, neighbours, RICH, type CoCtx } from "./ctx.js";
import { clamp, COM, coUnit, count, note, peekCommons, placeCo, standingOf } from "./state.js";

/** How long a camp outside the walls, or word of refugees taken in, stays on the view (days). */
const CAMP_DAYS = 14;

/**
 * V4 refugee welcome or not (N104). Once a week, a place with trouble next door (famine, a raid, a sickness) decides whether its gates
 * are open to those fleeing it: by its own stores (a hungry place has no bread to spare), fear (a sickness in the place they come from
 * shuts gates), and how it stands with them (V1: kin are let in, old enemies are not), with the dice. A gate changed is held at least a
 * month. Where it is shut, those fleeing toward it go to another neighbour whose gate is open (people/migration.ts asks `gateShut`), or,
 * when none is, stay put and camp outside the walls: the camp (how many would have come, and from where) shows as tents by the gate.
 * Where it is open, those who come are marked as taken in. Nobody is made up: the camp is the count of real households that stayed home.
 */
export function gateWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  if (pl.camp && day - pl.camp.day > CAMP_DAYS) delete pl.camp;
  if (pl.took && day - pl.took.day > CAMP_DAYS) delete pl.took;
  const ns = neighbours(realm, s);
  const sick = ns.filter((n) => plagueAt(realm, n.id) > 0.01);
  const hungry = ns.filter((n) => n.food < FAMINE() || (n.lastRaided !== undefined && day - n.lastRaided <= 7));
  if (sick.length === 0 && hungry.length === 0) {
    // Nothing at the door: the gates stand open again after a while.
    if (!pl.gate.open && day - pl.gate.day >= 28) pl.gate = { open: true, why: "the trouble has passed", day };
    return;
  }
  if (day - pl.gate.day < 28 && pl.gate.day > 0) return;
  const worst = [...sick, ...hungry].sort((a, b) => standingOf(realm, s.id, a.id) - standingOf(realm, s.id, b.id) || byIdOrder(a, b))[0]!;
  const score = COM.welcome() + (s.food - 50) / 100 - (sick.length > 0 ? 0.35 : 0) + 0.25 * standingOf(realm, s.id, worst.id);
  const open = coUnit(realm, "gate", s.id, day) < clamp(score, 0.05, 0.95);
  const why = open ? (standingOf(realm, s.id, worst.id) > 0.3 ? `the folk of ${worst.name} are as good as kin` : "the hungry are fed here") : sick.length > 0 ? `fear of the sickness in ${sick[0]!.name}` : s.food < 40 ? "there is no bread to spare" : `no love for the folk of ${worst.name}`;
  const was = pl.gate.open;
  pl.gate = { open, why, day };
  if (was === open) return;
  const head = c.adults.filter((r) => RICH.has(r.cls)).sort((a, b) => a.born_day - b.born_day || byIdOrder(a, b))[0] ?? c.households[0]?.head;
  count(realm, open ? "gates-opened" : "gates-shut");
  note(realm, day, s.id, open ? `the gates are open to the folk of ${worst.name}` : `the gates are shut to refugees: ${why}`);
  if (!head) return;
  if (open) c.evt("refugees-welcomed", head.id, `gate:${s.id}:${day}`, `${s.name} opened its gates to those fleeing ${worst.name}: ${why}`, 1);
  else {
    c.evt("refugees-turned-away", head.id, `gate:${s.id}:${day}`, `${s.name} shut its gates against those fleeing ${worst.name}: ${why}`, 2, { why });
    realmNews(realm, day, s.id, "refugees", `${s.name} has shut its gates to those fleeing ${worst.name}: ${why}.`, 2, [s.name, worst.name]);
  }
}

/** Whether a place's gate is shut to refugees (V4), as it stood at its last week. */
export const gateShut = (realm: Realm, site: string): boolean => config.society.commons && peekCommons(realm)?.places[site]?.gate.open === false;

/** Those fleeing to a place whose gate was shut, with nowhere else to go, camp outside its walls (called by migration). */
export function campAt(realm: Realm, site: string, from: string, n: number, day: number): void {
  if (!config.society.commons || n <= 0) return;
  const pl = placeCo(realm, site);
  const same = pl.camp && pl.camp.from === from && day - pl.camp.day <= CAMP_DAYS;
  pl.camp = { n: Math.min(200, (same ? pl.camp!.n : 0) + n), from, day };
  if (!same) count(realm, "camps");
}

/** Refugees walked in through an open gate (called when a refugee household arrives). */
export function refugeesIn(realm: Realm, site: string, from: string, n: number, day: number): void {
  if (!config.society.commons || n <= 0) return;
  const pl = placeCo(realm, site);
  const same = pl.took && pl.took.from === from && day - pl.took.day <= CAMP_DAYS;
  pl.took = { n: Math.min(500, (same ? pl.took!.n : 0) + n), from, day };
}
