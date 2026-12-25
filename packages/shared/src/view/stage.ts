/**
 * The stage (the 2.5D view's scenes): where each scene laid out in a place goes. The systems of the world say what is going on (a feast, a
 * gaol, a siege camp: `map.locale`); this says where on the place's own map there is room for it: free ground by the place it belongs to
 * (the square, the market, the hall, the inn, the gate, the fields, out past the edge), never on a building, a tree, a wall, water, a street
 * or another scene. It depends on the map alone and every scene keeps its ground whether or not it is showing, so nothing jumps about as
 * scenes come and go. The server works it out (`frame.stage`), and sends the place's own people to the same spots (view/cast.ts).
 */

export interface StageMap {
  id: string;
  w: number;
  h: number;
  tiles: readonly (readonly string[])[];
  buildings: ReadonlyArray<{ x: number; y: number; w: number; h: number; kind?: string | undefined; front?: { x: number; y: number } | undefined }>;
  zones: ReadonlyArray<{ id: string; kind: string; x0: number; y0: number; x1: number; y1: number }>;
}

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One free run of the ring round a place (a stretch of ditch or palisade), on the side it guards. */
export interface RingRun {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  side: "n" | "e" | "s" | "w";
}

export interface Stage {
  /** Each scene's ground: its top-left tile and size. */
  spots: Record<string, Spot>;
  /** The line a ditch or a palisade follows, broken where a street, a building, trees or water are in the way. */
  ring: RingRun[];
  /** The map already has the place's stone walls. */
  walled?: boolean;
}

/**
 * Where a scene belongs. `square`, `market`, `hall`... are by that building or zone; `edge:*` is inside the place near that side; `wild:*`
 * is out past it (outside the walls where there are walls); `road` is beside the road in.
 */
type Anchor = string;

/**
 * Every scene: [id, where it belongs, width, height] in tiles, the ones that matter most to be near their place first (each takes its ground
 * before the next looks for some).
 */
