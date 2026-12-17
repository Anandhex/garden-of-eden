import type { DatabaseSync, StatementSync } from "node:sqlite";

/**
 * The memory book (N80): what each person remembers of their own life, a row per memory in `life_memories`. Every person has one, not
 * only the talkers: a townsperson remembers their wedding, their son's birth, the night the raiders came and who struck them in the
 * market. Rows are written by code as things happen (game/people/memories.ts) and read by the life reviews, the choice menu and the model's
 * prompt. A person keeps at most MEMORY_CAP: past it, the one that weighs least now (importance, faded by age) is forgotten.
 */
export interface LifeMemoryRow {
  /** `<who>|<ref or key>`: one memory per person per thing. */
  id: string;
  who: string;
  day: number;
  /** The event kind behind it ("death", "marriage", "attacked"...), or "chapter" for a month folded into a line. */
  kind: string;
  /** The person it is about (a row id), when it is about someone. */
  about: string | null;
  /** The event (`e:<id>`) or other ref it came from. */
  ref: string | null;
  text: string;
  /** 1..10 when made. */
  importance: number;
  /** -1 bad for them, 0 neither, 1 good. */
  valence: number;
  /** How they know it: did (they did it), done-to, saw, kin (it happened to family), told (heard it), inherited (a parent's memory). */
  source: string;
}

export const MEMORY_CAP = 40;
/** Days for a memory to fade to half its weight; a bad one lasts longer, the good fade sooner. */
export const MEMORY_HALF_LIFE = { bad: 90, other: 45 } as const;

/** How much a memory weighs on a day: importance, faded by age. Chapters (a month's summary) fade slowest. */
export function memoryWeightOn(m: Pick<LifeMemoryRow, "importance" | "day" | "valence" | "kind">, day: number): number {
  const half = m.kind === "chapter" ? MEMORY_HALF_LIFE.bad * 2 : m.valence < 0 ? MEMORY_HALF_LIFE.bad : MEMORY_HALF_LIFE.other;
  return m.importance * 0.5 ** (Math.max(0, day - m.day) / half);
}

export class MemoryBookStore {
  private readonly statements = new Map<string, StatementSync>();

  constructor(private readonly db: DatabaseSync) {}

  /** A person's memories as read last, until one of theirs is written or forgotten (the choice day and the look back read them daily). */
  private readonly byWho = new Map<string, LifeMemoryRow[]>();

  private sql(text: string): StatementSync {
    let st = this.statements.get(text);
    if (!st) this.statements.set(text, (st = this.db.prepare(text)));
    return st;
  }

  /** Keep a memory (the same id again replaces it). Past the cap, the weakest goes. */
  add(m: LifeMemoryRow): void {
    this.byWho.delete(m.who);
    this.dropAnswersFor(m.day);
    this.sql(
      `INSERT INTO life_memories (id, who, day, kind, about, ref, text, importance, valence, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET day = excluded.day, kind = excluded.kind, text = excluded.text, importance = MAX(importance, excluded.importance), valence = excluded.valence, source = excluded.source`,
    ).run(m.id, m.who, m.day, m.kind, m.about, m.ref, m.text, Math.round(m.importance * 100) / 100, m.valence, m.source);
    const n = (this.sql("SELECT COUNT(*) AS n FROM life_memories WHERE who = ?").get(m.who) as { n: number }).n;
    if (n <= MEMORY_CAP) return;
    const rows = this.of(m.who);
    const weakest = rows
      .map((r) => ({ id: r.id, w: memoryWeightOn(r, m.day) }))
      .sort((a, b) => a.w - b.w || (a.id < b.id ? -1 : 1))
      .slice(0, n - MEMORY_CAP);
    for (const x of weakest) this.sql("DELETE FROM life_memories WHERE id = ?").run(x.id);
    this.byWho.delete(m.who);
  }

