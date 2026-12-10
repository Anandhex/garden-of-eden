import type { Cell } from "./cells.js";
import type { WildKind } from "./roster.js";
import type { WildState } from "./state.js";

/**
 * Where a kind lives (N79 decision 7): how well a cell suits it, from its terrain, the features it needs, its waters, and how
 * far it keeps from people. 0 is "cannot live here".
 */
export function fitOf(k: WildKind, c: Cell): number {
  const t = k.terrains[c.terrain] ?? 0;
  if (t <= 0) return 0;
  if (k.needs && !k.needs.every((f) => c.features.includes(f))) return 0;
  if (k.waters && !k.waters.some((w) => c.waters.includes(w))) return 0;
  // Land a place works: those who keep far from people are thinner there, those who keep right away are not there at all.
  if (c.owner) {
    if (k.avoidsPeople >= 1) return 0;
    return t * (1 - k.avoidsPeople * 0.8) * (c.places.length > 0 ? 1 - k.avoidsPeople : 1);
  }
  return t;
}

export const canLive = (k: WildKind, c: Cell): boolean => fitOf(k, c) > 0;

/** A place's land: the cells it owns, or (when another place's land takes in every cell round it) the cell it stands in. */
export function landOf(st: WildState, site: string): Cell[] {
  const own = Object.values(st.cells).filter((c) => c.owner === site);
  if (own.length > 0) return own;
  return Object.values(st.cells).filter((c) => c.places.includes(site));
}