export const SCENES: ReadonlyArray<readonly [string, Anchor, number, number]> = [
  // ---- the square ----
  ["feast", "square", 10, 6],
  ["stalls", "market", 7, 4],
  ["stocks", "square", 3, 3],
  ["board", "square", 3, 2],
  ["well", "square", 3, 3],
  ["speech", "square", 4, 4],
  ["known", "square", 2, 2],
  ["statue", "square", 2, 2],
  ["memorial", "square", 3, 3],
  ["street", "square", 4, 3],
  ["crier", "square", 3, 3],
  ["council", "square", 4, 4],
  ["muster", "square", 5, 3],
  ["custom", "square", 4, 3],
  ["stripped", "square", 2, 2],
  ["funeral", "square", 4, 3],
  ["founder", "square", 2, 2],
  // ---- the market ----
  ["goods", "market", 4, 3],
  ["preacher", "market", 4, 4],
  ["swindler", "market", 4, 4],
  ["fish", "market", 4, 3],
  ["mapmaker", "market", 3, 2],
  ["heirloom", "market", 2, 2],
  ["counting", "market", 2, 2],
  ["loom", "market", 2, 2],
  ["craze", "market", 3, 3],
  ["fair", "market", 4, 3],
  ["granary", "market", 3, 3],
  // ---- by a building ----
  ["court", "hall", 5, 4],
  ["reception", "hall", 3, 3],
  ["gaol", "hall", 4, 4],
  ["blood", "hall", 3, 2],
  ["bench", "hall", 3, 2],
  ["strike", "hall", 4, 3],
  ["shrine", "temple", 3, 2],
  ["school", "temple", 5, 4],
  ["library", "temple", 5, 4],
  ["palace", "temple", 4, 4],
  ["regulars", "inn", 3, 3],
  ["table", "inn", 3, 2],
  ["innyard", "inn", 6, 3],
  ["kiln", "smithy", 2, 2],
  ["workbench", "smithy", 5, 2],
  // ---- what a place has built and is building ----
  ["site0", "edge:s", 5, 5],
  ["site1", "edge:e", 5, 5],
  ["site2", "edge:n", 5, 5],
  ["site3", "edge:s", 5, 5],
  ["site4", "edge:e", 5, 5],
  ["site5", "edge:n", 5, 5],
  ["townhall", "square", 5, 4],
  ["bell", "square", 2, 2],
  ["cistern", "edge:n", 3, 3],
  ["bath", "square", 4, 3],
  ["mill", "edge:e", 5, 4],
  ["tower", "gate", 3, 3],
  ["butts", "edge:s", 4, 6],
  ["keep", "edge:n", 8, 8],
  ["manor", "edge:n", 6, 5],
  // ---- the gate and the road in ----
  ["gatecamp", "road", 8, 5],
  ["shacks", "road", 9, 4],
  ["waiting", "gate", 4, 2],
  ["visitors", "gate", 4, 3],
  ["riders", "road", 6, 3],
  ["convoy", "road", 9, 3],
  ["carts", "gate", 5, 6],
  ["pile", "gate", 4, 4],
  ["wreck", "gate", 3, 5],
  ["patrol", "road", 4, 2],
  ["gibbet", "road", 3, 3],
  ["knights", "road", 6, 3],
  ["ordertower", "gate", 3, 3],
  // ---- the fields and the edge of the place ----
  ["crop", "fields", 7, 4],
  ["plough", "fields", 8, 3],
  ["herd", "fields", 8, 5],
  ["fallow", "fields", 8, 5],
  ["hay", "fields", 6, 3],
  ["paddock", "edge:e", 6, 5],
  ["tanyard", "edge:s", 5, 5],
  ["ash", "edge:s", 3, 2],
  ["geese", "edge:s", 3, 3],
  ["orchard0", "edge:n", 4, 3],
  ["orchard1", "edge:s", 4, 3],
  ["orchard2", "edge:e", 4, 3],
  ["orchard3", "edge:w", 4, 3],
  ["moot", "edge:w", 6, 6],
  ["game", "edge:s", 8, 6],
  ["scrub", "edge:s", 5, 4],
  ["ruins", "edge:e", 6, 4],
  ["fallen", "edge:w", 6, 4],
  ["quarter", "edge:n", 3, 3],
  ["gang", "edge:s", 7, 3],
  ["enclosed", "edge:n", 10, 3],
  ["sled", "edge:n", 7, 7],
  ["wolves", "edge:w", 4, 6],
  ["tourney", "edge:n", 9, 5],
  // ---- out past the edge ----
  ["house", "wild:n", 7, 9],
  ["sacred", "wild:s", 6, 6],
  ["water", "wild:e", 12, 9],
  ["mine", "wild:n", 8, 8],
  ["clearing", "wild:w", 8, 8],
  ["traps", "wild:s", 5, 5],
  ["snares", "wild:s", 4, 3],
  ["hunt", "wild:s", 6, 3],
  ["siege", "wild:e", 12, 8],
  ["company", "wild:n", 7, 5],
  ["warlord", "wild:w", 3, 3],
  ["outlaws", "wild:e", 7, 7],
  ["captives", "wild:s", 7, 6],
  ["ruin", "wild:n", 6, 6],
  ["gallows", "wild:n", 5, 5],
  ["boundary", "wild:w", 3, 7],
  ["relic", "wild:s", 2, 2],
  ["burned", "wild:s", 10, 4],
  // ---- put up for an occasion and taken down after (N122) ----
  ["barricade", "gate", 5, 2],
  ["tents", "edge:e", 8, 5],
  ["lists", "wild:s", 12, 6],
];

/** Scenes that stand for good (or for years) once there: they take their ground first, and nothing is ever laid over them near by. */
export const STANDING: ReadonlySet<string> = new Set([
  "feast", "stalls", "board", "well", "stocks", "statue", "memorial", "goods", "granary", "court", "gaol", "school", "library", "palace", "shrine",
  "innyard", "kiln", "workbench", "townhall", "bell", "bath",
]);

