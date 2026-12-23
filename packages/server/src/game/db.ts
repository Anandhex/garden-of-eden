import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
import type { ModelCall } from "../llm/budgeted.js";
import type { Embedder } from "../llm/provider.js";
import type { DirectorLogEntry } from "../director/validator.js";
import type { GameEvent } from "./events.js";
import { cosine, hashedEmbedder } from "./embeddings.js";
import { timed } from "../metrics/timing.js";
import { KnowledgeStore } from "../store/knowledgeStore.js";
import { SocialStore } from "../store/socialStore.js";
import { MemoryBookStore } from "../store/memoryBookStore.js";
import { rememberLifeEvent } from "./people/memories.js";
import { BeastStore } from "../store/beastStore.js";
import { FarmStore } from "../store/farmStore.js";
import { MarkStore } from "../store/markStore.js";
import { JobStore } from "../store/jobStore.js";
import { NotableStore } from "../store/notableStore.js";
import { RecordStore } from "../store/recordStore.js";
import { GoodsStore } from "../store/goodsStore.js";
import { CareerStore } from "../store/careerStore.js";
import { PeopleStore } from "../store/peopleStore.js";
import { DefStore, OWN } from "../store/defStore.js";
import { RealmStore } from "../store/realmStore.js";
import { TuningStore } from "../store/tuningStore.js";
import { reloadTuningIf } from "../catalog/tuning.js";
import { catalog } from "../catalog/catalog.js";
import { applySchema, ORDER_BY, TABLES, type TableName } from "../store/schema.js";

/**
 * The long-term store (SQLite, built into Node: node:sqlite). The world save
 * (saves/world.json) is the source of truth for the cast and the realm; this holds
 * what grows without bound (N18: every person, in `people`, saved by place in
 * batches: store/peopleStore.ts) and what is only ever searched:
 * - **events**: every event ever recorded (the save keeps the 300 most important);
 * - **memories**: conversation summaries and other recall-only notes, each with an
 *   embedding, so an NPC can recall an old talk by meaning, not just by keyword;
 * - **director_log**: every proposal the world director made, accepted or not.
 *
 * Embeddings come from a local model when it's pulled (config.embedModel), else a
 * hashed bag of words (game/embeddings.ts). Vectors from different embedders aren't
 * compared: each row records which made it.
 */

// node:sqlite still prints an "experimental" warning on load in Node 22; it's expected here.
function loadSqlite(): { DatabaseSync: typeof DatabaseSyncType } {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === "string" ? warning : warning.message;
    if (/SQLite is an experimental feature/.test(text)) return;
    return (emit as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: typeof DatabaseSyncType };
  } finally {
    process.emitWarning = emit;
  }
}

export interface MemoryRow {
  id: number;
  npc: string;
  day: number;
  kind: string;
  text: string;
  importance: number;
  score?: number;
}

/**
 * Below this similarity a memory isn't really about the same thing. Embedding models
 * score related sentences higher than a bag of words does, so each has its own bar.
 */
export const RECALL_SIMILARITY = { hashed: 0.2, model: 0.55 } as const;
const recallBar = (embedder: string) => (embedder === "hashed" ? RECALL_SIMILARITY.hashed : RECALL_SIMILARITY.model);

export class WorldStore {
  private readonly db: DatabaseSyncType;
  embedder: Embedder;
  /** Every person of every place (N18). */
  readonly people: PeopleStore;
  /** What each person knows (N33). */
  readonly knowledge: KnowledgeStore;
  /** How people feel about one another and what they hold against each other (N37). */
  readonly social: SocialStore;
  /** What people want from their lives, and the jobs, ranks and seats they have held (N40). */
  readonly careers: CareerStore;
  /** Every beast of every realm pack (N26F decision 14). */
  readonly beasts: BeastStore;
  /** Fields outside the villages: plots, sowings and what happened to them (N26G). */
  readonly farm: FarmStore;
  /** Marks on places' maps: burned houses, scaffolding, graves (N31). */
  readonly marks: MarkStore;
  /** The shared quest market: jobs and parties (N42). */
  readonly jobs: JobStore;
  /** Items with a history (N43). */
  readonly notables: NotableStore;
  /** What households keep, by the furniture it's kept in (N32): made when a building is first touched. */
  readonly goods: GoodsStore;
  /** Disputes, feuds, secrets, cases, dens, outbreaks, expeditions (N45–N64). */
  readonly records: RecordStore;
  /** What each person remembers of their own life (N80). */
  readonly book: MemoryBookStore;
  /** The world's catalog: every kind of thing it knows (N95). */
  readonly defs: DefStore;
  /** The knobs this world has set away from the code's defaults (N95 step 2). */
  readonly tuning: TuningStore;
  /** N95 step 6: the realm's rows (the save file keeps the clock, the player and the seed). */
  readonly realmRows: RealmStore;

