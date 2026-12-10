import type { Realm } from "../realm/types.js";
import type { Cell } from "./cells.js";

/**
 * The wild's records (N79), kept in `realm.society.wild`: the land cells, and what lives, grows and lies in them. Made on the
 * first day the wild runs (a new world's, or an old save's), from the seed, so the same seed makes the same wild.
 */
export interface WildState {
  /** The day the cells were made. */
  made: number;
  cells: Record<string, Cell>;
  /** The next number for a record's id. */
  next: number;
}

export const peekWild = (realm: Realm): WildState | undefined => realm.society?.wild as WildState | undefined;

/** A new id for a record of a kind: `h-12` for a herd, `w-3` for a water. */
export function nextId(st: WildState, prefix: string): string {
  return `${prefix}-${++st.next}`;
}