/** Scenes that stay for a season or more once they are there, though they took their ground in turn. */
export const LASTING: readonly string[] = ["site0", "site1", "site2", "site3", "site4", "site5", "mill", "tower", "keep", "manor", "cistern", "butts", "orchard0", "orchard1", "orchard2", "orchard3", "mine", "house", "sacred"];

/** Anchors in the thick of the place, where being near matters more than having the ground to itself, and how far away is still near. */
const CLOSE = new Set(["square", "market", "hall", "temple", "inn", "smithy"]);
const NEAR = 15;

/** The order scenes take their ground in: standing ones first. */
const ORDER = [...SCENES.filter(([id]) => STANDING.has(id)), ...SCENES.filter(([id]) => !STANDING.has(id))];

/** A sort of quarter-turn walk of offsets round a point, nearest first, each square ring a little coarser the farther it is. */
function* around(max: number): Generator<[number, number]> {
  yield [0, 0];
  for (let r = 1; r <= max; r += r < 12 ? 1 : r < 40 ? 2 : 4) {
    const step = r < 12 ? 1 : 2;
    for (let k = -r; k <= r; k += step) {
      yield [k, -r];
      yield [k, r];
      yield [-r, k];
      yield [r, k];
    }
  }
}

/** The inside of the place: within its walls, or within the ring of trees round the map. */
function innerBox(m: StageMap): { x0: number; y0: number; x1: number; y1: number; walled: boolean } {
  const gate = m.zones.find((z) => z.id === "gate");
  const g = gate?.x0 ?? 2;
  const walled = g > 3 && m.tiles[2]?.[Math.floor(m.w / 4)] !== "wall" && m.tiles[g - 1]?.[Math.floor(m.w / 4)] === "wall";
  const pad = walled ? g : 2;
  return { x0: pad, y0: pad, x1: m.w - 1 - pad, y1: m.h - 1 - pad, walled };
}

