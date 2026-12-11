import type { DatabaseSync, StatementSync } from "node:sqlite";
import { starterPack } from "../catalog/pack.js";

/**
 * The world's catalog in the database (N95 step 1): `defs`, one row per kind of thing (creature, people, crop, situation...), and
 * `def_history`, one row per change to one, so any change can be undone. catalog/catalog.ts reads and writes it.
 */
export interface DefRow {
  type: string;
  id: string;
  rev: number;
  origin: string;
  status: string;
  parent: string | null;
  cause: string | null;
  born_day: number;
  data: string;
}

/** A row the world made or changed, in SQL. */
export const OWN = "(origin != 'base' OR rev != 0)";

export interface DefChange {
  day: number;
  by: string;
  why: string;
  /** The entry's text before the change (null: it is new). */
  before: string | null;
}

export class DefStore {
  private readonly upsert: StatementSync;
  private readonly log: StatementSync;

  constructor(private readonly db: DatabaseSync) {
    this.upsert = db.prepare(
      `INSERT INTO defs (type, id, rev, origin, status, parent, cause, born_day, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(type, id) DO UPDATE SET rev = excluded.rev, origin = excluded.origin, status = excluded.status, parent = excluded.parent,
         cause = excluded.cause, born_day = excluded.born_day, data = excluded.data`,
    );
    this.log = db.prepare("INSERT INTO def_history (type, def_id, rev, day, by, why, before, after, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  }

  /**
   * Bring the starting pack in: a kind the world doesn't have yet is added, and a kind the world still has exactly as the pack gave it
   * (origin `base`, never changed) follows the pack when the game's own files change. A kind the world has made or changed is its own and
   * is left alone.
   */
  seed(): void {
    const have = new Map((this.db.prepare("SELECT type, id, rev, origin, data FROM defs").all() as Array<{ type: string; id: string; rev: number; origin: string; data: string }>).map((r) => [`${r.type}/${r.id}`, r]));
    this.db.exec("SAVEPOINT defs_seed");
    try {
      for (const e of starterPack()) {
        const h = have.get(`${e.type}/${e.id}`);
        if (h && (h.origin !== "base" || h.rev !== 0 || h.data === e.text)) continue;
        this.upsert.run(e.type, e.id, 0, "base", "active", null, null, 0, e.text);
      }
      this.db.exec("RELEASE defs_seed");
    } catch (err) {
      this.db.exec("ROLLBACK TO defs_seed; RELEASE defs_seed");
      throw err;
    }
  }

  /** Every row, by type then id. */
  all(): DefRow[] {
    return this.db.prepare("SELECT type, id, rev, origin, status, parent, cause, born_day, data FROM defs ORDER BY type, id").all() as unknown as DefRow[];
  }

  /** Rows this world made or changed: what the export, snapshots and hash carry (the starting pack as it came is in every world). */
  ownCount(): number {
    return Number((this.db.prepare(`SELECT COUNT(*) AS n FROM defs WHERE ${OWN}`).get() as { n: number }).n);
  }

  count(): number {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM defs").get() as { n: number }).n);
  }

  /** Store a kind as it now is, and the change in its history. */
  write(row: DefRow, change: DefChange): void {
    this.upsert.run(row.type, row.id, row.rev, row.origin, row.status, row.parent, row.cause, row.born_day, row.data);
    this.log.run(row.type, row.id, row.rev, change.day, change.by, change.why, change.before, row.data, row.status);
  }

  /** A kind's changes, oldest first. */
  history(type: string, id: string): Array<{ rev: number; day: number; by: string; why: string; before: string | null; after: string; status: string }> {
    return this.db.prepare("SELECT rev, day, by, why, before, after, status FROM def_history WHERE type = ? AND def_id = ? ORDER BY id").all(type, id) as never;
  }
}