  constructor(file = ":memory:", embedder: Embedder = hashedEmbedder) {
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    const { DatabaseSync } = loadSqlite();
    this.db = new DatabaseSync(file);
    this.embedder = embedder;
    applySchema(this.db, file !== ":memory:");
    this.people = new PeopleStore(this.db);
    this.knowledge = new KnowledgeStore(this.db, this.people);
    this.social = new SocialStore(this.db, this.people);
    this.careers = new CareerStore(this.db, this.people);
    this.beasts = new BeastStore(this.db);
    this.farm = new FarmStore(this.db);
    this.marks = new MarkStore(this.db);
    this.jobs = new JobStore(this.db);
    this.notables = new NotableStore(this.db);
    this.goods = new GoodsStore(this.db);
    this.records = new RecordStore(this.db);
    this.book = new MemoryBookStore(this.db);
    this.defs = new DefStore(this.db);
    this.defs.seed();
    this.tuning = new TuningStore(this.db);
    this.realmRows = new RealmStore(this.db);
  }

  close(): void {
    this.db.close();
  }

  /** A new world: forget the old one's history and people. */
  reset(): void {
    this.people.clear();
    this.knowledge.dropCache();
    this.social.dropCache();
    this.careers.dropCache();
    this.beasts.dropCache();
    this.farm.dropCache();
    this.marks.dropCache();
    this.jobs.dropCache();
    this.notables.dropCache();
    this.goods.dropCache();
    this.records.dropCache();
    this.book.dropCache();
    this.atCache.clear();
    this.db.exec("DELETE FROM records; DELETE FROM event_causes; DELETE FROM stories; DELETE FROM metrics_daily; DELETE FROM drama_log; DELETE FROM callbacks; DELETE FROM life_memories; DELETE FROM snapshots; DELETE FROM notable_items; DELETE FROM jobs; DELETE FROM parties; DELETE FROM household_goods; DELETE FROM marks; DELETE FROM plots; DELETE FROM sowings; DELETE FROM field_events; DELETE FROM plot_years; DELETE FROM beasts; DELETE FROM events; DELETE FROM memories; DELETE FROM director_log; DELETE FROM relationships; DELETE FROM knowledge; DELETE FROM grievances; DELETE FROM ambitions; DELETE FROM jobs_held; DELETE FROM site_days; DELETE FROM site_seq; DELETE FROM model_calls; DELETE FROM meta; DELETE FROM inputs; DELETE FROM journal_start; DELETE FROM defs; DELETE FROM def_history; DELETE FROM tuning; DELETE FROM tuning_history; DELETE FROM realm_rows;");
    this.realmRows.clear();
    this.defs.seed();
    catalog.reloadIf(this.defs);
    reloadTuningIf(this.tuning);
  }

  // ---- The save's commit point (N18) ----

  /** Write the pending people and `meta.save_tick = tick` in one transaction. The save file follows (game/save.ts). */
  commit(tick: number, realm?: object): void {
    // The realm's rows go in the same transaction as the people and the tick: one moment (N95 step 6).
    this.people.transaction(() => {
      if (realm) timed("realm.write", () => this.realmRows.write(realm));
      timed("flush", () => this.people.flush(tick));
    });
  }

  /** The realm as the last commit wrote it (null: none here). */
  readRealm(): Record<string, unknown> | null {
    return this.realmRows.read();
  }