/** Where a place's scenes go. Pure: the same map gives the same stage. */
export function layStage(m: StageMap): Stage {
  const { w, h } = m;
  const inner = innerBox(m);
  const mid = { x: Math.floor(w / 2), y: Math.floor(h / 2) };
  // 0 free, 1 taken by the map, 2 a paved tile of a square or a market (free for the scenes that belong there), 3 a passing
  // scene's, 4 a standing scene's.
  const taken = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m.tiles[y]![x] !== "grass" || x === 0 || y === 0 || x === w - 1 || y === h - 1) taken[y * w + x] = 1;
  for (const z of m.zones) {
    if (z.kind !== "square" && z.kind !== "market") continue;
    for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) if (m.tiles[y]?.[x] === "path") taken[y * w + x] = 2;
  }
  for (const b of m.buildings) {
    // A step of clear ground round every building, and more before its door, so folk still come and go.
    for (let y = Math.max(0, b.y - 1); y <= Math.min(h - 1, b.y + b.h); y++) for (let x = Math.max(0, b.x - 1); x <= Math.min(w - 1, b.x + b.w); x++) taken[y * w + x] = 1;
    if (b.front) for (let y = Math.max(0, b.front.y - 1); y <= Math.min(h - 1, b.front.y + 1); y++) for (let x = Math.max(0, b.front.x - 1); x <= Math.min(w - 1, b.front.x + 1); x++) taken[y * w + x] = 1;
  }
  // The graveyard beside the temple (the marks' own ground: game/marks/rules.ts graveyardOf) is left to the dead.
  const temple = m.buildings.find((q) => q.kind === "temple");
  const yard = temple ? { x: temple.x + temple.w + 1, y: temple.y } : { x: 3, y: 3 };
  for (let y = yard.y; y < Math.min(h, yard.y + 6); y++) for (let x = yard.x; x < Math.min(w, yard.x + 8); x++) taken[y * w + x] = 1;
  const zone = (id: string) => {
    const z = m.zones.find((q) => q.id === id) ?? m.zones.find((q) => q.kind === id);
    return z ? { x: Math.round((z.x0 + z.x1) / 2), y: Math.round((z.y0 + z.y1) / 2) } : null;
  };
  const front = (...kinds: string[]) => {
    for (const k of kinds) {
      const b = m.buildings.find((q) => q.kind === k);
      if (b) return b.front ?? { x: b.x + Math.floor(b.w / 2), y: b.y + b.h };
    }
    return null;
  };
  const square = zone("square") ?? mid;
  const gate = zone("gate") ?? { x: inner.x0 + 2, y: mid.y };
  const inset = Math.max(4, Math.round(Math.min(w, h) * 0.12));
  const out = inner.walled ? Math.floor(inner.x0 / 2) : 6;
  const at = (a: Anchor): { x: number; y: number } => {
    switch (a) {
      case "market": return zone("market") ?? front("market") ?? square;
      case "hall": return front("hall", "manor", "guildhall") ?? square;
      case "temple": return front("temple", "hall") ?? square;
      case "inn": return front("inn", "market", "hall") ?? square;
      case "smithy": return front("smithy", "market", "hall") ?? square;
      case "gate": return gate;
      case "road": return inner.walled ? { x: out, y: gate.y } : gate;
      case "fields": return zone("fields") ?? { x: inner.x0 + 8, y: inner.y1 - 4 };
      case "edge:n": return { x: mid.x, y: inner.y0 + inset };
      case "edge:s": return { x: mid.x, y: inner.y1 - inset };
      case "edge:w": return { x: inner.x0 + inset, y: mid.y };
      case "edge:e": return { x: inner.x1 - inset, y: mid.y };
      case "wild:n": return { x: Math.round(w * 0.7), y: out };
      case "wild:s": return { x: Math.round(w * 0.35), y: h - 1 - out };
      case "wild:w": return { x: out, y: Math.round(h * 0.25) };
      case "wild:e": return { x: w - 1 - out, y: mid.y };
      default: return square;
    }
  };
  const fits = (x: number, y: number, sw: number, sh: number, paved: boolean, over: boolean, last: boolean): boolean => {
    if (x < 1 || y < 1 || x + sw > w - 1 || y + sh > h - 1) return false;
    for (let j = y; j < y + sh; j++) for (let i = x; i < x + sw; i++) {
      const t = taken[j * w + i]!;
      if (t === 0 || (t === 2 && paved) || (t === 3 && over) || (t === 4 && over && last)) continue;
      return false;
    }
    return true;
  };
  // The ditch and the palisade keep their line, dug or not, so no camp or garden ends up lying across it.
  const ring = ringOf(m, inner);
  for (const r of ring) for (let y = Math.max(0, Math.min(r.y0, r.y1) - 2); y <= Math.min(h - 1, Math.max(r.y0, r.y1) + 2); y++)
    for (let x = Math.max(0, Math.min(r.x0, r.x1) - 2); x <= Math.min(w - 1, Math.max(r.x0, r.x1) + 2); x++) taken[y * w + x] = 1;
  const spots: Record<string, Spot> = {};
  const rings = [...around(Math.max(w, h))];
  for (const [id, a, sw, sh] of ORDER) {
    // Neither the ponds and camps out past the edge nor what is put up for a day (N122, last of all) go on top of what stands for a season.
    if (id === "house" || id === "barricade") for (const k of LASTING) {
      const q = spots[k];
      if (q) for (let j = q.y; j < q.y + q.h; j++) for (let i = q.x; i < q.x + q.w; i++) taken[j * w + i] = 4;
    }
    const p = at(a);
    const paved = a === "square" || a === "market";
    // Free ground near by; else near by over a passing scene (few ever show at once); else the nearest free ground; else, in a place with no
    // room left, over any scene. Never on the place itself.
    const tries: Array<[number, boolean, boolean]> = [[Infinity, false, false], [Infinity, true, false], [Infinity, true, true]];
    if (CLOSE.has(a)) tries.unshift([NEAR, false, false], [NEAR, true, false]);
    for (const [far, over, last] of tries) {
      const hit = rings.find(([dx, dy]) => Math.max(Math.abs(dx), Math.abs(dy)) <= far && fits(p.x + dx - (sw >> 1), p.y + dy - (sh >> 1), sw, sh, paved, over, last));
      if (!hit) continue;
      const x = p.x + hit[0] - (sw >> 1);
      const y = p.y + hit[1] - (sh >> 1);
      spots[id] = { x, y, w: sw, h: sh };
      for (let j = y; j < y + sh; j++) for (let i = x; i < x + sw; i++) {
        if (taken[j * w + i] !== 4) taken[j * w + i] = STANDING.has(id) ? 4 : 3;
      }
      break;
    }
  }
  // The ground a battle is fought on (N110) lies between the besiegers' camp and the place: the openest of it, whatever else is laid there.
  if (spots.siege) {
    const camp = { x: spots.siege.x + (spots.siege.w >> 1), y: spots.siege.y + (spots.siege.h >> 1) };
    let best = { x: camp.x, y: camp.y, open: -1 };
    for (let n = 9; n <= 15; n += 2) {
      const p = toward(camp, mid, n);
      let open = 0;
      for (let y = p.y - 4; y <= p.y + 4; y++) for (let x = p.x - 5; x <= p.x + 5; x++) if (m.tiles[y]?.[x] === "grass" || m.tiles[y]?.[x] === "path") open++;
      if (open > best.open + 4) best = { ...p, open };
    }
    spots.battle = { x: best.x - 4, y: best.y - 3, w: 9, h: 7 };
  }
  // The ruler holds court on the feast's ground, the best the place has: the two are not on the same day.
  if (spots.feast) spots.royal = { ...spots.feast };
  return { spots, ring, ...(inner.walled ? { walled: true } : {}) };
}

