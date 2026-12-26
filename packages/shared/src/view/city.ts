/**
 * What a great place shows of its wealth, its calling and its magic (N135): towers along its walls and at its gates, a bridge over its moat,
 * turrets on its castle, a clock over its academy, a spire over its mages, lamps down its streets, fountains and statues in its squares,
 * clipped trees in its noble quarter, and its fine shops' windows. Laid out as the rest of dressing.ts is: from the map and the settlement
 * alone, the same every time. Nothing here is walked into that was not already in the way, but for what stands on the squares (`laySquares`,
 * part of the yards, which the townsfolk walk round).
 */
import { isGreat, pavedQuarter, type Calling, type GreatKind } from "../town/callings.js";
import type { Prop } from "./dressing.js";
import type { PropId } from "./propKinds.js";
import type { StageMap } from "./stage.js";

export interface CityNow {
  calling?: Calling;
  /** Magic lights the streets: 0 no, 1 yes, 2 it is what the place is known for. */
  magic: 0 | 1 | 2;
  /** The fine shops, by building, and the coffee houses. */
  shops: ReadonlyArray<{ b: number; kind: string }>;
  coffee: readonly number[];
}
type Built = StageMap["buildings"][number] & { compound?: { x: number; y: number; w: number; h: number; gate: { x: number; y: number } } };

const BIG = new Set(["town", "city", "capital"]);
/** What rises over each great building. */
const CROWN: Partial<Record<GreatKind, PropId>> = { academy: "clocktower", magetower: "magespire", baths: "dome", library: "dome", exchange: "clocktower", glasshouse: "chimneystack" };
/** The light each lamp gives, and how high: for the frame's lights. */
export const LAMP_PROPS: Partial<Record<PropId, "lamp" | "magic">> = { streetlamp: "lamp", magelamp: "magic", wardstone: "magic", magefountain: "magic", bay_enchanter: "magic" };

/** The quarter each tile lies in ("high_street"), or null. */
export function quarterAt(m: Pick<StageMap, "zones">, x: number, y: number): string | null {
  for (const z of m.zones) if (z.kind.startsWith("district:") && x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return z.kind.slice(9);
  return null;
}

/** The town wall's line: the outermost wall tiles that belong to no building, or null where there is no ring. */
export function ringOf(m: StageMap): { x0: number; y0: number; x1: number; y1: number } | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[y]![x] === "wall" && !m.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 < 0) return null;
  // A ring runs most of the way along its own north side; a walled quarter alone is not one.
  let n = 0;
  for (let x = x0; x <= x1; x++) if (m.tiles[y0]![x] === "wall") n++;
  return n > (x1 - x0) * 0.7 && x1 - x0 > 40 ? { x0, y0, x1, y1 } : null;
}

/** How far out from a gate its road is paved, in tiles. */
const GATE_WAY = 26;
/** Which tiles of a place's streets are laid with stone. */
export function pavedTiles(m: StageMap, size: string): Set<number> {
  const out = new Set<number>();
  if (!BIG.has(size)) return out;
  const zones = m.zones.filter((z) => z.kind.startsWith("district:") && pavedQuarter(size, z.kind.slice(9)));
  for (const z of zones) for (let y = Math.max(0, z.y0); y <= Math.min(m.h - 1, z.y1); y++) for (let x = Math.max(0, z.x0); x <= Math.min(m.w - 1, z.x1); x++) if (m.tiles[y]![x] === "path") out.add(y * m.w + x);
  // The way up to each gate is paved too, so a traveller comes to the walls on stone.
  const r = ringOf(m);
  if (r) {
    const way = (x: number, y: number) => m.tiles[y]?.[x] === "path";
    const lead = (x: number, y: number, dx: number, dy: number) => {
      if (!way(x, y)) return;
      for (let k = 1; k <= GATE_WAY; k++) if (way(x + dx * k, y + dy * k)) out.add((y + dy * k) * m.w + x + dx * k);
    };
    for (let x = r.x0; x <= r.x1; x++) { lead(x, r.y0, 0, -1); lead(x, r.y1, 0, 1); }
    for (let y = r.y0; y <= r.y1; y++) { lead(r.x0, y, -1, 0); lead(r.x1, y, 1, 0); }
  }
  return out;
}

/** What stands in the squares for good: a fountain or a statue in each paved one but the market's own. */
export function squareThings(m: StageMap, size: string, calling: Calling | undefined): Array<{ k: PropId; x: number; y: number }> {
  if (!BIG.has(size)) return [];
  const out: Array<{ k: PropId; x: number; y: number }> = [];
  m.zones.filter((z) => z.kind === "plaza").forEach((z, i) => {
    const mid = { x: Math.floor((z.x0 + z.x1) / 2), y: Math.floor((z.y0 + z.y1) / 2) };
    // Off the way through: a gate's square has its street down the middle.
    const y = z.id === "plaza_gate" ? z.y0 + 1 : mid.y;
    out.push({ k: calling === "arcane" ? "magefountain" : i % 2 === 0 ? (calling === "academy" ? "scholarstatue" : "statue") : "fountain", x: mid.x, y });
  });
  return out;
}