  /** The tick the last commit stored, or null. */
  savedTick(): number | null {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = 'save_tick'").get() as { value: string } | undefined;
    return row ? Number(row.value) : null;
  }

  /** Every row of a table in primary key order: the world hash, export and tests read this. */
  dumpTable(table: TableName): Array<Record<string, unknown>> {
    // The catalog: only the kinds this world made or changed (N95 step 4); the starting pack is the same in every world.
    if (table === "defs") return this.db.prepare(`SELECT ${TABLES.defs.join(", ")} FROM defs WHERE ${OWN} ORDER BY ${ORDER_BY.defs}`).all() as Array<Record<string, unknown>>;
    const rows = this.db.prepare(`SELECT * FROM ${table} ORDER BY ${ORDER_BY[table]}`).all() as Array<Record<string, unknown>>;
    if (table === "people" && this.people.pending > 0) {
      // People changed since the last flush are part of the world as it is.
      const now = new Map(rows.map((r) => [String(r.id), r]));
      // As the database would hold them: exactly its columns, a missing cell null (an export must read back, a hash must match a restore).
      for (const r of this.people.pendingRows()) now.set(r.id, Object.fromEntries(TABLES.people.map((c) => [c, (r as unknown as Record<string, unknown>)[c] ?? null])));
      return [...now.values()].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
    }
    if (table === "site_seq") {
      const now = new Map(rows.map((r) => [String(r.site), r]));
      for (const q of this.people.pendingSeqs()) now.set(q.site, { ...q });
      return [...now.values()].sort((a, b) => (String(a.site) < String(b.site) ? -1 : 1));
    }
    if (table === "site_days") {
      const now = new Map(rows.map((r) => [`${r.site}|${r.day}`, r]));
      for (const d of this.people.pendingDays()) now.set(`${d.site}|${d.day}`, { ...d });
      return [...now.values()].filter((r) => Number(r.day) >= this.people.pruning).sort((a, b) => (String(a.site) < String(b.site) ? -1 : String(a.site) > String(b.site) ? 1 : Number(a.day) - Number(b.day)));
    }
    return rows;
  }

  /** Replace a table's rows (import). Runs in the caller's transaction. */
  replaceTable(table: TableName, columns: readonly string[], rows: Array<Record<string, unknown>>): void {
    this.people.transaction(() => {
      this.db.exec(`DELETE FROM ${table}`);
      const st = this.db.prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
      for (const r of rows) st.run(...(columns.map((c) => r[c] ?? null) as Array<string | number | null>));
    });
    if (table === "people") this.people.dropCache();
    if (table === "knowledge") this.knowledge.dropCache();
    if (table === "relationships" || table === "grievances") this.social.dropCache();
    if (table === "beasts") this.beasts.dropCache();
    if (table === "plots" || table === "sowings" || table === "field_events" || table === "plot_years") this.farm.dropCache();
    if (table === "ambitions" || table === "jobs_held") this.careers.dropCache();
    if (table === "marks") this.marks.dropCache();
    if (table === "jobs" || table === "parties") this.jobs.dropCache();
    if (table === "notable_items") this.notables.dropCache();
    if (table === "household_goods") this.goods.dropCache();
    if (table === "records") this.records.dropCache();
    if (table === "life_memories") this.book.dropCache();
    if (table === "tuning") reloadTuningIf(this.tuning);
    if (table === "defs") {
      // The world's own kinds came in; the starting pack goes back under them.
      this.defs.seed();
      catalog.reloadIf(this.defs);
    }
  }

  /** Set a `meta` value. */
  setMeta(key: string, value: string): void {
    this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
  }

