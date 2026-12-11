import type { DatabaseSync, StatementSync } from "node:sqlite";

/**
 * The world's tuning in the database (N95 step 2): `tuning`, one row per knob the world has set away from the code's default (a knob with
 * no row is at its default), and `tuning_history`, every change. catalog/tuning.ts reads and writes it.
 */
export interface TuningRow {
  key: string;
  value: number;
  day: number;
  by: string;
  why: string;
}

export class TuningStore {
  private readonly put: StatementSync;
  private readonly drop: StatementSync;
  private readonly log: StatementSync;

  constructor(private readonly db: DatabaseSync) {
    this.put = db.prepare("INSERT INTO tuning (key, value, day, by, why) VALUES (?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, day = excluded.day, by = excluded.by, why = excluded.why");
    this.drop = db.prepare("DELETE FROM tuning WHERE key = ?");
    this.log = db.prepare("INSERT INTO tuning_history (key, day, by, why, before, after) VALUES (?, ?, ?, ?, ?, ?)");
  }

  all(): TuningRow[] {
    return this.db.prepare("SELECT key, value, day, by, why FROM tuning ORDER BY key").all() as unknown as TuningRow[];
  }

  /** Set a knob (null: back to the code's default), with a line of history. */
  set(key: string, value: number | null, before: number | null, change: { day: number; by: string; why: string }): void {
    if (value === null) this.drop.run(key);
    else this.put.run(key, value, change.day, change.by, change.why);
    this.log.run(key, change.day, change.by, change.why, before, value);
  }

  /** A knob's changes, newest first. */
  history(key: string, limit = 20): Array<{ day: number; by: string; why: string; before: number | null; after: number | null }> {
    return this.db.prepare("SELECT day, by, why, before, after FROM tuning_history WHERE key = ? ORDER BY id DESC LIMIT ?").all(key, limit) as never;
  }
}
