import type { WorldStore } from "../db.js";
import type { GameEvent } from "../events.js";
import type { Realm, RealmNews } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The daily chronicle (N92 A1). The realm keeps only its latest 200 pieces of news, so once a day the news of the last days is copied, a
 * line each, into a record per day (`chron:<day>`, kind `chronicle`) that is kept for good. The chronicle of a day is that, with the day's
 * events of note from the event log (which is kept whole) and the N20 stories that came to a head that day. Read with filters by kingdom,
 * place and kind; nothing here changes the world but its own records.
 */
export interface ChronLine {
  /** `n:<news id>` or `e:<event id>` (the refs the player's knowledge uses), or `s:<story id>`. */
  ref: string;
  day: number;
  kind: string;
  text: string;
  importance: number;
  site: string | null;
  /** Figure ids or person ids in it. */
  people?: string[];
}

interface ChronDay {
  day: number;
  lines: ChronLine[];
}

export const CHRONICLE_KIND = "chronicle";
export const chronId = (day: number) => `chron:${day}`;
/** News older than this many days that was not yet copied is let go (a lazy place's catch-up writes within a day or two). */
export const COPY_DAYS = knob("chronicle.copy_days", 30, [0, 120], "News older than this many days that was not yet copied is let go (a lazy place's catch-up writes within a day or two).", { int: true });
/** Events of at least this importance go into the chronicle. */
export const EVENT_NOTE = knob("chronicle.event_note", 6, [0, 24], "Events of at least this importance go into the chronicle.", { int: true });
/** Lines of events a day, at most (the most important first). */
export const EVENTS_A_DAY = knob("chronicle.events_a_day", 40, [0, 160], "Lines of events a day, at most (the most important first).", { int: true });

const lineOfNews = (n: RealmNews): ChronLine => ({ ref: `n:${n.id}`, day: n.day, kind: n.kind, text: n.text, importance: n.importance, site: n.at, ...(n.people?.length ? { people: n.people } : {}) });

/** Copy the realm's news of the last days into the kept chronicle (run once a day by chronicle/day.ts). */
export function chronicleCopyDay(realm: Realm, store: WorldStore, day: number): number {
  const byDay = new Map<number, RealmNews[]>();
  for (const n of realm.news) if (n.day >= day - COPY_DAYS() && n.day <= day) byDay.set(n.day, [...(byDay.get(n.day) ?? []), n]);
  let added = 0;
  for (const [d, news] of [...byDay].sort((a, b) => a[0] - b[0])) {
    const rec = store.records.get<ChronDay>(chronId(d));
    const have = new Set((rec?.data.lines ?? []).map((l) => l.ref));
    const fresh = news.filter((n) => !have.has(`n:${n.id}`)).map(lineOfNews);
    if (fresh.length === 0) continue;
    added += fresh.length;
    const lines = [...(rec?.data.lines ?? []), ...fresh].sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
    store.records.put<ChronDay>({ id: chronId(d), kind: CHRONICLE_KIND, site: null, a: null, b: null, data: { day: d, lines }, since: d, status: "kept", ended: d });
  }
  return added;
}

/** The kept news of a day. */
export const keptNews = (store: Pick<WorldStore, "records">, day: number): ChronLine[] => store.records.get<ChronDay>(chronId(day))?.data.lines ?? [];

/** A kept or current piece of news by id (`n:<id>` or the bare id), for the player's chronicle and the cause tree. */
export function newsLine(realm: Realm, store: Pick<WorldStore, "records"> | undefined, ref: string, day?: number): ChronLine | null {
  const id = ref.replace(/^n:/, "");
  const now = realm.news.find((n) => n.id === id);
  if (now) return lineOfNews(now);
  if (store && day !== undefined) return keptNews(store, day).find((l) => l.ref === `n:${id}`) ?? null;
  return null;
}

export interface ChronicleQuery {
  /** Days, newest last: from and to (inclusive). */
  from: number;
  to: number;
  site?: string;
  kingdom?: string;
  kind?: string;
  minImportance?: number;
  /** Lines at most (the newest kept). */
  limit?: number;
}

const lineOfEvent = (e: GameEvent): ChronLine => ({ ref: `e:${e.id}`, day: e.day, kind: e.kind, text: e.details, importance: e.importance, site: e.site ?? null, people: [e.actor, e.target].filter(Boolean) });

/** The events of note in a span of days (from the event log, which is kept whole), most important first within each day. */
export function notableEvents(store: Pick<WorldStore, "sql">, from: number, to: number, min = EVENT_NOTE(), site?: string): ChronLine[] {
  const rows = (site
    ? store.sql("SELECT * FROM events WHERE site = ? AND day >= ? AND day <= ? AND importance >= ? ORDER BY day, importance DESC, id").all(site, from, to, min)
    : store.sql("SELECT * FROM events WHERE day >= ? AND day <= ? AND importance >= ? ORDER BY day, importance DESC, id").all(from, to, min)) as Array<Record<string, unknown>>;
  const perDay = new Map<number, number>();
  const out: ChronLine[] = [];
  for (const r of rows) {
    const d = Number(r.day);
    const n = perDay.get(d) ?? 0;
    if (n >= EVENTS_A_DAY()) continue;
    perDay.set(d, n + 1);
    out.push(lineOfEvent({ id: String(r.id), day: d, hour: Number(r.hour), kind: r.kind as GameEvent["kind"], actor: String(r.actor ?? ""), target: String(r.target ?? ""), details: String(r.details ?? ""), importance: Number(r.importance), ...(r.site ? { site: String(r.site) } : {}) }));
  }
  return out;
}

/** The chronicle of a span of days, filtered, newest day first and the most important first within a day. Read-only. */
export function chronicleLines(realm: Realm, store: WorldStore, q: ChronicleQuery): ChronLine[] {
  const min = q.minImportance ?? 0;
  const lines: ChronLine[] = [];
  const seen = new Set<string>();
  const push = (l: ChronLine) => {
    if (seen.has(l.ref)) return;
    seen.add(l.ref);
    lines.push(l);
  };
  for (let d = q.to; d >= q.from; d--) for (const l of keptNews(store, d)) push(l);
  // News not copied yet (today's, or with the chronicle switched off).
  for (const n of realm.news) if (n.day >= q.from && n.day <= q.to) push(lineOfNews(n));
  for (const l of notableEvents(store, q.from, q.to, Math.max(EVENT_NOTE(), min), q.site)) push(l);
  const inKingdom = (site: string | null) => !!site && realm.settlements[site]?.kingdom === q.kingdom;
  const keep = lines.filter((l) => l.importance >= min && (!q.site || l.site === q.site) && (!q.kingdom || inKingdom(l.site)) && (!q.kind || l.kind === q.kind));
  keep.sort((a, b) => b.day - a.day || b.importance - a.importance || (a.ref < b.ref ? -1 : 1));
  return q.limit ? keep.slice(0, q.limit) : keep;
}

/** The kinds in a span, for the filter. */
export const chronicleKinds = (lines: ChronLine[]): string[] => [...new Set(lines.map((l) => l.kind))].sort();