  meta(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  // ---- Events ----

  /** Keep an event for good (insert, or update who knows it). */
  private archive: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private causeRow: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private archivedQ: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private causesQ: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private effectsQ: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private dayQ: ReturnType<DatabaseSyncType["prepare"]> | null = null;
  private readonly adhoc = new Map<string, ReturnType<DatabaseSyncType["prepare"]>>();

  archiveEvent(e: GameEvent): void {
    // Gossip archives an event again each time it spreads (its known_by grows): only the first time is it remembered (N80).
    this.archivedQ ??= this.db.prepare("SELECT 1 FROM events WHERE id = ?");
    const again = !!this.archivedQ.get(e.id);
    this.archive ??= this.db.prepare(
      `INSERT INTO events (id, day, hour, kind, actor, target, details, importance, place, witnesses, known_by, why, caused_by, site, kingdom, seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET known_by = excluded.known_by`,
    );
    const row = { id: e.id, day: e.day, hour: e.hour, kind: e.kind, actor: e.actor, target: e.target, details: e.details, importance: e.importance, place: e.place ?? null, witnesses: JSON.stringify(e.witnesses ?? []), known_by: JSON.stringify(e.knownBy ?? []), why: e.why ?? null, caused_by: e.causedBy ? JSON.stringify(e.causedBy) : null, site: e.site ?? null, kingdom: e.kingdom ?? null, seq: seqOf(e.id) };
    this.archive.run(row.id, row.day, row.hour, row.kind, row.actor, row.target, row.details, row.importance, row.place, row.witnesses, row.known_by, row.why, row.caused_by, row.site, row.kingdom, row.seq);
    this.holdAt(row, again);
    // N20: each cause a row, so walking forward (what did this cause?) is one indexed query. Never an event its own cause.
    if (e.causedBy?.length) {
      this.causeRow ??= this.db.prepare("INSERT OR IGNORE INTO event_causes (ref, cause) VALUES (?, ?)");
      for (const c of e.causedBy) if (c && c !== e.id) this.causeRow.run(e.id, c);
    }
    // N80: the people it happened to remember it (and their nearest kin, and what it does to them).
    if (!again) timed("memory.remember", () => rememberLifeEvent(this, e));
  }

  /** N20: a cause for a ref that isn't an event (a secret began with the crime or the night it hides), so a chain walks back through it. */
  linkCause(ref: string, cause: string): void {
    if (!cause || cause === ref) return;
    this.causeRow ??= this.db.prepare("INSERT OR IGNORE INTO event_causes (ref, cause) VALUES (?, ?)");
    this.causeRow.run(ref, cause);
  }

  /** N20: what an event was caused by, and what it caused (event ids, or other refs a cause may be: a feud, a secret). */
  causesOf(ref: string): string[] {
    this.causesQ ??= this.db.prepare("SELECT cause FROM event_causes WHERE ref = ? ORDER BY cause");
    return (this.causesQ.all(ref) as Array<{ cause: string }>).map((r) => r.cause);
  }

  effectsOf(ref: string): string[] {
    this.effectsQ ??= this.db.prepare("SELECT ref FROM event_causes WHERE cause = ? ORDER BY ref");
    return (this.effectsQ.all(ref) as Array<{ ref: string }>).map((r) => r.ref);
  }

  /** Events of one day (N20's story detector and liveness metrics), oldest first. */
  eventsOfDay(day: number): GameEvent[] {
    this.dayQ ??= this.db.prepare("SELECT * FROM events WHERE day = ? ORDER BY hour, seq, id");
    return (this.dayQ.all(day) as Array<Record<string, unknown>>).map(rowToEvent);
  }

  /** N20: the database's own prepared statement for a table of its own (stories, metrics, the drama log). */
  sql(text: string) {
    let q = this.adhoc.get(text);
    if (!q) this.adhoc.set(text, (q = this.db.prepare(text)));
    return q;
  }

  /** Events newest first, optionally only those after a cursor, or involving someone or somewhere (the admin view: reads only). */
  recentEvents(opts: { limit?: number; person?: string; place?: string; minImportance?: number; noLives?: boolean } = {}): GameEvent[] {
    const where: string[] = [];
    if (opts.noLives) where.push("id NOT LIKE 'l%'");
    const args: Array<string | number> = [];
    if (opts.person) {
      where.push("(actor = ? OR target = ?)");
      args.push(opts.person, opts.person);
    }
    if (opts.place) {
      where.push("place = ?");
      args.push(opts.place);
    }
    if (opts.minImportance !== undefined) {
      where.push("importance >= ?");
      args.push(opts.minImportance);
    }
    const rows = this.db.prepare(`SELECT * FROM events ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY day DESC, hour DESC, seq DESC, rowid DESC LIMIT ?`).all(...args, opts.limit ?? 500) as Array<Record<string, unknown>>;
    return rows.map(rowToEvent);
  }

  /** The kind, actor, details and place of every event of these kinds after a day (balance reports: the numbers of births, deaths and weddings). */
  eventsOfKinds(kinds: readonly string[], afterDay: number): Array<{ kind: string; actor: string; details: string; site: string | null; day: number }> {
    return this.sql(`SELECT kind, actor, details, site, day FROM events WHERE day > ? AND kind IN (${kinds.map(() => "?").join(", ")})`).all(afterDay, ...kinds) as Array<{ kind: string; actor: string; details: string; site: string | null; day: number }>;
  }

  /** A place's events of some kinds on a day, whole (N26J: the crimes seen there that day). */
  eventsAt(site: string, day: number, kinds: readonly string[]): GameEvent[] {
    const key = `${site}|${day}`;
    let rows = this.atCache.get(key);
    if (!rows) {
      if (this.atCache.size > 4000) this.atCache.clear();
      rows = this.sql("SELECT * FROM events WHERE site = ? AND day = ? ORDER BY rowid").all(site, day) as Array<Record<string, unknown>>;
      this.atCache.set(key, rows);
    }
    const want = new Set(kinds);
    const hit: Array<[Record<string, unknown>, number]> = [];
    rows.forEach((r, i) => { if (want.has(String(r.kind))) hit.push([r, i]); });
    // As SQL's ORDER BY hour, seq, rowid (a missing seq first); rows are held in rowid order.
    hit.sort(([a, i], [b, j]) => Number(a.hour) - Number(b.hour) || seqRank(a.seq) - seqRank(b.seq) || i - j);
    return hit.map(([r]) => rowToEvent(r));
  }

  /** eventsAt's rows, a place and day at a time, as archived (kept in step by archiveEvent; cleared by reset). */
  private readonly atCache = new Map<string, Array<Record<string, unknown>>>();

  private holdAt(row: Record<string, unknown> & { id: string; site: string | null; day: number; known_by: string }, again: boolean): void {
    if (row.site === null) return;
    const rows = this.atCache.get(`${row.site}|${row.day}`);
    if (!rows) return;
    if (!again) { rows.push(row); return; }
    // ON CONFLICT: only known_by changes.
    const held = rows.find((r) => r.id === row.id);
    if (held) held.known_by = row.known_by;
  }

  /** The deeds townsfolk chose to do on a day in a place (N38): who did what to whom, in the order they were made. */
  choiceDeeds(site: string, day: number): Array<{ kind: string; actor: string; target: string }> {
    return this.sql(`SELECT kind, actor, target FROM events WHERE site = ? AND day = ? AND id LIKE '%-choice:%' ORDER BY hour, id`).all(site, day) as Array<{ kind: string; actor: string; target: string }>;
  }

  /** How many events of a kind had someone as their target between two days (after `after`, before `before`): no limit, so whatever
   * else happened to them, or in what order other places' days were worked out, the answer is the same. */
  countTargeted(who: string, kind: string, after: number, before: number): number {
    const row = this.sql("SELECT COUNT(*) AS n FROM events WHERE target = ? AND kind = ? AND day > ? AND day < ?").get(who, kind, after, before) as { n: number };
    return row.n;
  }

  /** The latest `limit` events involving someone (as actor or target), oldest first. */
  eventsAbout(who: string, limit = 100): GameEvent[] {
    const rows = this
      .sql(`SELECT * FROM (SELECT *, rowid AS rid FROM events WHERE actor = ? OR target = ? ORDER BY day DESC, hour DESC, seq DESC, rowid DESC LIMIT ?) ORDER BY day, hour, seq, rid`)
      .all(who, who, limit) as Array<Record<string, unknown>>;
    return rows.map(rowToEvent);
  }

  /** One event from the archive. */
  eventById(id: string): GameEvent | null {
    const row = this.sql("SELECT * FROM events WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    return row ? rowToEvent(row) : null;
  }

  eventCount(): number {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM events").get() as { n: number }).n);
  }

  // ---- Memories (recall by meaning) ----

  async addMemory(npc: string, day: number, kind: string, text: string, importance: number): Promise<void> {
    const [vector] = await this.embedder.embed([text]);
    this.db.prepare(`INSERT INTO memories (npc, day, kind, text, importance, embedder, vector) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(npc, day, kind, text, importance, this.embedder.name, JSON.stringify(vector));
  }

  /** An NPC's memories closest in meaning to `query`, best first, above the embedder's bar. */
  async recall(npc: string, query: string, k = 2): Promise<MemoryRow[]> {
    const rows = this.db.prepare(`SELECT id, npc, day, kind, text, importance, vector FROM memories WHERE npc = ? AND embedder = ?`).all(npc, this.embedder.name) as unknown as Array<MemoryRow & { vector: string }>;
    if (rows.length === 0) return [];
    const [q] = await this.embedder.embed([query]);
    return rows
      .map(({ vector, ...r }) => ({ ...r, score: cosine(q!, JSON.parse(vector) as number[]) }))
      .filter((r) => r.score >= recallBar(this.embedder.name))
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }

  /**
   * Keep an NPC's memories to `keep`: the least important and oldest of their reflections go first (N25b: each life review adds one),
   * then the oldest of the rest. Recall stays quick however long a talker lives.
   */
  pruneMemories(npc: string, keep = 400): number {
    const n = this.memoryCount(npc);
    if (n <= keep) return 0;
    const drop = this.db.prepare("SELECT id FROM memories WHERE npc = ? ORDER BY (kind = 'reflection') DESC, importance ASC, day ASC LIMIT ?").all(npc, n - keep) as Array<{ id: number }>;
    const del = this.db.prepare("DELETE FROM memories WHERE id = ?");
    for (const { id } of drop) del.run(id);
    return drop.length;
  }

  // ---- Life reviews (N25b) ----

  /** One life review's record: what it was given (by hash), what was proposed, and what was applied, clipped and rejected, with reasons. */
  logReview(r: { who: string; day: number; by: "model" | "code"; shock?: string; inputHash: string; proposal: unknown; applied: unknown; clipped: unknown; rejected: unknown }): void {
    this.db
      .prepare("INSERT INTO life_reviews (who, day, by, shock, input_hash, proposal, applied, clipped, rejected) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(r.who, r.day, r.by, r.shock ?? null, r.inputHash, JSON.stringify(r.proposal), JSON.stringify(r.applied), JSON.stringify(r.clipped), JSON.stringify(r.rejected));
  }

  /** A person's reviews, newest first. */
  reviewsOf(who: string, limit = 20): Array<{ id: number; day: number; by: string; shock: string | null; proposal: unknown; applied: unknown; clipped: unknown; rejected: unknown }> {
    const rows = this.db.prepare("SELECT id, day, by, shock, proposal, applied, clipped, rejected FROM life_reviews WHERE who = ? ORDER BY id DESC LIMIT ?").all(who, limit) as unknown as Array<Record<string, string | number | null>>;
    const parse = (s: string | number | null) => (typeof s === "string" ? JSON.parse(s) : null);
    return rows.map((r) => ({ id: Number(r.id), day: Number(r.day), by: String(r.by), shock: r.shock === null ? null : String(r.shock), proposal: parse(r.proposal as string), applied: parse(r.applied as string), clipped: parse(r.clipped as string), rejected: parse(r.rejected as string) }));
  }

  /** How many reviews have been made (all, or by one kind of reviewer). */
  reviewCount(by?: "model" | "code"): number {
    const row = by ? this.db.prepare("SELECT COUNT(*) AS n FROM life_reviews WHERE by = ?").get(by) : this.db.prepare("SELECT COUNT(*) AS n FROM life_reviews").get();
    return Number((row as { n: number }).n);
  }

  memoryCount(npc?: string): number {
    const row = npc ? this.db.prepare("SELECT COUNT(*) AS n FROM memories WHERE npc = ?").get(npc) : this.db.prepare("SELECT COUNT(*) AS n FROM memories").get();
    return Number((row as { n: number }).n);
  }

  // ---- Model calls (N19) ----

  /** Keep one model call: what it was for, how long it took, and whether it was dropped. */
  logModelCall(c: ModelCall): void {
    this.db.prepare("INSERT INTO model_calls (day, kind, ms, prompt_tokens, reply_tokens, dropped, retry, failed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(c.day, c.kind, Math.round(c.ms * 10) / 10, c.promptTokens, c.replyTokens, c.dropped ? 1 : 0, c.retry ? 1 : 0, c.failed ? 1 : 0);
  }

  /** Calls by kind for one game day (or every day): completed, dropped, average ms. */
  modelCallStats(day?: number): Array<{ kind: string; calls: number; dropped: number; avgMs: number }> {
    const rows = this.db
      .prepare(`SELECT kind, SUM(CASE WHEN dropped = 0 AND failed = 0 AND retry = 0 THEN 1 ELSE 0 END) AS calls, SUM(dropped) AS dropped, AVG(CASE WHEN dropped = 0 AND failed = 0 THEN ms END) AS avg FROM model_calls ${day === undefined ? "" : "WHERE day = ?"} GROUP BY kind ORDER BY kind`)
      .all(...(day === undefined ? [] : [day])) as Array<Record<string, unknown>>;
    return rows.map((r) => ({ kind: String(r.kind), calls: Number(r.calls ?? 0), dropped: Number(r.dropped ?? 0), avgMs: Math.round(Number(r.avg ?? 0)) }));
  }

  // ---- The director ----

  logDirector(e: DirectorLogEntry): void {
    this.db.prepare(`INSERT INTO director_log (day, kind, ok, reason, proposal, event) VALUES (?, ?, ?, ?, ?, ?)`).run(e.day, e.kind, e.ok ? 1 : 0, e.reason, e.proposal, e.event ?? null);
  }

  /** Every decision the director's proposals got, oldest first. */
  directorEntries(): DirectorLogEntry[] {
    const rows = this.db.prepare("SELECT day, kind, ok, reason, proposal, event FROM director_log ORDER BY id").all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({ day: Number(r.day), kind: r.kind as DirectorLogEntry["kind"], ok: Number(r.ok) === 1, reason: String(r.reason), proposal: String(r.proposal), ...(r.event ? { event: String(r.event) } : {}) }));
  }

  directorStats(): { accepted: number; rejected: number } {
    const row = this.db.prepare("SELECT SUM(ok) AS a, COUNT(*) AS n FROM director_log").get() as { a: number | null; n: number };
    return { accepted: Number(row.a ?? 0), rejected: Number(row.n) - Number(row.a ?? 0) };
  }
}

/** The sequence number in an event id (`e<day>-<hour>-<seq>`), for ordering events within an hour. */
function seqOf(id: string): number | null {
  const m = /-(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** SQLite sorts a missing seq before any number. */
function seqRank(v: unknown): number {
  return v === null || v === undefined ? -Infinity : Number(v);
}

function rowToEvent(r: Record<string, unknown>): GameEvent {
  return {
    id: String(r.id),
    day: Number(r.day),
    hour: Number(r.hour),
    kind: r.kind as GameEvent["kind"],
    actor: String(r.actor),
    target: String(r.target),
    details: String(r.details),
    importance: Number(r.importance),
    ...(r.place ? { place: String(r.place) } : {}),
    ...(r.why ? { why: String(r.why) } : {}),
    ...(r.caused_by ? { causedBy: JSON.parse(String(r.caused_by)) as string[] } : {}),
    ...(r.site ? { site: String(r.site) } : {}),
    ...(r.kingdom ? { kingdom: String(r.kingdom) } : {}),
    witnesses: JSON.parse(String(r.witnesses ?? "[]")) as string[],
    knownBy: JSON.parse(String(r.known_by ?? "[]")) as string[],
  };
}
