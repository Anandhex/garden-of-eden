/**
 * Where people do the work that needs something to work at: the smith at an anvil, the baker at a table, whoever sells behind a stall or a
 * counter, whoever sits on a seat. Each such thing has one place, by the wall of the house it belongs to or on the ground of the square,
 * and is there all day; whoever's day has them at that work goes to it, one at a time. When there are more hands than places the others
 * stand by and are not seen to work. It only moves people a few steps from where the crowd has them, for the view and for talking to them:
 * the world's own hours do not see it. Worked out from the map, the day and the people's plans alone, so everyone who asks gets the same.
 */
import type { CrowdDay, CrowdPos, CrowdSim, PlanEntry, Target, Townsperson } from "@garden-of-eden/shared";
import type { Facing, Stand } from "@garden-of-eden/shared/view";
import { actOf } from "./act.js";
import { onWayIn, outsideDoor } from "./doors.js";

/** What each move is done at. A move that is not here can be done anywhere. */
const AT: Record<string, Stand["kind"]> = { forge: "anvil", hammer: "bench", saw: "trestle", knead: "table", stir: "cauldron", wash: "tub", weave: "loom", pot: "wheel", write: "desk", chop: "stump", sew: "stool", sit: "stool", sell: "counter" };

/** What someone needs to stand or sit at for a move, or nothing. */
export const standFor = (act: string | undefined): Stand["kind"] | undefined => (act ? AT[act] : undefined);

/** Someone where the view has them: at a stand, at none though what they do calls for one (`null`), or as the crowd has them. */
export type Placed = CrowdPos & { stand?: Stand | null };

/** How many of a kind there may be by one house, on one square or market, and on one building site. */
const BY_HOUSE = 2;
const SEATS_BY_HOUSE = 3;
const ON_SQUARE = 6;
const SEATS_ON_SQUARE = 14;
const COUNTERS = 24;
/** How far past a square's or a market's own ground its stands may go when it is full. */
const PAST = 5;
/** The five market stalls (Layout.cs `Square`), from the corner of their ground: whoever sells stands behind the counter. */
const STALLS: ReadonlyArray<readonly [number, number, Facing]> = [[0, 0, "s"], [3.4, 0.2, "s"], [6.9, -0.1, "s"], [1.2, 3.4, "n"], [5, 3.5, "n"]];
/** How far behind the middle of its tile someone stands, so that they and what they work at share the tile. */
const BACK = 0.2;
const STEP: Record<Facing, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
/** Where someone steps to who is in the way: beside where they are first. */
const ASIDE: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
/** Buildings with a wide way in, where nothing is set out close to the door. */
const GREAT = new Set(["inn", "hall", "temple", "palace", "castle", "manor", "guildhall", "barracks"]);

/** A stand with the tile it takes. */
interface Site extends Stand {
  tile: [number, number];
  /** When it is taken today, in minutes, and by whom. */
  taken: Array<[number, number, string]>;
}

interface Set_ {
  day: number;
  plan: PlanEntry[] | null;
  sites: Site[];
  /** Stands by the ground they belong to and their kind. */
  by: Map<string, Site[]>;
  /** Where someone's work of a kind at one place is done, once settled: it stays theirs all day. */
  theirs: Map<string, Site>;
  /** The tiles taken by stands. */
  tiles: Set<number>;
  /** Grounds with no room for another of a kind. */
  full: Set<string>;
  /** What each person does today that calls for a stand, and which one they have (`null`: none was free). */
  days: Map<string, Array<{ from: number; to: number; doing: string; site: Site | null }>>;
}

const sets = new WeakMap<CrowdSim, Set_>();
const kinds = new Map<string, Stand["kind"] | undefined>();
/** What an entry in someone's day is done at. */
function kindOf(doing: string, hold: string | undefined): Stand["kind"] | undefined {
  const key = `${doing}|${hold ?? ""}`;
  if (!kinds.has(key)) {
    if (kinds.size > 4000) kinds.clear();
    kinds.set(key, standFor(actOf(doing, hold)));
  }
  return kinds.get(key);
}

