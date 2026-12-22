import { FOOTPRINT } from "@garden-of-eden/shared";
import { seedFrom, seededRng, type Rng } from "../game/dice.js";
import type { Building, Tile } from "./map.js";
import type { Layout } from "./sites.js";

/**
 * A place that has filled its map grows outwards (N106). What stands stays where it is: a strip of the open land beside the place is
 * taken in, one side at a time, a lane is laid along it from the nearest street, and the new houses stand on both sides of that lane,
 * nearest the old streets first. Each strip is made from the place's own stream and filled in one order, so a place with one house more
 * is the same place with one house more: nobody's home moves, and `buildings` keeps its order (homes are kept by index).
 *
 * Tiles are counted from the map's top left corner, so a strip on the west or north moves every tile's number. `core` says where the
 * first map lies in the grown one: what is set down on the land (road/placed.ts) and what is remembered by tile (marks, the player, the
 * animals) go by it.
 */
const STRIP = 20;
/** How far out from the old edge the lane runs. */
const LANE = 9;
/** Most strips a place takes in (a safeguard: the biggest places need a few). */
const MOST = 48;
const SIDES = ["e", "s", "w", "n"] as const;
type Side = (typeof SIDES)[number];

export interface Core {
  x: number;
  y: number;
  w: number;
  h: number;
}

const COLOR = "#8a7a5f";

export function growOut(L: Layout, id: string, extra: number, o: { big: boolean; setback: number; gap: number; district: string }): Layout & { core: Core } {
  const core: Core = { x: 0, y: 0, w: L.tiles[0]!.length, h: L.tiles.length };
  const first = seedFrom(`${id}:outwards`) % 4;
  let left = extra;
  for (let k = 0; k < MOST && left > 0; k++) {
    const side = SIDES[(first + k) % 4]!;
    takeIn(L, core, side);
    left -= build(L, side, seededRng(seedFrom(`${id}:outwards:${k}`)), left, o);
  }
  return { ...L, core };
}

/** The land beside one side becomes part of the map: open grass with the ring of trees at its outer edge. */
function takeIn(L: Layout, core: Core, side: Side): void {
  const [w, h] = [L.tiles[0]!.length, L.tiles.length];
  const [dx, dy] = [side === "w" ? STRIP : 0, side === "n" ? STRIP : 0];
  const W = w + (side === "e" || side === "w" ? STRIP : 0);
  const H = h + (side === "n" || side === "s" ? STRIP : 0);
  const old = L.tiles;
  const rim = (x: number, y: number) => x === 0 || y === 0 || x === W - 1 || y === H - 1;
  L.tiles = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x): Tile => {
    const t = old[y - dy]?.[x - dx];
    if (t === undefined) return rim(x, y) ? "tree" : "grass";
    // The old ring of trees on this side is cleared, but for one here and there.
    const wasRim = x - dx === 0 || y - dy === 0 || x - dx === w - 1 || y - dy === h - 1;
    return wasRim && t === "tree" && !rim(x, y) && seedFrom(`${x - dx},${y - dy}`) % 7 !== 0 ? "grass" : t;
  }));
  if (dx || dy) {
    const at = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
    const box = <T extends { x0: number; y0: number; x1: number; y1: number }>(r: T): T => ({ ...r, x0: r.x0 + dx, y0: r.y0 + dy, x1: r.x1 + dx, y1: r.y1 + dy });
    L.buildings = L.buildings.map((b) => ({ ...at(b), ...(b.front ? { front: at(b.front) } : {}), ...(b.compound ? { compound: { ...at(b.compound), gate: at(b.compound.gate) } } : {}) }));
    L.anchors = Object.fromEntries(Object.entries(L.anchors).map(([key, a]) => [key, a && at(a)]));
    L.dens = Object.fromEntries(Object.entries(L.dens).map(([key, d]) => [key, box(d)]));
    L.start = at(L.start);
    if (L.zones) L.zones = L.zones.map(box);
    if (L.districts) L.districts = L.districts.map(box);
    if (L.gates) L.gates = L.gates.map(at);
    L.exits = L.exits.map((e) => ({ ...at(e), inward: at(e.inward) }));
    core.x += dx;
    core.y += dy;
  }
  // The road out on this side runs on to the new edge.
  L.exits = L.exits.map((e) => {
    if (!(side === "w" && e.x === dx) && !(side === "e" && e.x === w - 1)) return e;
    const x = side === "w" ? 0 : W - 1;
    for (let q = Math.min(x, e.x); q <= Math.max(x, e.x); q++) for (let s = -1; s <= 1; s++) if (L.tiles[e.y + s]?.[q] === "grass" || L.tiles[e.y + s]?.[q] === "tree") if (s === 0 || (q > 0 && q < W - 1)) L.tiles[e.y + s]![q] = "path";
    return { ...e, x, inward: { x: x === 0 ? 1 : W - 2, y: e.y } };
  });
  if (side === "w" && L.zones) L.zones = L.zones.map((z) => (z.kind === "exit_road" || z.kind === "exit_woods" ? { ...z, x0: 1, x1: 2 } : z));
}

