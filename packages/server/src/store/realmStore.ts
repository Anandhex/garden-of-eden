import type { DatabaseSync } from "node:sqlite";

/**
 * The realm in the database (N95 step 6): its kingdoms, settlements, figures, factions, dungeons and packs one row each (`realm_rows`,
 * kind and id), and every other part of it (news, treaties, wars, the director's log, society...) one row per part (kind `_`). The save file
 * keeps the clock, the player and the seed; the realm is written here with the database's own commit, so the two are one moment.
 *
 * Only what changed is written: the text of each row last written is kept, and a row whose text is the same is left alone.
 */
export const REALM_KEYED = ["kingdoms", "settlements", "figures", "factions", "dungeons", "packs"] as const;
const REST = "_";

export class RealmStore {
  private written: Map<string, string> | null = null;

  constructor(private readonly db: DatabaseSync) {}

  private known(): Map<string, string> {
    if (!this.written) {
      this.written = new Map();
      for (const r of this.db.prepare("SELECT kind, id, data FROM realm_rows").all() as Array<{ kind: string; id: string; data: string }>) this.written.set(`${r.kind}\u0000${r.id}`, r.data);
    }
    return this.written;
  }

  /** Bring the rows in line with `realm`: changed rows written, gone ones deleted. Runs in the caller's transaction. */
  write(realm: object): number {
    const known = this.known();
    const now = new Map<string, string>();
    const r = realm as Record<string, unknown>;
    for (const [key, value] of Object.entries(r)) {
      if (value === undefined) continue;
      if ((REALM_KEYED as readonly string[]).includes(key) && value && typeof value === "object" && !Array.isArray(value)) {
        for (const [id, v] of Object.entries(value as Record<string, unknown>)) if (v !== undefined) now.set(`${key}\u0000${id}`, JSON.stringify(v));
      } else now.set(`${REST}\u0000${key}`, JSON.stringify(value));
    }
    const put = this.db.prepare("INSERT INTO realm_rows (kind, id, data) VALUES (?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data");
    const del = this.db.prepare("DELETE FROM realm_rows WHERE kind = ? AND id = ?");
    let n = 0;
    for (const [k, text] of now) {
      if (known.get(k) === text) continue;
      const at = k.indexOf("\u0000");
      put.run(k.slice(0, at), k.slice(at + 1), text);
      n++;
    }
    for (const k of known.keys()) {
      if (now.has(k)) continue;
      const at = k.indexOf("\u0000");
      del.run(k.slice(0, at), k.slice(at + 1));
      n++;
    }
    this.written = now;
    return n;
  }

  /**
   * The realm as written (null: none in this database). Its keyed parts are filled even when empty. Rows come back in the order they were
   * first written (rowid): the realm's maps keep the order the game made them in, as they did in the save file, because the simulation walks
   * them in that order (a replay on another machine must walk them alike).
   */
  read(): Record<string, unknown> | null {
    const rows = this.db.prepare("SELECT kind, id, data FROM realm_rows ORDER BY rowid").all() as Array<{ kind: string; id: string; data: string }>;
    if (rows.length === 0) return null;
    const out: Record<string, unknown> = {};
    for (const r of rows) {
      if (r.kind === REST) out[r.id] = JSON.parse(r.data);
      else ((out[r.kind] ??= {}) as Record<string, unknown>)[r.id] = JSON.parse(r.data);
    }
    for (const k of REALM_KEYED) out[k] ??= {};
    this.written = new Map(rows.map((r) => [`${r.kind}\u0000${r.id}`, r.data]));
    return out;
  }

  /** Forget the realm (a new world). */
  clear(): void {
    this.db.exec("DELETE FROM realm_rows");
    this.written = new Map();
  }
}
