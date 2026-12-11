import { createHash } from "node:crypto";
import type { WorldStore } from "./db.js";
import { type TableName } from "../store/schema.js";
import { BOUND_FIELDS } from "./site.js";

/**
 * A fingerprint of the world, for "nothing changed" and "the same seed gives the same
 * world" checks (N17; N18 extends it to the database). sha256 of the save as canonical JSON
 * (keys sorted, so insertion order doesn't matter) followed by every state table of the
 * database, rows in primary key order.
 *
 * Left out: `saveTick` (it counts saves, not the world) and the embedding vectors of memories
 * (a model's floating point isn't the simulation's).
 */

/** JSON with every object's keys in sorted order and `undefined` left out. */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v;
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  });
}

/** Tables the hash reads. (`site_days` is a working record of each day's conditions, pruned on its own schedule, so it is left out.) */
export const HASHED_TABLES: TableName[] = ["people", "relationships", "knowledge", "grievances", "ambitions", "jobs_held", "events", "director_log", "memories", "site_seq", "life_reviews", "beasts", "plots", "sowings", "field_events", "plot_years", "marks", "household_goods", "jobs", "parties", "notable_items", "life_memories"];
/**
 * Tables hashed only once they have a row (N95): a world that never set a knob or made a kind (`defs` dumps only the kinds the world made
 * or changed) hashes exactly as before the table existed, so the hashes of journals and snapshots recorded earlier still match.
 */
export const HASHED_WHEN_SET: TableName[] = ["tuning", "defs"];
/** `rev` counts how often a row was written, which depends on when the world was saved, not on what happened in it. */
const SKIP_COLUMNS: Partial<Record<TableName, string[]>> = { memories: ["vector", "embedder"], people: ["rev"] };

/** The hash of a world and, if given, the state tables of its database. */
export function worldHash(world: unknown, store?: Pick<WorldStore, "dumpTable"> | null): string {
  // The player's place's working copies (`recentEvents` and the rest) are in `sites` too: hashed once, there.
  const bound = Object.fromEntries(BOUND_FIELDS.map((k) => [k, undefined]));
  const h = createHash("sha256").update(canonical(world !== null && typeof world === "object" ? { ...(world as object), saveTick: undefined, ...bound } : world));
  if (store) {
    for (const table of [...HASHED_TABLES, ...HASHED_WHEN_SET]) {
      const skip = SKIP_COLUMNS[table] ?? [];
      const rows = store.dumpTable(table);
      if (rows.length === 0 && HASHED_WHEN_SET.includes(table)) continue;
      h.update(`|${table}=`);
      for (const row of rows) h.update(canonical(skip.length > 0 ? Object.fromEntries(Object.entries(row).filter(([k]) => !skip.includes(k))) : row)).update("\n");
    }
  }
  return h.digest("hex");
}

/**
 * The same fingerprint in parts (N23): each top-level field of the save and each state table on its own, 12 hex digits each, so a replay
 * that went another way can say where (`player`, `npcStates`, `events`...).
 */
export function worldHashParts(world: object, store?: Pick<WorldStore, "dumpTable"> | null): Record<string, string> {
  const bound = Object.fromEntries(BOUND_FIELDS.map((k) => [k, undefined]));
  const w = { ...(world as Record<string, unknown>), saveTick: undefined, ...bound } as Record<string, unknown>;
  const short = (h: ReturnType<typeof createHash>) => h.digest("hex").slice(0, 12);
  const out: Record<string, string> = {};
  for (const k of Object.keys(w).sort()) {
    const v = w[k];
    if (v === undefined) continue;
    out[k] = short(createHash("sha256").update(canonical(v)));
    // The realm's own parts too (its figures, its settlements, its news...): the realm is most of the save.
    if (k === "realm" && v && typeof v === "object") for (const [rk, rv] of Object.entries(v as Record<string, unknown>)) {
      if (rv === undefined) continue;
      out[`realm.${rk}`] = short(createHash("sha256").update(canonical(rv)));
      // Society's parts (N45–N64: faith, cultures, disasters...), each owned by its own phase.
      if (rk === "society" && rv && typeof rv === "object") for (const [sk, sv] of Object.entries(rv as Record<string, unknown>)) if (sv !== undefined) out[`realm.society.${sk}`] = short(createHash("sha256").update(canonical(sv)));
    }
  }
  if (store) {
    for (const table of [...HASHED_TABLES, ...HASHED_WHEN_SET]) {
      const skip = SKIP_COLUMNS[table] ?? [];
      const h = createHash("sha256");
      const rows = store.dumpTable(table);
      if (rows.length === 0 && HASHED_WHEN_SET.includes(table)) continue;
      for (const row of rows) h.update(canonical(skip.length > 0 ? Object.fromEntries(Object.entries(row).filter(([k]) => !skip.includes(k))) : row)).update("\n");
      out[`table:${table}`] = short(h);
    }
  }
  return out;
}