/** Houses along a lane in the strip just taken in. Returns how many were built (as many as asked, or as many as fit). */
function build(L: Layout, side: Side, rng: Rng, want: number, o: { big: boolean; setback: number; gap: number; district: string }): number {
  const { tiles } = L;
  const [W, H] = [tiles[0]!.length, tiles.length];
  const along = side === "e" || side === "w" ? H : W;
  // Along the strip (u) and out from the old edge (v), as a tile.
  const tile = (u: number, v: number) => (side === "e" ? { x: W - STRIP + v, y: u } : side === "w" ? { x: STRIP - 1 - v, y: u } : side === "s" ? { x: u, y: H - STRIP + v } : { x: u, y: STRIP - 1 - v });
  const get = (p: { x: number; y: number }): Tile | undefined => tiles[p.y]?.[p.x];
  const built = new Uint8Array(W * H);
  for (const b of L.buildings) {
    const c = b.compound ?? b;
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (tiles[y]?.[x] !== undefined) built[y * W + x] = 1;
  }
  // The lane wanders a little.
  const [wave, phase] = [9 + rng() * 6, rng() * Math.PI * 2];
  const bend = (u: number) => LANE + Math.round(1.6 * Math.sin(u / wave + phase));
  const [from, to] = [5, along - 6];
  const spoke = reach(L, built, new Set(Array.from({ length: to - from + 1 }, (_, i) => { const p = tile(from + i, bend(from + i)); return p.y * W + p.x; })));
  if (!spoke) return 0;
  const end = spoke[0]!;
  const u0 = side === "e" || side === "w" ? Math.floor(end / W) : end % W;
  const pave = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const [px, py] = [x + dx, y + dy];
      if (px < 1 || py < 1 || px > W - 2 || py > H - 2 || built[py * W + px]) continue;
      if (tiles[py]![px] === "grass" || tiles[py]![px] === "tree") tiles[py]![px] = "path";
    }
  };
  for (const i of spoke) pave(i % W, Math.floor(i / W));
  // Plots down both sides of the lane, both ways from where it joins, the nearest first. Laid out for the whole lane, so the first are the same however many are built.
  interface Plot { u: number; len: number; dep: number; out: boolean; style: string; far: number; door: number }
  const plots: Plot[] = [];
  const styles: Array<[string, number]> = o.big ? [["hovel", 0.45], ["cottage", 0.35], ["craft", 0.2]] : [["cottage", 0.6], ["hovel", 0.3], ["craft", 0.1]];
  for (const out of [true, false]) for (const way of [1, -1]) {
    let u = u0 + way * 3;
    while (u >= from && u <= to) {
      let r = rng();
      const style = (styles.find(([, share]) => (r -= share) < 0) ?? styles[0]!)[0];
      const f = FOOTPRINT[style]!;
      const len = f.w + (rng() < 0.3 ? 1 : 0);
      const start = way > 0 ? u : u - len + 1;
      if (start >= from && start + len - 1 <= to) plots.push({ u: start, len, dep: f.h, out, style, far: Math.abs(start + len / 2 - u0), door: 1 + Math.floor(rng() * (len - 2)) });
      u += way * (len + o.gap + (rng() < 0.35 ? 1 + Math.floor(rng() * 3) : 0));
    }
  }
  plots.sort((a, b) => a.far - b.far || Number(b.out) - Number(a.out) || a.u - b.u);
  let n = 0;
  let [lo, hi] = [u0, u0];
  const used: Array<{ b: Building; door: { x: number; y: number }; walk: Array<{ x: number; y: number }> }> = [];
  for (const p of plots) {
    if (n >= want) break;
    const s = p.out ? 1 : -1;
    // Back from the lane's nearest edge along the whole front, so no corner stands in it.
    const edge = Array.from({ length: p.len + 2 }, (_, i) => bend(p.u - 1 + i) * s).reduce((a, b) => Math.max(a, b)) * s + s * 1;
    const near = edge + s * (o.setback + 1);
    const far = near + s * (p.dep - 1);
    if (Math.max(near, far) > STRIP - 3) continue;
    const [a, z] = [tile(p.u, near), tile(p.u + p.len - 1, far)];
    const box = { x: Math.min(a.x, z.x), y: Math.min(a.y, z.y), w: Math.abs(a.x - z.x) + 1, h: Math.abs(a.y - z.y) + 1 };
    if (!clear(L, built, box, o.gap)) continue;
    const du = p.u + p.door;
    const walk = [];
    for (let v = bend(du) + s * 2; v !== near; v += s) walk.push(tile(du, v));
    if (walk.some((q) => built[q.y * W + q.x])) continue;
    const front = tile(du, near - s);
    for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) built[y * W + x] = 1;
    used.push({ b: { name: "", ...box, color: COLOR, kind: "house", front, district: o.district, style: p.style }, door: tile(du, near), walk });
    lo = Math.min(lo, p.u);
    hi = Math.max(hi, p.u + p.len - 1);
    n++;
  }
  // The lane is walked as far as its last house; the rest of the strip is open ground still.
  for (let u = Math.max(from, lo - 1); u <= Math.min(to, hi + 1); u++) {
    const p = tile(u, bend(u));
    pave(p.x, p.y);
  }
  for (const { b, door, walk } of used) {
    for (const q of walk) if (get(q) === "grass" || get(q) === "tree") tiles[q.y]![q.x] = "path";
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) tiles[y]![x] = "wall";
    tiles[door.y]![door.x] = "door";
    L.buildings.push(b);
  }
  // A tree or two on the grass left, never against a house, a path or a door.
  for (let i = 0; i < along / 7; i++) {
    const p = tile(2 + Math.floor(rng() * (along - 4)), 1 + Math.floor(rng() * (STRIP - 3)));
    let free = get(p) === "grass";
    for (let dy = -1; dy <= 1 && free; dy++) for (let dx = -1; dx <= 1; dx++) if (["path", "door", "wall"].includes(tiles[p.y + dy]?.[p.x + dx] ?? "")) free = false;
    if (free) tiles[p.y]![p.x] = "tree";
  }
  return n;
}

