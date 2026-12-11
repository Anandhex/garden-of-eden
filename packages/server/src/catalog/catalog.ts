import type { DefRow, DefStore } from "../store/defStore.js";
import { starterPack } from "./pack.js";

/**
 * The living catalog (N95 step 1): every kind of thing the world knows (creatures, peoples, crops, road situations, incidents, games,
 * templates, tenets, laws, magic, cultures, wild kinds, animal and plant species) as rows of the world's `defs` table, not as files the
 * code reads. A new world's catalog is seeded from the starting pack (catalog/pack.ts); from then on each world's catalog is its own: the
 * director and /admin will add, change and retire kinds while the game runs (N95 steps 4 and 7).
 *
 * The game's systems read the catalog through `catalogEntries` and `catalogText`, and keep what they parse with `memoCatalog`, which
 * parses again when the catalog's version moves. Until a world's store is bound (`bindCatalog`), the catalog is the starting pack itself:
 * tests and tools that never open a world read the same data a new world would.
 */

export type DefOrigin = "base" | "director" | "admin" | "derived";
export type DefStatus = "active" | "retired";

export interface Def {
  type: string;
  id: string;
  /** Bumped by every change. 0: as the starting pack has it. */
  rev: number;
  origin: DefOrigin;
  status: DefStatus;
  /** What a derived kind came from ("creature:wolf", a person's id), and the event that caused it. */
  parent: string | null;
  cause: string | null;
  /** The day it appeared (0: it was there from the start). */
  born: number;
  /** The entry's JSON text, exactly as stored: each reader parses its own copy. */
  text: string;
}

const fromRow = (r: DefRow): Def => ({ type: r.type, id: r.id, rev: r.rev, origin: r.origin as DefOrigin, status: r.status as DefStatus, parent: r.parent, cause: r.cause, born: r.born_day, text: r.data });

const basePack = (): Def[] => starterPack().map((e) => ({ type: e.type, id: e.id, rev: 0, origin: "base", status: "active", parent: null, cause: null, born: 0, text: e.text }));

class Catalog {
  private byType = new Map<string, Map<string, Def>>();
  private store: DefStore | null = null;
  /** Moves on every change: readers' parsed copies (`memoCatalog`) are made again when it does. */
  version = 0;

  constructor() {
    this.load(basePack());
  }

  private load(defs: Def[]): void {
    this.byType.clear();
    for (const d of defs) this.slot(d.type).set(d.id, d);
    this.version++;
  }

  private slot(type: string): Map<string, Def> {
    let m = this.byType.get(type);
    if (!m) this.byType.set(type, (m = new Map()));
    return m;
  }

  /** Read the world's own catalog from its store (null: back to the starting pack). */
  bind(store: DefStore | null): void {
    this.store = store;
    this.load(store ? store.all().map(fromRow) : basePack());
  }

  get bound(): boolean {
    return this.store !== null;
  }

  /** Read again from `store` if it is the bound one (its world was replaced). */
  reloadIf(store: DefStore): void {
    if (this.store === store) this.bind(store);
  }

  /**
   * Make `store` the bound one if it isn't already (N95 step 4: a world's day that may make kinds reads and writes its own catalog, even
   * where one process runs several worlds, as tests do). Two worlds that both hold only the starting pack read the same, so switching
   * between them reads nothing again.
   */
  use(store: DefStore): void {
    if (this.store === store) return;
    const plain = (s: DefStore | null) => !s || s.ownCount() === 0;
    if (plain(this.store) && plain(store)) {
      this.store = store;
      return;
    }
    this.bind(store);
  }

