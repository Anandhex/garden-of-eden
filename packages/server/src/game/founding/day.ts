import { TILES_PER_UNIT } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { finish, type DreamData } from "../dreams/day.js";
import { recordLifeEvent } from "../people/events.js";
import { departHouseholds } from "../people/migration.js";
import { raiseAt } from "../realm/crowd.js";
import { riseRow } from "../unrest/bands.js";
import { leaderRole } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { placeName } from "../realm/names.js";
import type { Realm, Settlement, Terrain } from "../realm/types.js";
import { believedCount } from "../reports/model.js";
import { CELL_TILES, type Cell } from "../wild/cells.js";
import { peekWild } from "../wild/state.js";
import { yearNo } from "../weather.js";
import { capList, diceFor, dueToday, grown, homeRows, peekPart, societyPart } from "../liveness/common.js";

/**
 * N83: parties that found new places. A dreamer of `found` (N82) whose readying is done (step `leading`) leads a party out of a place with
 * people and food to spare, to a wild cell of N79 they have heard of: no owner, land fit for farms, a water, no place too close, and no band
 * they *believe* is near (N84's reports: a band nobody has reported is not feared, so a party may walk into wolf country it thought empty).
 * The leader's household goes first, then the dream's companions and the leader's friends, then the landless of the place with a stuck land
 * ambition, as whole households walking out the way N63's settlers do (`departHouseholds`). The new hamlet's head is the leader, raised to a
 * figure from their row (`raiseAt`); it answers to the place they left, which sends a little coin. A founding that goes wrong (a band raids
 * in its first season, too few to hold it) is given up the usual way (abandon.ts, economy). At most `perYear` foundings a realm year.
 */
export const FOUNDING = {
  /** Foundings by parties a realm year, at most. */
  perYear: 4,
  /** The place they leave must have this many people and this much food. */
  fromPopulation: 60,
  fromFood: 30,
  /** Heads that go, at most (whole households, so a couple more at times). */
  party: 16,
  /** How far they will walk to a cell they have heard of (realm units), and how close another place may be. */
  reach: 70,
  clear: 12,
  /** A band believed within this many cells keeps them off. */
  bandCells: 2,
  /** Coin the old place gives, at most. */
  purse: 60,
  /** Foundings kept for the admin. */
  kept: 30,
} as const;

/** How good land looks to those who would farm it; the rest is 1. */
const GOOD_LAND: Partial<Record<Terrain, number>> = { valley: 2, plains: 2, lakeland: 2, volcanic: 1.8, coast: 1.5, steppe: 1.2, snow: 0.6, desert: 0.6, mountain: 0.6 };
/** Land a party will farm. */
const FARMLAND: ReadonlySet<Terrain> = new Set<Terrain>(["valley", "plains", "forest", "coast", "hills", "lakeland", "volcanic", "steppe", "moor", "mountain", "snow", "desert", "jungle"]);

export interface Founding {
  day: number;
  site: string;
  name: string;
  from: string;
  leader: string;
  leaderName: string;
  why: string;
  went: number;
  cell: string;
}

export interface FoundingState {
  year: number;
  count: number;
  made: Founding[];
}

const foundingOf = (realm: Realm): FoundingState => societyPart(realm, "founding", () => ({ year: 0, count: 0, made: [] }));
export const peekFounding = (realm: Realm): FoundingState | undefined => peekPart<FoundingState>(realm, "founding");

/** The unit position at a cell's middle. */
const cellMiddle = (c: Pick<Cell, "cx" | "cy">): { x: number; y: number } => ({ x: Math.round((c.cx * CELL_TILES + CELL_TILES / 2) / TILES_PER_UNIT), y: Math.round((c.cy * CELL_TILES + CELL_TILES / 2) / TILES_PER_UNIT) });

/**
 * The cell a party from `s` would pick, or null when they know of none: the best by land, water and the bands they believe are about,
 * the nearer the better, ties by the day's dice. Exported for tests.
 */
