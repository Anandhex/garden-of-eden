import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Pinned people simulated at full detail (N17 rest). The admin view pins people and places by ref (`town:<id>`, `figure:<id>`,
 * `place:<id>`); a pinned person's place is worked out every day as it happens (not left lazy to be caught up later) and first among the
 * places, so what the admin shows of them is always today's. Level of detail never changes outcomes (N25), so pinning moves no result;
 * it only spends time, and the number of pins is capped. Kept in memory: a pin is a viewing choice, not world state, so it is not saved.
 */
export const MAX_PINS = knob("people.max_pins", 8, [0, 32], "Pinned people simulated at full detail (N17 rest). The admin view pins people and places by ref (`town:<id>`, `figure:<id>`, `place:<id>`); a pinned person's place is worked out every day as it happens (not left lazy to be caught up...", { int: true });

let pins: string[] = [];

/** Set the pinned refs (the admin sends its whole list each time). */
export function setPins(refs: readonly string[]): void {
  pins = refs.filter((r) => /^(town|figure|place):/.test(r)).slice(0, MAX_PINS());
}

export const pinnedRefs = (): readonly string[] => pins;

/** The places those pins are in: a townsperson's place, a figure's home, a pinned place itself. */
export function pinnedSites(realm: Pick<Realm, "settlements" | "figures">, store: Pick<WorldStore, "people"> | undefined): Set<string> {
  const out = new Set<string>();
  for (const ref of pins) {
    const id = ref.slice(ref.indexOf(":") + 1);
    const site = ref.startsWith("town:") ? store?.people.get(id)?.site : ref.startsWith("figure:") ? realm.figures[id]?.home : id;
    if (site && realm.settlements[site]) out.add(site);
  }
  return out;
}
