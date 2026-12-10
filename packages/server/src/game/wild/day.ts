import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import { makeCells } from "./cells.js";
import { peekWild, type WildState } from "./state.js";

/**
 * The wild's day (N79): on its first day the land cells are made; then each day what lives in them breeds, moves, hunts and is
 * hunted, and what grows and lies there is used and comes back.
 */
export interface WildOptions {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

/** The wild's records, made on first asking. */
export function wildOf(realm: Realm, day: number): WildState {
  const soc = (realm.society ??= {});
  let st = soc.wild as WildState | undefined;
  if (!st) {
    st = { made: day, cells: makeCells(realm), next: 0 };
    soc.wild = st;
  }
  return st;
}

export function wildDay(realm: Realm, day: number, opts: WildOptions = {}): void {
  void opts;
  wildOf(realm, day);
}

export { peekWild };