const SIDES = [{ dx: 0, dy: 1, turn: 0 }, { dx: 1, dy: 0, turn: Math.PI / 2 }, { dx: 0, dy: -1, turn: Math.PI }, { dx: -1, dy: 0, turn: -Math.PI / 2 }] as const;
const frontSide = (b: Built): number => (!b.front ? 0 : b.front.y >= b.y + b.h ? 0 : b.front.x >= b.x + b.w ? 1 : b.front.y < b.y ? 2 : 3);

/** Everything of a great place that comes and goes with its fortunes. `blocked`: the yards' tiles, kept clear. */
export function layCity(m: StageMap, size: string, wealth: number, city: CityNow, blocked: ReadonlySet<number>): Prop[] {
  if (!BIG.has(size)) return [];
  const { w } = m;
  const out: Prop[] = [];
  const add = (k: PropId, x: number, y: number, turn = 0, s = 1) => out.push({ k, x, y, turn, size: s });
  const tile = (x: number, y: number) => m.tiles[y]?.[x];
  const buildings = m.buildings as readonly Built[];

  // ---- the walls ----
  const ring = ringOf(m);
  if (ring) {
    const wall = (x: number, y: number) => tile(x, y) === "wall";
    for (const [x, y] of [[ring.x0, ring.y0], [ring.x1, ring.y0], [ring.x0, ring.y1], [ring.x1, ring.y1]] as const) add("walltower", x + 0.5, y + 0.5, 0, 1.15);
    const line = (along: boolean, at: number, from: number, to: number) => {
      const t = (k: number) => (along ? { x: k, y: at } : { x: at, y: k });
      let last = from;
      for (let k = from + 1; k < to; k++) {
        const here = t(k);
        const next = t(k + 1);
        // Two towers to a gate, one each side of the gap.
        const gate = wall(here.x, here.y) !== wall(next.x, next.y);
        if (gate) {
          const p = wall(here.x, here.y) ? here : next;
          add("gatetower", p.x + 0.5, p.y + 0.5, along ? (at === ring.y0 ? Math.PI : 0) : at === ring.x0 ? -Math.PI / 2 : Math.PI / 2);
          last = k;
        } else if (k - last >= 15 && to - k > 6 && wall(here.x, here.y) && ![1, 2, 3, 4, 5].some((q) => !wall(t(k + q).x, t(k + q).y))) {
          add("walltower", here.x + 0.5, here.y + 0.5);
          last = k;
        }
      }
    };
    line(true, ring.y0, ring.x0, ring.x1);
    line(true, ring.y1, ring.x0, ring.x1);
    line(false, ring.x0, ring.y0, ring.y1);
    line(false, ring.x1, ring.y0, ring.y1);
    // ---- the bridges over the moat: planks, a rail each side, and the chains that lift them ----
    if (city.calling === "fortress") for (const [s, along] of [[0, true], [1, false], [2, true], [3, false]] as const) {
      const d = SIDES[s]!;
      const edge = s === 0 ? ring.y1 : s === 1 ? ring.x1 : s === 2 ? ring.y0 : ring.x0;
      const [a0, a1] = along ? [ring.x0, ring.x1] : [ring.y0, ring.y1];
      const at = (a: number, o: number) => (along ? { x: a, y: edge + d.dy * o } : { x: edge + d.dx * o, y: a });
      const dry = (a: number) => [2, 3, 4].every((o) => { const p = at(a, o); return tile(p.x, p.y) !== "water" && tile(p.x, p.y) !== undefined; });
      for (let a = a0; a <= a1; a++) {
        if (!dry(a)) continue;
        for (const o of [2, 3, 4]) {
          const p = at(a, o);
          add("bridgedeck", p.x + 0.5, p.y + 0.5, d.turn);
          for (const q of [-1, 1]) if (!dry(a + q)) add("bridgerail", p.x + 0.5 + (along ? q * 0.45 : 0), p.y + 0.5 + (along ? 0 : q * 0.45), d.turn + Math.PI / 2);
        }
        for (const q of [-1, 1]) if (!dry(a + q)) { const p = at(a + q * 0.6, 1.2); add("drawchain", p.x + 0.5, p.y + 0.5, d.turn); }
      }
    }
  }

  // ---- the great buildings ----
  buildings.forEach((b, n) => {
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    if (b.kind === "castle" || b.kind === "palace") {
      for (const [x, y] of [[b.x + 0.5, b.y + 0.5], [b.x + b.w - 0.5, b.y + 0.5], [b.x + 0.5, b.y + b.h - 0.5], [b.x + b.w - 0.5, b.y + b.h - 0.5]] as const) add("turret", x, y, 0, b.kind === "castle" ? 1.4 : 1.25);
      if (b.kind === "palace") add("dome", cx, cy, 0, 1.25);
      else add("gatetower", cx, cy, 0, 1.7);
      const c = b.compound;
      if (c) {
        for (const [x, y] of [[c.x, c.y], [c.x + c.w - 1, c.y], [c.x, c.y + c.h - 1], [c.x + c.w - 1, c.y + c.h - 1]] as const) add("walltower", x + 0.5, y + 0.5);
        for (const q of [-1, 1]) {
          add("gatetower", c.gate.x + 0.5 + q * 2, c.gate.y + 0.5, 0, 0.85);
          add("banner", b.x + b.w / 2 + q * 2.6, b.y + b.h + 0.7);
        }
      }
      return;
    }
    if (isGreat(b.kind)) {
      const crown = CROWN[b.kind];
      const f = SIDES[frontSide(b)]!;
      if (crown) add(crown, b.kind === "academy" || b.kind === "exchange" ? cx : cx, cy, f.turn, b.kind === "library" ? 0.8 : 1);
      if (b.front) for (const q of [-2, 2]) {
        const x = b.front.x + (f.dx === 0 ? q : 0);
        const y = b.front.y + (f.dy === 0 ? q : 0);
        if (tile(x, y) !== "grass" || blocked.has(y * w + x)) continue;
        add(b.kind === "magehall" || b.kind === "magetower" ? "wardstone" : b.kind === "arsenal" || b.kind === "theatre" ? "banner" : b.kind === "academy" ? "scholarstatue" : "topiary", x + 0.5, y + 0.5, f.turn, 0.9);
      }
    }
    void n;
  });

  // ---- the fine shops and coffee houses ----
  const front = (n: number, put: (x: number, y: number, along: readonly [number, number], turn: number, k: number) => void) => {
    const b = buildings[n];
    if (!b?.front) return;
    const s = SIDES[frontSide(b)]!;
    const along = [s.dy !== 0 ? 1 : 0, s.dx !== 0 ? 1 : 0] as const;
    // The foot of the wall under the door's middle, and each wall tile beside it.
    const fx = s.dx > 0 ? b.x + b.w : s.dx < 0 ? b.x : b.front.x + 0.5;
    const fy = s.dy > 0 ? b.y + b.h : s.dy < 0 ? b.y : b.front.y + 0.5;
    for (const k of [-2, 2, -1, 1, -3, 3]) {
      const x = fx + along[0] * k;
      const y = fy + along[1] * k;
      if (s.dy !== 0 ? x < b.x + 0.4 || x > b.x + b.w - 0.4 : y < b.y + 0.4 || y > b.y + b.h - 0.4) continue;
      put(x, y, along, s.turn, k);
    }
  };
  for (const x of city.shops) {
    let done = 0;
    front(x.b, (px, py, _a, turn, k) => {
      if (Math.abs(k) !== 2 || done > 0) return;
      done++;
      add(`bay_${x.kind}` as PropId, px, py, turn);
      add("awning_fine", px, py, turn, 0.92);
    });
  }
  for (const b of city.coffee) front(b, (px, py, _a, turn, k) => { if (Math.abs(k) === 2) add("cafetable", px, py, turn); });

  // ---- lamps down the good streets, and gardens in the noble quarter ----
  const lamp: PropId = city.magic > 0 ? "magelamp" : "streetlamp";
  const paved = pavedTiles(m, size);
  const every = size === "town" ? 13 : 10;
  const stood: Array<[number, number]> = [];
  for (let y = 2; y < m.h - 2; y++) for (let x = 2; x < w - 2; x++) {
    if (tile(x, y) !== "grass" || blocked.has(y * w + x)) continue;
    const s = SIDES.find((q) => paved.has((y + q.dy) * w + x + q.dx));
    if (!s || buildings.some((b) => b.front && Math.abs(b.front.x - x) < 2 && Math.abs(b.front.y - y) < 2)) continue;
    // Only by a real street, not a footpath to a door.
    if (![1, 2].every((k) => paved.has((y + s.dy * k) * w + x + s.dx * k) && paved.has((y + s.dy * k + s.dx) * w + x + s.dx * k + s.dy))) continue;
    if (!stood.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < every)) {
      stood.push([x, y]);
      add(lamp, x + 0.5, y + 0.5, s.turn);
      continue;
    }
    const q = quarterAt(m, x, y);
    if ((q === "noble" || q === "palace" || q === "cathedral" || (q === "high_street" && wealth > 0.6)) && (x * 7 + y * 3) % 5 === 0) add((x + y) % 3 === 0 ? "topiary" : "flowerbed", x + 0.5, y + 0.5);
  }
  return out;
}