/** May a house stand here: open ground, a yard's width from its neighbours, no street or wall hard against it? */
function clear(L: Layout, built: Uint8Array, b: { x: number; y: number; w: number; h: number }, gap: number): boolean {
  const W = L.tiles[0]!.length;
  const H = L.tiles.length;
  if (b.x < 2 || b.y < 2 || b.x + b.w > W - 2 || b.y + b.h > H - 2) return false;
  for (let y = b.y - gap; y < b.y + b.h + gap; y++) for (let x = b.x - gap; x < b.x + b.w + gap; x++) {
    const t = L.tiles[y]?.[x];
    if (t === undefined) continue;
    if (built[y * W + x]) return false;
    const near = x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h;
    if (near && t !== "grass" && t !== "tree") return false;
  }
  return !(L.zones ?? []).some((z) => (z.kind === "fields" || z.kind === "square" || z.kind === "market") && b.x <= z.x1 && b.x + b.w > z.x0 && b.y <= z.y1 && b.y + b.h > z.y0);
}

/** The cheapest way over open ground from the streets to any of `goals`: its tiles, the goal first. Null if none can be reached. */
function reach(L: Layout, built: Uint8Array, goals: ReadonlySet<number>): number[] | null {
  const { tiles } = L;
  const [W, H] = [tiles[0]!.length, tiles.length];
  const street = (i: number) => {
    const t = tiles[Math.floor(i / W)]?.[i % W];
    return t === "path" || (t === "door" && !built[i]);
  };
  const fields = (L.zones ?? []).filter((z) => z.kind === "fields");
  const cost = (i: number): number => {
    if (built[i]) return Infinity;
    const [x, y] = [i % W, Math.floor(i / W)];
    if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return Infinity;
    const t = tiles[y]![x];
    const base = t === "path" ? 1 : t === "grass" ? 2 : t === "tree" ? 3 : Infinity;
    // Not hard along a house's wall, nor through the crops, if there's another way.
    let by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (built[(y + dy) * W + x + dx]) by = 6;
    return base + by + (fields.some((z) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) ? 6 : 0);
  };
  // The streets one can walk to from the road in.
  const start = nearestStreet(L, street);
  if (start < 0) return null;
  const best = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  const buckets: number[][] = [[start]];
  const stack = [start];
  while (stack.length > 0) {
    const i = stack.pop()!;
    for (const j of [i + 1, i - 1, i + W, i - W]) if (j >= 0 && j < W * H && !best.has(j) && Math.abs((j % W) - (i % W)) <= 1 && street(j)) {
      best.set(j, 0);
      buckets[0]!.push(j);
      stack.push(j);
    }
  }
  for (let c = 0; c < buckets.length; c++) for (const i of buckets[c] ?? []) {
    if (best.get(i) !== c) continue;
    if (goals.has(i)) {
      const out = [i];
      for (let j = prev.get(i); j !== undefined; j = prev.get(j)) out.push(j);
      return out;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const [x, y] = [(i % W) + dx, Math.floor(i / W) + dy];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const j = y * W + x;
      const next = c + cost(j) * (dx !== 0 && dy !== 0 ? 14 : 10);
      if (!Number.isFinite(next) || next >= (best.get(j) ?? Infinity)) continue;
      best.set(j, next);
      prev.set(j, i);
      (buckets[next] ??= []).push(j);
    }
  }
  return null;
}

function nearestStreet(L: Layout, street: (i: number) => boolean): number {
  const [W, H] = [L.tiles[0]!.length, L.tiles.length];
  let found = -1;
  let best = Infinity;
  for (let i = 0; i < W * H; i++) {
    const d = Math.abs((i % W) - L.start.x) + Math.abs(Math.floor(i / W) - L.start.y);
    if (d < best && street(i)) [found, best] = [i, d];
  }
  return found;
}