  /** Everything a person remembers, oldest first. */
  of(who: string): LifeMemoryRow[] {
    let rows = this.byWho.get(who);
    if (!rows) {
      if (this.byWho.size > 50_000) this.byWho.clear();
      rows = this.sql("SELECT * FROM life_memories WHERE who = ? ORDER BY day, id").all(who) as unknown as LifeMemoryRow[];
      this.byWho.set(who, rows);
    }
    // A copy of the list (its rows are not to be changed): the caller may sort or cut it.
    return rows.slice();
  }

  /** What weighs on them most today, strongest first. With `before`, only memories made before that day (what a place's day may read). */
  strongest(who: string, day: number, n: number, before = Infinity): LifeMemoryRow[] {
    return this.of(who)
      .filter((m) => m.day < before)
      .map((m) => ({ m, w: memoryWeightOn(m, day) }))
      .sort((a, b) => b.w - a.w || (a.m.id < b.m.id ? -1 : 1))
      .slice(0, n)
      .map((x) => x.m);
  }

  /** Forget some memories (folded into a chapter). */
  forget(ids: readonly string[], who?: string): void {
    for (const id of ids) this.sql("DELETE FROM life_memories WHERE id = ?").run(id);
    // Whose they were, when the caller says; else every list held is let go.
    if (ids.length > 0) {
      if (who !== undefined) this.byWho.delete(who);
      else this.byWho.clear();
    }
  }

  /**
   * Everyone with a bad memory (done to them, or to their kin) about a person, made on a day from `since` to before `until`: those with
   * something to decide. Never today's (a place worked out later must see what one worked out on the day saw).
   */
  wronged(since: number, until: number): Set<string> {
    return this.once(`w:${since}:${until}`, () => new Set((this.sql("SELECT DISTINCT who FROM life_memories WHERE day >= ? AND day < ? AND valence < 0 AND about IS NOT NULL AND source IN ('done-to', 'kin')").all(since, until) as Array<{ who: string }>).map((r) => r.who)));
  }

  /** Everyone with a bad memory of at least `min` from that day, done to them or their kin: a shock (N80's look back, the night after). */
  shockedOn(day: number, min: number): Set<string> {
    return this.once(`s:${day}:${min}`, () => new Set((this.sql("SELECT DISTINCT who FROM life_memories WHERE day = ? AND valence < 0 AND importance >= ? AND source IN ('done-to', 'kin')").all(day, min) as Array<{ who: string }>).map((r) => r.who)));
  }

  /**
   * The day-level questions (who was wronged lately, who had a shock) are asked by every place's day: the realm's whole book over a month,
   * a thousand times a day. They ask only about days before today, which no place's day writes any more, so each is answered once.
   */
  private readonly answers = new Map<string, Set<string>>();
  /**
   * A memory written for a day an answer covers lets that answer go. A lazy place caught up after the realm's day (N25.9) writes its
   * people's memories of days already asked about: kept, the answer missed their shocks and wrongs, and the caught-up place's people
   * didn't look back on them (nightly n25 seeds 1 and 12, 2026-12-17: a row's temper never moved).
   */
  private dropAnswersFor(day: number): void {
    for (const key of [...this.answers.keys()]) {
      const [kind, a, b] = key.split(":");
      const hit = kind === "s" ? Number(a) === day : kind === "w" ? day >= Number(a) && day < Number(b) : true;
      if (hit) this.answers.delete(key);
    }
  }
  private once(key: string, ask: () => Set<string>): Set<string> {
    let got = this.answers.get(key);
    if (!got) {
      if (this.answers.size > 16) this.answers.clear();
      this.answers.set(key, (got = ask()));
    }
    return got;
  }

  /** Forget the day-level answers (a reset, a snapshot restored, an import). */
  dropCache(): void {
    this.answers.clear();
    this.byWho.clear();
  }

  has(id: string): boolean {
    return !!this.sql("SELECT 1 FROM life_memories WHERE id = ?").get(id);
  }
}
