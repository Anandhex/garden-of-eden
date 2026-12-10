import type { WorldStore } from "../db.js";
import { hasLand, peekEcology } from "../ecology/model.js";
import type { Realm } from "../realm/types.js";
import { homeCell, makeCells } from "./cells.js";
import { clearNotes, dropIndex, ensureWildRegions, herdsDay, makeHerds, makeWaters } from "./herds.js";
import { bandsDay, bandsOf, forgetRanges, makeBands } from "./bands.js";
import { raidsDay } from "./raids.js";
import { noteStarts } from "./renew.js";
import { dropPlantIndex, plantsDay } from "./plants.js";
import { depositsDay, restSoil } from "./deposits.js";
import { config } from "../../config.js";
import { note, peekWild, type WildState } from "./state.js";

/**
 * The wild's day (N79): on its first day the land cells are made and the stocks counted out into herds and waters; then each
 * day the herds and waters are counted to their stocks, every loss with its cause and taker.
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
    st = { made: day, cells: makeCells(realm), next: 0, herds: {}, waters: {}, owed: {}, events: [] };
    soc.wild = st;
  }
  return st;
}

export function wildDay(realm: Realm, day: number, opts: WildOptions = {}): void {
  void opts;
  const st = wildOf(realm, day);
  if (!peekEcology(realm)) return;
  adoptPlaces(realm, st, day);
  ensureWildRegions(realm, st);
  // Bands go first: their hunting is drawn from the stocks today (its notes) and the herds are counted after, so no take is left
  // over to the next day in memory only (a save and a replay must go on the same).
  const fresh = st.herdsMade === undefined;
  if (fresh) {
    makeHerds(realm, st, day);
    clearNotes(realm, st);
  }
  if (bandsOf(st).made === undefined) {
    makeBands(realm, st, day);
    noteStarts(realm, st);
  } else {
    bandsDay(realm, st, day);
    raidsDay(realm, st, day);
  }
  if (!fresh) herdsDay(realm, st, day);
  plantsDay(realm, st, day);
  depositsDay(realm, st, day);
  if (day % config.daysPerYear === 0) restSoil(realm, st);
}

/**
 * A place founded since the cells were made (N63's hamlets, N64's) takes the cell it stands in as its land, if no other place's
 * land has it: the herds and waters counted to the wild there go with the wild's stock, and the place's own stock is counted
 * into the cell from the next day.
 */
function adoptPlaces(realm: Realm, st: WildState, day: number): void {
  const eco = peekEcology(realm)!;
  let changed = false;
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!hasLand(s) || !eco.regions[s.id]) continue;
    const c = homeCell(st.cells, s.pos);
    if (!c || c.places.includes(s.id)) continue;
    c.places.push(s.id);
    if (c.owner !== null) continue;
    c.owner = s.id;
    c.region = s.id;
    for (const h of Object.values(st.herds)) if (h.cell === c.id) {
      delete st.herds[h.id];
      note(st, { day, ref: h.id, kind: h.kind, n: 0, how: `moved off when ${s.name} was settled` });
    }
    for (const w of Object.values(st.waters)) if (w.cell === c.id) delete st.waters[w.id];
    changed = true;
  }
  if (!changed) return;
  dropIndex(st);
  dropPlantIndex(st);
  forgetRanges();
  // The settled cells' waters, empty until the place's fish are counted into them.
  for (const c of Object.values(st.cells)) if (c.owner && c.waters.length > 0 && !Object.values(st.waters).some((w) => w.cell === c.id)) makeWaters(st, c.region, [c], 0);
}

export { peekWild };
