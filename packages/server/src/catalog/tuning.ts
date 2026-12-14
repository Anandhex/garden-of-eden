import type { TuningStore } from "../store/tuningStore.js";

/**
 * Tuning that lives in the database (N95 step 2). A system declares each of its numbers as a knob, with the code's default, the range it
 * may be set in and what it does: `const FIRE_YEARLY = knob("disaster.fire_yearly", 0.05, [0, 1], "A place's yearly chance of a fire, before crowding, forges, inns, dry weather and dirt raise it.")`, then reads it with
 * `FIRE_YEARLY()`. A world keeps only the knobs it has set away from their defaults (`tuning`, store/tuningStore.ts), so a world that never
 * set one plays exactly as before. /admin's Tuning tab sets them while the game runs (through the server's queue and the input journal, so
 * a replay sets them at the same moment); the director will too (step 4).
 */

export interface Knob {
  key: string;
  /** The part before the first dot: what the knob belongs to ("disaster", "epidemic"...). */
  area: string;
  def: number;
  min: number;
  max: number;
  about: string;
  /** Whole numbers only. */
  int: boolean;
}

const knobs = new Map<string, Knob>();
const set = new Map<string, number>();
/** Each knob's value now, one cell per key, so a read is one field (hundreds of knobs are read in the day's loops). */
const cells = new Map<string, { v: number }>();
const refresh = (key: string): void => {
  const c = cells.get(key);
  if (c) c.v = set.get(key) ?? knobs.get(key)!.def;
};
let store: TuningStore | null = null;

/** Declare a knob and get its reader. A key is declared once: a second declaration with another default is a mistake in the code. */
export function knob(key: string, def: number, range: [number, number], about: string, o: { int?: boolean } = {}): () => number {
  if (!/^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(key)) throw new Error(`knob "${key}": keys are area.name, lower case`);
  const old = knobs.get(key);
  if (old && old.def !== def) throw new Error(`knob "${key}" is declared twice, with defaults ${old.def} and ${def}`);
  if (!(range[0] <= def && def <= range[1])) throw new Error(`knob "${key}": its default ${def} is outside ${range[0]}..${range[1]}`);
  knobs.set(key, { key, area: key.slice(0, key.indexOf(".")), def, min: range[0], max: range[1], about, int: o.int ?? false });
  let cell = cells.get(key);
  if (!cell) cells.set(key, (cell = { v: set.get(key) ?? def }));
  const c = cell;
  return () => c.v;
}

/** A knob's value now, by key (undefined: no such knob). */
export function tune(key: string): number | undefined {
  const k = knobs.get(key);
  return k ? (set.get(key) ?? k.def) : undefined;
}

/** From now on the knobs read the world's own settings in `s` (null: every knob at its default). */
export function bindTuning(s: TuningStore | null): void {
  store = s;
  set.clear();
  for (const r of s?.all() ?? []) set.set(r.key, r.value);
  for (const key of cells.keys()) refresh(key);
}

/** Read again from `s` if it is the bound one (its world was replaced). */
export function reloadTuningIf(s: TuningStore): void {
  if (store === s) bindTuning(s);
}

export interface TuneRequest {
  key: string;
  /** null: back to the default. */
  value: number | null;
  why?: string;
}

/** Set a knob, checked against its range; written to the bound world with its history. */
export function setTuning(req: TuneRequest, day: number, by: string): { ok: boolean; message: string } {
  const k = knobs.get(req.key);
  if (!k) return { ok: false, message: `There is no knob "${req.key}".` };
  const before = set.get(k.key) ?? null;
  const why = (req.why ?? "").trim().slice(0, 200) || "(no reason given)";
  if (req.value === null) {
    set.delete(k.key);
    refresh(k.key);
    store?.set(k.key, null, before, { day, by, why });
    return { ok: true, message: `${k.key} is back to its default, ${k.def}.` };
  }
  const v = Number(req.value);
  if (!Number.isFinite(v)) return { ok: false, message: `${k.key} needs a number.` };
  if (v < k.min || v > k.max) return { ok: false, message: `${k.key} must be between ${k.min} and ${k.max}.` };
  if (k.int && !Number.isInteger(v)) return { ok: false, message: `${k.key} must be a whole number.` };
  if (v === k.def) {
    set.delete(k.key);
    store?.set(k.key, null, before, { day, by, why });
  } else {
    set.set(k.key, v);
    store?.set(k.key, v, before, { day, by, why });
  }
  refresh(k.key);
  return { ok: true, message: `${k.key} is now ${v} (default ${k.def}).` };
}

/** Every knob with its value now, by area then key (what /admin's Tuning tab shows). */
export function knobList(): Array<Knob & { value: number; changed: boolean }> {
  return [...knobs.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map((k) => ({ ...k, value: set.get(k.key) ?? k.def, changed: set.has(k.key) }));
}

/** The bound world's history of one knob, newest first. */
export const knobHistory = (key: string) => store?.history(key) ?? [];