  /** The active kinds of a type, by id. */
  list(type: string): Def[] {
    return [...(this.byType.get(type)?.values() ?? [])].filter((d) => d.status === "active").sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  get(type: string, id: string): Def | undefined {
    const d = this.byType.get(type)?.get(id);
    return d && d.status === "active" ? d : undefined;
  }

  /** A kind as it is, active or retired. */
  any(type: string, id: string): Def | undefined {
    return this.byType.get(type)?.get(id);
  }

  /** The kinds this world made or changed (not the starting pack as it came), by type then id, retired ones too. */
  own(): Def[] {
    const out: Def[] = [];
    for (const t of this.types()) for (const d of this.byType.get(t)!.values()) if (d.origin !== "base" || d.rev !== 0) out.push(d);
    return out.sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  /** Every kind of a type, retired ones too. */
  all(type: string): Def[] {
    return [...(this.byType.get(type)?.values() ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  /** A kind's changes, oldest first (empty when no world is bound). */
  history(type: string, id: string): ReturnType<DefStore["history"]> {
    return this.store?.history(type, id) ?? [];
  }

  /**
   * Undo a kind's last change: back to the text it had before it (a kind that was new is retired; one that was retired is active again).
   * False when there is nothing to undo.
   */
  undo(type: string, id: string, day: number, by: string, why: string): boolean {
    const old = this.byType.get(type)?.get(id);
    const h = this.history(type, id);
    const last = h[h.length - 1];
    if (!old || !last) return false;
    if (last.before === null) return this.retire(type, id, day, by, why);
    const def: Def = { ...old, rev: old.rev + 1, status: h.length >= 2 ? (h[h.length - 2]!.status as DefStatus) : "active", text: last.before };
    // A starting kind changed once and undone is the pack's again, so it follows the pack (and leaves the world's own) as before.
    if (old.born === 0 && h.length === 1) def.origin = "base";
    this.store?.write(toRow(def), { day, by, why, before: old.text });
    this.slot(type).set(id, def);
    this.version++;
    return true;
  }

  /** Every type the catalog holds. */
  types(): string[] {
    return [...this.byType.keys()].sort();
  }

  /**
   * Add a kind, or change one: written to the bound store with a line of history. The gate that checks what the director proposes (shape,
   * budgets, a cause) comes before this (N95 step 4); this only stores.
   */
  put(input: { type: string; id: string; data: unknown; origin: DefOrigin; parent?: string | null; cause?: string | null }, day: number, by: string, why: string): Def {
    const old = this.byType.get(input.type)?.get(input.id);
    const def: Def = {
      type: input.type,
      id: input.id,
      rev: (old?.rev ?? -1) + 1,
      origin: old?.origin === "base" && input.origin === "base" ? "base" : input.origin,
      status: "active",
      parent: input.parent ?? old?.parent ?? null,
      cause: input.cause ?? old?.cause ?? null,
      born: old?.born ?? day,
      text: JSON.stringify(input.data),
    };
    this.store?.write(toRow(def), { day, by, why, before: old?.text ?? null });
    this.slot(def.type).set(def.id, def);
    this.version++;
    return def;
  }

  /** Retire a kind: it stays in the table (rows of the world still name it) but no system offers it again. */
  retire(type: string, id: string, day: number, by: string, why: string): boolean {
    const old = this.byType.get(type)?.get(id);
    if (!old || old.status === "retired") return false;
    const def: Def = { ...old, rev: old.rev + 1, status: "retired" };
    this.store?.write(toRow(def), { day, by, why, before: old.text });
    this.slot(type).set(id, def);
    this.version++;
    return true;
  }
}

const toRow = (d: Def): DefRow => ({ type: d.type, id: d.id, rev: d.rev, origin: d.origin, status: d.status, parent: d.parent, cause: d.cause, born_day: d.born, data: d.text });

export const catalog = new Catalog();

/** The world's catalog from now on is its store's `defs` (null: the starting pack). */
export const bindCatalog = (store: DefStore | null): void => catalog.bind(store);
/** Read and write this world's own catalog from here on (bound only if another is). */
export const useCatalog = (store: DefStore): void => catalog.use(store);

/** The active entries of a type, by id, each with its JSON text (what a folder of files was). */
export const catalogEntries = (type: string): Array<{ id: string; text: string }> => catalog.list(type).map((d) => ({ id: d.id, text: d.text }));

/** One entry's JSON text (what one file was). Throws when the catalog has no such entry: a system that needs it can't run without it. */
export function catalogText(type: string, id: string): string {
  const d = catalog.get(type, id);
  if (!d) throw new Error(`the catalog has no ${type}/${id}`);
  return d.text;
}

/** One entry, parsed: a fresh copy each call. */
export const catalogJson = (type: string, id: string): unknown => JSON.parse(catalogText(type, id));

/** What `make` builds from the catalog, made again only when the catalog has changed since. */
export function memoCatalog<T>(make: () => T): () => T {
  let seen = -1;
  let value: T;
  return () => {
    if (seen !== catalog.version) {
      value = make();
      seen = catalog.version;
    }
    return value;
  };
}