export function pickCell(realm: Realm, s: Settlement, salt: string): Cell | null {
  const st = peekWild(realm);
  if (!st) return null;
  const places = Object.values(realm.settlements).filter((o) => !o.abandoned);
  const feared = Object.values(realm.packs)
    .filter((p) => p.cell && p.count > 0 && believedCount(realm, s.id, p.id) !== undefined)
    .map((p) => p.cell!.split(":").map(Number) as [number, number]);
  let best: { c: Cell; score: number } | null = null;
  for (const id of Object.keys(st.cells).sort()) {
    const c = st.cells[id]!;
    if (c.owner !== null || c.places.length > 0 || c.waters.length === 0 || !FARMLAND.has(c.terrain)) continue;
    const m = cellMiddle(c);
    if (m.x < 5 || m.y < 5 || m.x > 995 || m.y > 995) continue;
    const far = Math.hypot(m.x - s.pos.x, m.y - s.pos.y);
    if (far > FOUNDING.reach) continue;
    if (places.some((o) => Math.hypot(o.pos.x - m.x, o.pos.y - m.y) < FOUNDING.clear)) continue;
    if (feared.some(([x, y]) => Math.max(Math.abs(x - c.cx), Math.abs(y - c.cy)) <= FOUNDING.bandCells)) continue;
    const land = GOOD_LAND[c.terrain] ?? 1;
    const score = land + c.waters.length * 0.5 - far / FOUNDING.reach + diceFor(realm, "found-cell", salt, id)() * 0.3;
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

/** The realm's day: each dreamer whose party is ready, on their place's weekday. */
export function foundingDay(realm: Realm, store: WorldStore, day: number): void {
  const st = foundingOf(realm);
  const year = yearNo(day);
  if (st.year !== year) Object.assign(st, { year, count: 0 });
  if (st.count >= FOUNDING.perYear) return;
  const ready = store.records.list<DreamData>("dream", (d) => d.status === "open" && d.data.kind === "found" && d.data.step === "leading").sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of ready) {
    if (st.count >= FOUNDING.perYear) return;
    const r = store.people.get(d.a!);
    if (!r || r.death !== null || r.away || r.captive || !dueToday(r.site, day)) continue;
    const s = realm.settlements[r.site];
    if (!s || s.abandoned || s.fallen || s.way || s.population < FOUNDING.fromPopulation || s.food < FOUNDING.fromFood) continue;
    // Serfs and slaves can't walk off their lord's land.
    if (r.cls === "serf" || r.cls === "slave") continue;
    const cell = pickCell(realm, s, d.id);
    if (!cell) continue;
    const made = lead(realm, store, s, r, d.id, d.data.companions, d.data.why, cell, day);
    if (!made) continue;
    st.count++;
    st.made.push(made);
    capList(st.made, FOUNDING.kept);
    finish(realm, store, d, r, "won", `${r.name} led ${made.went} out of ${s.name} and founded ${made.name}`, day, [], 6);
  }
}

/** The party walks out and the hamlet is made. Null (and nothing changed) when the leader's own household can't go. */
function lead(realm: Realm, store: WorldStore, s: Settlement, r: PersonRow, salt: string, companions: readonly string[], why: string, cell: Cell, day: number): Founding | null {
  const rows = homeRows(realm, store, s.id, day);
  const byId = new Map(rows.map((x) => [x.id, x]));
  if (!byId.has(r.id)) return null;
  const rng = diceFor(realm, "found-party", salt, day);
  // The leader's household: them, their spouse, their children not grown.
  const house = (who: PersonRow): string[] => {
    const ids = [who.id];
    if (who.spouse && byId.has(who.spouse)) ids.push(who.spouse);
    for (const x of rows) if (!grown(x, day) && (x.mother === who.id || x.father === who.id || (who.spouse && (x.mother === who.spouse || x.father === who.spouse)))) ids.push(x.id);
    return ids;
  };
  const taken = new Set([...Object.values(realm.settlements).map((x) => x.name), ...Object.values(realm.kingdoms).map((k) => k.name)]);
  const name = placeName(rng, taken);
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `hamlet_${cell.id.replace(":", "_")}`;
  while (realm.settlements[id]) id = `${id}_${day}`;
  const h: Settlement = {
    id,
    name,
    kind: "hamlet",
    kingdom: s.kingdom,
    liege: s.id,
    leader: null,
    pos: cellMiddle(cell),
    terrain: cell.terrain,
    population: 0,
    prosperity: 35,
    food: 45,
    treasury: 0,
    buildings: { farms: 1 },
    project: null,
    taxRate: 0.1,
    arrears: 0,
    roads: [s.id],
    founded: { day, from: s.id, by: r.id, how: `by ${r.name}'s party out of ${s.name}, ${why}` },
  };
  realm.settlements[id] = h;
  s.roads = [...s.roads, id];
  // The leader rises to head the new place (before they go, from their place's rows).
  // (Raised from the crowd where the place's people are rows today, else from their own row, by its id.)
  const deed = `led a party out of ${s.name} to found ${name}`;
  const fig = raiseAt(realm, s.id, r.id, day, deed) ?? riseRow({ realm, store }, r, s.id, day, deed);
  const ctx = { realm, store };
  const first = departHouseholds(ctx, s, h, house(r).length, rng, day, { only: new Set(house(r)), purpose: `to found ${name}` });
  if (first === 0) {
    // They couldn't go after all: no place.
    delete realm.settlements[id];
    s.roads = s.roads.filter((x) => x !== id);
    if (fig) fig.home = s.id;
    return null;
  }
  if (fig) {
    fig.role = leaderRole("hamlet");
    fig.home = id;
    fig.superior = s.leader ?? null;
    h.leader = fig.id;
  }
  // Then the companions and the leader's friends, then the landless with a stuck land ambition, as households.
  const follow = new Set<string>();
  const friends = store.social
    .relsOf(r.id)
    .filter((x) => x.affection >= 30)
    .map((x) => x.b);
  for (const f of [...companions, ...friends]) {
    const x = byId.get(f);
    if (x && grown(x, day) && !x.figure) for (const m of house(x)) follow.add(m);
  }
  for (const x of rows) {
    if (follow.size >= FOUNDING.party * 2 || !grown(x, day) || x.figure) continue;
    const amb = store.careers.ambitionOf(x.id);
    if (amb && amb.kind === "land" && amb.frustration >= 0.4) for (const m of house(x)) follow.add(m);
  }
  for (const m of house(r)) follow.delete(m);
  const rest = follow.size ? departHouseholds(ctx, s, h, Math.max(0, FOUNDING.party - first), rng, day, { only: follow, purpose: `to found ${name} with ${r.name}` }) : 0;
  const went = first + rest;
  transfer(realm, `s:${s.id}`, `s:${id}`, Math.min(FOUNDING.purse, Math.floor(s.treasury * 0.04)), `the founding of ${name}`, undefined, day);
  tally(realm, "founded_by_party");
  recordLifeEvent(realm, store, { kind: "founding-party", actor: r.id, site: s.id, day, key: `founding:${id}`, details: `${r.name} led ${went} out of ${s.name} to found ${name}`, importance: 6, witnesses: [...follow].slice(0, 6), why });
  realmNews(realm, day, s.id, "growth", `${r.name} has led ${went} of ${s.name}'s people out into the wild to found ${name}.`, 6, [r.name, s.name, name], { people: [r.id] });
  return { day, site: id, name, from: s.id, leader: r.id, leaderName: r.name, why, went, cell: cell.id };
}

/** Foundings by parties, for the admin. */
export const foundingsMade = (realm: Realm): Founding[] => peekFounding(realm)?.made ?? [];