const placeOf = (t: Target): string | null => (t.k === "front" ? `b${t.b}` : t.k === "zone" ? `z${t.z}` : t.k === "ground" ? `g${t.x},${t.y}` : t.k === "spot" ? `s${t.x},${t.y}` : null);

/** 0 to 1, the same for the same tile and kind. */
function roll(x: number, y: number, kind: string): number {
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(kind.length * 31 + kind.charCodeAt(0), 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const siteAt = (kind: Stand["kind"], x: number, y: number, face: Facing): Site => ({ id: `${kind}:${x},${y}`, kind, x: round(x - STEP[face][0] * BACK), y: round(y - STEP[face][1] * BACK), face, tile: [x, y], taken: [] });
const round = (n: number) => Math.round(n * 100) / 100;

/** The tiles that can be walked to from a door within a few steps. */
function about(sim: CrowdSim, x: number, y: number, far: number): Array<[number, number]> {
  const seen = new Set([`${x},${y}`]);
  let edge: Array<[number, number]> = sim.stands(x, y) ? [[x, y]] : [];
  const out = [...edge];
  for (let i = 0; i < far && edge.length > 0; i++) {
    const next: Array<[number, number]> = [];
    for (const [a, b] of edge) for (const [dx, dy] of Object.values(STEP)) {
      const k = `${a + dx},${b + dy}`;
      if (seen.has(k) || !sim.stands(a + dx, b + dy)) continue;
      seen.add(k);
      next.push([a + dx, b + dy]);
    }
    out.push(...next);
    edge = next;
  }
  return out;
}

/** A place for one more of a kind, or null where there is no room. */
function findRoom(sim: CrowdSim, set: Set_, t: Target, kind: Stand["kind"]): Site | null {
  const { w, buildings, zones, set: laid } = sim.map;
  const near = (x: number, y: number, n: number) => set.sites.some((s) => Math.abs(s.tile[0] - x) < n && Math.abs(s.tile[1] - y) < n);
  const door = (x: number, y: number, but?: number) => buildings.some((b, i) => i !== but && b.front && Math.abs(b.front.x - x) <= 1 && Math.abs(b.front.y - y) <= 1);
  const free = (x: number, y: number) => sim.stands(x, y) && !onWayIn(sim.map.tiles, x, y) && !laid?.kept.has(y * w + x);
  const path = (x: number, y: number) => (sim.map.tiles[y]?.[x] === "path" ? 1 : 0);
  let best: { x: number; y: number; face: Facing; s: number } | null = null;
  const offer = (x: number, y: number, face: Facing, s: number) => {
    if (!best || s < best.s) best = { x, y, face, s };
  };
  if (t.k === "front") {
    const b = buildings[t.b];
    const f = b?.front;
    if (!b || !f) return null;
    // Along the wall beside the door, their back to it.
    const face: Facing = f.y >= b.y + b.h ? "s" : f.x >= b.x + b.w ? "e" : f.y < b.y ? "n" : "w";
    const [ox, oy] = STEP[face];
    const least = GREAT.has(b.kind ?? "") ? 3 : 2;
    for (const [x, y] of about(sim, f.x, f.y, 9)) {
      const deep = (x - f.x) * ox + (y - f.y) * oy;
      const along = ox === 0 ? x - f.x : y - f.y;
      const a = Math.abs(along);
      if (deep < 0 || deep > 2 || a < least || a > least + 4 || !free(x, y) || near(x, y, 2) || door(x, y, t.b)) continue;
      const by = ox === 0 ? x >= b.x && x < b.x + b.w : y >= b.y && y < b.y + b.h;
      offer(x, y, face, a + [0.6, 0, 1.5][deep]! + path(x, y) * 3 + (by ? 0 : 1.5) + roll(x, y, kind) * 0.8);
    }
  } else {
    const z = t.k === "zone" ? zones.find((q) => q.id === t.z) : t.k === "ground" ? { x0: t.x, y0: t.y, x1: t.x + t.w - 1, y1: t.y + t.h - 1 } : t.k === "spot" ? { x0: t.x - 3, y0: t.y - 3, x1: t.x + 3, y1: t.y + 3 } : undefined;
    if (!z) return null;
    const mx = (z.x0 + z.x1) / 2;
    const my = (z.y0 + z.y1) / 2;
    const well = kind === "tub" ? laid?.well : undefined;
    // A building site is kept for the building: its own workers' benches go there.
    const own = t.k === "ground";
    const past = t.k === "zone" ? PAST : 0;
    for (let y = z.y0 - past; y <= z.y1 + past; y++) for (let x = z.x0 - past; x <= z.x1 + past; x++) {
      const off = Math.max(0, z.x0 - x, x - z.x1, z.y0 - y, y - z.y1);
      if (!(own ? sim.stands(x, y) && !onWayIn(sim.map.tiles, x, y) : free(x, y)) || near(x, y, own ? 2 : 3) || door(x, y)) continue;
      const face: Facing = Math.abs(mx - x) > Math.abs(my - y) ? (mx > x ? "e" : "w") : my >= y ? "s" : "n";
      offer(x, y, face, roll(x, y, kind) * 6 + path(x, y) * 3 + (off > 0 ? 8 + off : 0) + (well ? Math.max(Math.abs(well.x + 1 - x), Math.abs(well.y + 1 - y)) * 2 : 0));
    }
  }
  const at = best as { x: number; y: number; face: Facing } | null;
  return at && siteAt(kind, at.x, at.y, at.face);
}

const most = (t: Target, kind: Stand["kind"]): number => (kind === "stool" ? (t.k === "front" ? SEATS_BY_HOUSE : SEATS_ON_SQUARE) : t.k === "front" ? BY_HOUSE : kind === "counter" ? COUNTERS : ON_SQUARE);

/** Today's stands, and whose each is when. What has been set out stays till the day is over, however plans change. */
function setOut(sim: CrowdSim, day: number, d: CrowdDay): Set_ {
  let set = sets.get(sim);
  if (!set || set.day !== day) sets.set(sim, (set = { day, plan: null, sites: [], by: new Map(), theirs: new Map(), tiles: new Set(), full: new Set(), days: new Map() }));
  const people = sim.roster.people;
  // Everyone's plan is made anew at once (crowd.ts `plan`), so one says whether any has changed.
  const plan = people[0] ? sim.plan(people[0], day, d) : null;
  if (plan === set.plan) return set;
  set.plan = plan;
  const { w } = sim.map;
  const wants: Array<{ p: Townsperson; t: Target; place: string; kind: Stand["kind"]; doing: string; from: number; to: number }> = [];
  for (const p of people) {
    const own = sim.plan(p, day, d);
    own.forEach((e, i) => {
      const place = placeOf(e.t);
      const kind = place ? kindOf(e.doing, e.hold) : undefined;
      if (place && kind) wants.push({ p, t: e.t, place, kind, doing: e.doing, from: e.at, to: own[i + 1]?.at ?? 1440 });
    });
  }
  wants.sort((a, b) => a.from - b.from || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0));
  for (const s of set.sites) s.taken = [];
  set.days.clear();
  const isFree = (s: Site, q: (typeof wants)[number]) => s.taken.every(([a, b, who]) => who === q.p.id || b <= q.from || a >= q.to);
  for (const q of wants) {
    const key = `${q.p.id}|${q.place}|${q.kind}`;
    const group = `${q.place}|${q.kind}`;
    const was = set.theirs.get(key);
    let list = set.by.get(group);
    if (!list) {
      set.by.set(group, (list = []));
      const stalls = sim.map.set?.stalls;
      if (q.kind === "counter" && q.t.k === "zone" && stalls && q.t.z === sim.map.zones.find((z) => z.kind === "market")?.id) {
        STALLS.forEach(([dx, dy, face], i) => {
          const x = stalls.x + dx;
          const y = stalls.y + dy - STEP[face][1] * 0.5;
          const site: Site = { id: `stall:${i}`, kind: "stall", x: round(x), y: round(y), face, tile: [Math.round(x), Math.round(y)], taken: [] };
          if (!sim.stands(site.tile[0], site.tile[1]) || outsideDoor(sim.map.tiles, site.tile[0], site.tile[1])) return;
          list!.push(site);
          set!.sites.push(site);
        });
      }
    }
    let site = was && isFree(was, q) ? was : list.find((s) => isFree(s, q));
    if (!site && list.length < most(q.t, q.kind) && !set.full.has(group)) {
      const made = findRoom(sim, set, q.t, q.kind);
      if (!made) set.full.add(group);
      else {
        list.push((site = made));
        set.sites.push(made);
        set.tiles.add(made.tile[1] * w + made.tile[0]);
      }
    }
    (set.days.get(q.p.id) ?? set.days.set(q.p.id, []).get(q.p.id)!).push({ from: q.from, to: q.to, doing: q.doing, site: site ?? null });
    if (!site) continue;
    site.taken.push([q.from, q.to, q.p.id]);
    set.theirs.set(key, site);
  }
  return set;
}

const plain = ({ id, kind, x, y, face }: Site): Stand => ({ id, kind, x, y, face });

/** Someone as the view has them, from where the crowd has them. */
function place(sim: CrowdSim, set: Set_, p: Townsperson, at: CrowdPos, minute: number, scened: boolean): Placed {
  if (!at.visible || at.moving) return at;
  if (!scened) {
    const now = set.days.get(p.id)?.find((q) => q.from <= minute && minute < q.to && q.doing === at.doing);
    if (now?.site) return { ...at, x: now.site.tile[0], y: now.site.tile[1], stand: plain(now.site) };
    if (now) at = { ...at, stand: null } as Placed;
  }
  // Nobody stands about on somebody's bench, or right outside a door.
  const { w, tiles } = sim.map;
  const kept = (x: number, y: number) => set.tiles.has(y * w + x) || outsideDoor(tiles, x, y);
  if (!scened && kept(at.x, at.y)) {
    const side = roll(at.x, at.y, p.id) < 0.5 ? 1 : -1;
    for (const [dx, dy] of ASIDE) if (sim.stands(at.x + dx * side, at.y + dy) && !kept(at.x + dx * side, at.y + dy)) return { ...at, x: at.x + dx * side, y: at.y + dy };
  }
  return at;
}

const inScene = (d: CrowdDay, minute: number) => new Set((d.cast ?? []).filter((c) => c.from <= minute && minute < c.to).map((c) => c.id));

/** One of the townsfolk now: the same place `everyone` gives. */
export function placeOne(sim: CrowdSim, p: Townsperson, day: number, minute: number, d: CrowdDay): Placed {
  return place(sim, setOut(sim, day, d), p, sim.at(p, day, minute, d), minute, inScene(d, minute).has(p.id));
}

/** All the townsfolk now, and everything set out to work at today. */
export function placeAll(sim: CrowdSim, day: number, minute: number, d: CrowdDay): { pos: Placed[]; stands: Stand[] } {
  const set = setOut(sim, day, d);
  const cast = inScene(d, minute);
  const people = sim.roster.people;
  return { pos: sim.all(day, minute, d).map((at, i) => place(sim, set, people[i]!, at, minute, cast.has(people[i]!.id))), stands: set.sites.map(plain) };
}

/** The stand of a talker who has a place of their own at work: on their own tile, facing the way it is open. */
export function ownStand(kind: Stand["kind"], x: number, y: number, open: (x: number, y: number) => boolean): Stand {
  const face = (["s", "e", "w", "n"] as const).find((f) => open(x + STEP[f][0], y + STEP[f][1]) && !open(x - STEP[f][0], y - STEP[f][1])) ?? "s";
  return plain(siteAt(kind, x, y, face));
}
