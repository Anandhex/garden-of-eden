import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { capList, peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Heartbeats (N92 A5 and A11): each system says it is alive by something it already writes. A beat is read from what is there (event kinds
 * in the event log, `realm.stats` counters, realm news kinds), or given straight with `heartbeat(realm, key)` by a system that has none of
 * those (the economy's prices moving). Once a day the realm's day counts yesterday's beats (one grouped query over one day of the event
 * log, the counters' change, the news of the day) into this year's tally and a short window of days. The admin's red and green board and the
 * bounds card read it. Nothing here changes any rule: it only counts.
 *
 * To plug in a system: `registerHeartbeat({ key, label, phase, stats: ["my_counter"], perYear: [lo, hi], quietDays })`, or call
 * `heartbeat(realm, "my-key")` where the thing happens (an unregistered key still shows on the board, with no bounds).
 */
export interface HeartbeatDef {
  key: string;
  label: string;
  /** The phase that owns it ("N25"), for the card. */
  phase: string;
  /** Event kinds (the event log) that are this beat. */
  events?: readonly string[];
  /** `realm.stats` keys; a trailing `*` takes every key with that start. */
  stats?: readonly string[];
  /** Realm news kinds. */
  news?: readonly string[];
  /** How many a year are expected: [low, high]. Per thousand people when `perPeople`, else for the whole realm. */
  perYear: readonly [number, number];
  perPeople?: boolean;
  /** Days without a beat before it is called quiet. */
  quietDays: number;
  /** Its system's switch: off means grey, not red. */
  on?: () => boolean;
  /** Fed only by `heartbeat()` from a system that may not exist yet: never beaten is grey ("waiting for its system"), not red. */
  optional?: boolean;
}

const so = config.society;

/** The systems known today. Other phases add theirs with `registerHeartbeat`. */
// A `var`, made on first use: phases that import this module in a cycle (game/works/build.ts) register before its body has run, and a
// `const` here would not exist yet for them ("Cannot access 'DEFS' before initialization").
// eslint-disable-next-line no-var
var DEFS: Map<string, HeartbeatDef> | undefined;
// A function declaration (hoisted), not a `const` arrow: it too must exist before this module's body has run.
function defsMap(): Map<string, HeartbeatDef> {
  return (DEFS ??= new Map());
}
export function registerHeartbeat(d: HeartbeatDef): void {
  defsMap().set(d.key, d);
}
export function heartbeatDefs(): HeartbeatDef[] {
  return [...(DEFS?.values() ?? [])];
}

for (const d of [
  { key: "weddings", label: "Weddings", phase: "N25", events: ["marriage"], perYear: [3, 60], perPeople: true, quietDays: 16 },
  { key: "births", label: "Births", phase: "N25", events: ["birth"], perYear: [5, 90], perPeople: true, quietDays: 12 },
  { key: "deaths", label: "Deaths", phase: "N25", events: ["death"], perYear: [3, 90], perPeople: true, quietDays: 12 },
  { key: "moves", label: "Households moving", phase: "N25", events: ["migration"], perYear: [0.5, 80], perPeople: true, quietDays: 48 },
  { key: "buildings", label: "Buildings and works started", phase: "N91", stats: ["buildings", "works_started", "projects"], perYear: [1, 400], quietDays: 48 },
  { key: "expeditions", label: "Expeditions", phase: "N63", stats: ["expeditions"], perYear: [0.5, 80], quietDays: 96, on: () => so.exploration },
  { key: "pleas", label: "Pleas answered", phase: "N81", stats: ["pleas_answered_*"], events: ["plea-answered"], perYear: [1, 2000], quietDays: 24, on: () => so.pleas },
  { key: "prices", label: "Prices moved", phase: "N94", perYear: [1, 100000], quietDays: 12, optional: true },
  { key: "feasts", label: "Feasts and fairs", phase: "N41/N87", events: ["feast", "fair", "tournament", "contest"], perYear: [1, 2000], quietDays: 24 },
  { key: "crime", label: "Thefts and crimes", phase: "N26J/N47", events: ["theft", "theft-caught", "crime", "caught-stealing"], perYear: [0.5, 120], perPeople: true, quietDays: 24 },
  { key: "feuds", label: "Feuds and rivalries", phase: "N45/N90", events: ["feud", "rivalry"], perYear: [0.5, 1000], quietDays: 48 },
  { key: "dreams", label: "Dreams taken and ended", phase: "N82", events: ["dream", "dream-won", "dream-failed"], perYear: [0.5, 1000], quietDays: 96, on: () => so.dreams },
  { key: "wars", label: "Wars begun", phase: "N13", stats: ["wars"], perYear: [0.1, 6], quietDays: 240 },
  { key: "heads", label: "Heads and rulers changed", phase: "N13/N75", stats: ["successions", "crownings"], events: ["succession"], perYear: [0.5, 200], quietDays: 96 },
  { key: "disasters", label: "Disasters", phase: "N62", news: ["disaster"], perYear: [0.2, 60], quietDays: 144, on: () => so.disasters },
  { key: "outbreaks", label: "Outbreaks", phase: "N61", events: ["outbreak"], news: ["outbreak"], perYear: [0.1, 40], quietDays: 240, on: () => so.epidemics },
  { key: "news", label: "Realm news of note", phase: "N13", news: ["*"], perYear: [20, 20000], quietDays: 4 },
] as HeartbeatDef[])
  registerHeartbeat(d);

/** Days kept in the window (a quarter of a year at 48 days). */
export const WINDOW = knob("chronicle.window", 12, [0, 48], "Days kept in the window (a quarter of a year at 48 days).", { int: true });
/** Years kept. */
export const YEARS_KEPT = 12;

export interface HeartbeatState {
  /** The day counting began. */
  first: number;
  /** The last day counted (yesterday, on the day it ran). */
  done: number;
  /** Beats given straight (`heartbeat()`), all time, by key. */
  beats: Record<string, number>;
  /** The counters' totals as last read, by `stats` key. */
  seen: Record<string, number>;
  /** The last day each key beat. */
  moved: Record<string, number>;
  /** Year → key → beats that year. */
  years: Record<string, Record<string, number>>;
  /** Key → beats of the last `WINDOW` days, oldest first. */
  window: Record<string, number[]>;
}

export const HEARTBEAT_KEY = "heartbeats";
export const peekHeartbeats = (realm: Realm): HeartbeatState | undefined => peekPart<HeartbeatState>(realm, HEARTBEAT_KEY);
const stateOf = (realm: Realm, day: number): HeartbeatState => societyPart<HeartbeatState>(realm, HEARTBEAT_KEY, () => ({ first: day, done: day - 1, beats: {}, seen: {}, moved: {}, years: {}, window: {} }));

export const yearOf = (day: number, perYear = config.daysPerYear): number => Math.floor((Math.max(1, day) - 1) / perYear) + 1;

/** A system beats (N92): call where the thing happens, when it has no event, counter or news of its own to be read by. */
export function heartbeat(realm: Realm, key: string, n = 1): void {
  if (!config.society.heartbeats) return;
  const st = stateOf(realm, realm.day);
  st.beats[key] = (st.beats[key] ?? 0) + n;
}

/** The counters a def reads, summed (a `*` key takes every counter with that start). */
function statTotal(realm: Realm, keys: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of keys) {
    if (k.endsWith("*")) {
      const pre = k.slice(0, -1);
      for (const [s, n] of Object.entries(realm.stats)) if (s.startsWith(pre)) out[s] = n;
    } else out[k] = realm.stats[k] ?? 0;
  }
  return out;
}

/**
 * The realm's day counts yesterday's beats (run once a day by chronicle/day.ts). One grouped query of one day of the event log, the news of
 * that day and the counters' change since the last read.
 */
export function heartbeatsDay(realm: Realm, store: Pick<WorldStore, "sql"> | undefined, day: number): void {
  const st = stateOf(realm, day);
  const d = day - 1;
  if (d < 1 || st.done >= d) return;
  st.done = d;
  const evs = new Map<string, number>();
  if (store) for (const r of store.sql("SELECT kind, COUNT(*) AS n FROM events WHERE day = ? GROUP BY kind").all(d) as Array<{ kind: string; n: number }>) evs.set(r.kind, Number(r.n));
  const news = new Map<string, number>();
  for (const n of realm.news) if (n.day === d) news.set(n.kind, (news.get(n.kind) ?? 0) + 1);
  const allNews = [...news.values()].reduce((a, n) => a + n, 0);
  const year = String(yearOf(d));
  const yr = (st.years[year] ??= {});
  const keys = new Set([...defsMap().keys(), ...Object.keys(st.beats)]);
  for (const key of [...keys].sort()) {
    const def = defsMap().get(key);
    let n = 0;
    for (const k of def?.events ?? []) n += evs.get(k) ?? 0;
    for (const k of def?.news ?? []) n += k === "*" ? allNews : (news.get(k) ?? 0);
    if (def?.stats) {
      for (const [k, v] of Object.entries(statTotal(realm, def.stats))) {
        const was = st.seen[k];
        st.seen[k] = v;
        // The first read only sets the mark: a counter's past is not yesterday's beat.
        if (was !== undefined && v > was) n += v - was;
      }
    }
    const given = st.beats[key] ?? 0;
    const sk = `beat:${key}`;
    const was = st.seen[sk];
    st.seen[sk] = given;
    if (was !== undefined && given > was) n += given - was;
    else if (was === undefined && given > 0) n += given;
    if (n > 0) {
      st.moved[key] = d;
      yr[key] = (yr[key] ?? 0) + n;
    }
    const w = (st.window[key] ??= []);
    w.push(n);
    capList(w, WINDOW());
  }
  const ys = Object.keys(st.years).map(Number).sort((a, b) => a - b);
  for (const y of ys.slice(0, Math.max(0, ys.length - YEARS_KEPT))) delete st.years[String(y)];
}

export type BeatStatus = "ok" | "quiet" | "runaway" | "low" | "high" | "off" | "waiting" | "new";

export interface BeatRow {
  key: string;
  label: string;
  phase: string;
  status: BeatStatus;
  /** Days since it last beat (null: never). */
  quietFor: number | null;
  /** Beats in the window, and that pace as a year. */
  window: number;
  windowYear: number;
  /** This year so far, last full year, and the bounds a year (scaled to the people when per person). */
  thisYear: number;
  lastYear: number | null;
  bounds: [number, number] | null;
  why: string;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** The board: each heartbeat red, amber, green or grey, with why. Read-only. */
export function heartbeatBoard(realm: Realm, day: number): BeatRow[] {
  const st = peekHeartbeats(realm);
  const people = Object.values(realm.settlements).reduce((a, s) => a + (s.abandoned ? 0 : s.population), 0);
  const per = config.daysPerYear;
  const year = yearOf(day - 1);
  const keys = new Set([...defsMap().keys(), ...Object.keys(st?.beats ?? {})]);
  const out: BeatRow[] = [];
  for (const key of keys) {
    const def = defsMap().get(key);
    const scale = def?.perPeople ? people / 1000 : 1;
    const bounds: [number, number] | null = def ? [round1(def.perYear[0] * scale), round1(def.perYear[1] * scale)] : null;
    const w = st?.window[key] ?? [];
    const inWindow = w.reduce((a, n) => a + n, 0);
    const windowYear = w.length > 0 ? round1((inWindow / w.length) * per) : 0;
    const thisYear = st?.years[String(year)]?.[key] ?? 0;
    const lastYear = st?.years[String(year - 1)]?.[key] ?? null;
    const moved = st?.moved[key];
    const quietFor = moved === undefined ? null : day - 1 - moved;
    const counted = st ? st.done - st.first + 1 : 0;
    const row: BeatRow = { key, label: def?.label ?? key, phase: def?.phase ?? "?", status: "ok", quietFor, window: inWindow, windowYear, thisYear, lastYear, bounds, why: "" };
    if (!st || counted <= 0) Object.assign(row, { status: "new", why: "not counted yet (the first day's count comes tomorrow)" });
    else if (def?.on && !def.on()) Object.assign(row, { status: "off", why: "its system is switched off" });
    else if (def?.optional && moved === undefined) Object.assign(row, { status: "waiting", why: "no system feeds it yet" });
    else if (def && (quietFor === null ? counted : quietFor) > def.quietDays) Object.assign(row, { status: "quiet", why: quietFor === null ? `never beat in ${counted} days counted (expected within ${def.quietDays})` : `nothing for ${quietFor} days (expected within ${def.quietDays})` });
    else if (bounds && w.length >= WINDOW() && windowYear > bounds[1] * 2) Object.assign(row, { status: "runaway", why: `${inWindow} in the last ${w.length} days, ${windowYear} a year at that pace, over twice the most expected (${bounds[1]})` });
    else if (bounds && thisYear > bounds[1] * 1.5) Object.assign(row, { status: "runaway", why: `${thisYear} already this year, over half again the most expected (${bounds[1]})` });
    else if (bounds && lastYear !== null && lastYear > bounds[1]) Object.assign(row, { status: "high", why: `${lastYear} last year, above ${bounds[1]}` });
    else if (bounds && lastYear !== null && lastYear < bounds[0]) Object.assign(row, { status: "low", why: `${lastYear} last year, below ${bounds[0]}` });
    else row.why = moved === undefined ? "nothing yet" : quietFor === 0 ? "beat yesterday" : `last beat ${quietFor} days ago`;
    out.push(row);
  }
  const rank: Record<BeatStatus, number> = { runaway: 0, quiet: 1, high: 2, low: 3, ok: 4, new: 5, waiting: 6, off: 7 };
  return out.sort((a, b) => rank[a.status] - rank[b.status] || (a.label < b.label ? -1 : 1));
}

/** Every system's beats by year (A11's bounds card): year → key → count, oldest first. */
export function yearlyRates(realm: Realm): Array<{ year: number; counts: Record<string, number> }> {
  const st = peekHeartbeats(realm);
  if (!st) return [];
  return Object.entries(st.years)
    .map(([y, counts]) => ({ year: Number(y), counts }))
    .sort((a, b) => a.year - b.year);
}