/** A point so many tiles along the way from one to another. */
function toward(a: { x: number; y: number }, b: { x: number; y: number }, n: number): { x: number; y: number } {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: Math.round(a.x + ((b.x - a.x) / d) * Math.min(n, d)), y: Math.round(a.y + ((b.y - a.y) / d) * Math.min(n, d)) };
}

/** The line round the place's buildings (or its walls), broken wherever something stands or runs across it. */
function ringOf(m: StageMap, inner: { x0: number; y0: number; x1: number; y1: number; walled: boolean }): RingRun[] {
  if (m.buildings.length === 0) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  if (inner.walled) {
    x0 = inner.x0 - 3;
    y0 = inner.y0 - 3;
    x1 = inner.x1 + 3;
    y1 = inner.y1 + 3;
  } else {
    for (const b of m.buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    x0 = Math.max(4, x0 - 2);
    y0 = Math.max(4, y0 - 2);
    x1 = Math.min(m.w - 5, x1 + 1);
    y1 = Math.min(m.h - 5, y1 + 1);
  }
  const free = (x: number, y: number) => m.tiles[y]?.[x] === "grass";
  const runs: RingRun[] = [];
  const side = (s: RingRun["side"], n: number, tile: (k: number) => { x: number; y: number }) => {
    let from: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    for (let k = 0; k <= n; k++) {
      const t = tile(k);
      const ok = k < n && free(t.x, t.y);
      if (ok) {
        from ??= t;
        last = t;
      } else if (from && last) {
        // A tile or two between trees is no stretch of wall.
        if (Math.abs(last.x - from.x) + Math.abs(last.y - from.y) >= 2) runs.push({ x0: from.x, y0: from.y, x1: last.x, y1: last.y, side: s });
        from = last = null;
      }
    }
  };
  side("n", x1 - x0 + 1, (k) => ({ x: x0 + k, y: y0 }));
  side("e", y1 - y0 + 1, (k) => ({ x: x1, y: y0 + k }));
  side("s", x1 - x0 + 1, (k) => ({ x: x1 - k, y: y1 }));
  side("w", y1 - y0 + 1, (k) => ({ x: x0, y: y1 - k }));
  return runs;
}
