/** How people walk in the 2.5D view (iso/walk.ts) and the ways the server gives them (view/frame.ts): no jumps, nobody over anybody. */
import { describe, expect, it } from "vitest";
import { routeBetween, straightWay } from "../../server/src/view/frame.js";
import { Pace, paceFor, Walker, walkAll, type Pt } from "../src/adapter/web/iso/walk";

const OPEN = () => false;
const FRAME = 1000 / 60;
const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

/** Run frames; returns the longest single move anyone made and the closest any two came. */
function run(all: Walker[], seconds: number, blocked: (x: number, z: number) => boolean = OPEN, each?: () => void) {
  let leap = 0;
  let close = Infinity;
  for (let i = 0; i < seconds * 60; i++) {
    const was = all.map((w) => ({ x: w.x, z: w.z }));
    walkAll(all, FRAME, blocked);
    all.forEach((w, k) => (leap = Math.max(leap, gap(w, was[k]!))));
    for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) close = Math.min(close, gap(all[a]!, all[b]!));
    each?.();
  }
  return { leap, close };
}

const to = (w: Walker, x: number, z: number, minute = 2000, tiles = 1) => w.send({ x, z }, [{ x, z }], minute, tiles);

describe("walking in the 2.5D view", () => {
  it("a traveller seven tiles on walks there over the minute, never put down there", () => {
    const w = new Walker("a", 0, 0);
    to(w, 7, 0, 2000, 7);
    const r = run([w], 2.5);
    expect(w.x).toBeCloseTo(7);
    expect(r.leap).toBeLessThan(0.1);
  });

  it("legs that come faster than they are walked are walked one after another, corners and all", () => {
    const w = new Walker("a", 0.5, 0.5);
    to(w, 4.5, 0.5, 100);
    to(w, 4.5, 4.5, 100);
    let cut = false;
    run([w], 4, OPEN, () => (cut ||= w.x < 3.5 && w.z > 1.2));
    expect(cut).toBe(false);
    expect([w.x, w.z]).toEqual([4.5, 4.5]);
  });

  it("two who meet head on go round each other", () => {
    const a = new Walker("a", 0, 0);
    const b = new Walker("b", 8, 0);
    to(a, 8, 0);
    to(b, 0, 0);
    const r = run([a, b], 8);
    expect(r.close).toBeGreaterThan(0.5);
    expect(r.leap).toBeLessThan(0.2);
    expect(a.x).toBeGreaterThan(7);
    expect(b.x).toBeLessThan(1);
  });

  it("someone standing in the way is walked round, and is back on their spot after", () => {
    const a = new Walker("a", 0, 0);
    const b = new Walker("b", 4, 0);
    to(a, 8, 0);
    const r = run([a, b], 10);
    expect(r.close).toBeGreaterThan(0.5);
    expect(a.x).toBeCloseTo(8, 0);
    expect(gap(b, { x: 4, z: 0 })).toBeLessThan(0.3);
  });

  it("several sent to one spot stand about it, not on each other", () => {
    const all = Array.from({ length: 5 }, (_, i) => new Walker(`p${i}`, i * 2, 6));
    for (const w of all) to(w, 4, 0);
    run(all, 12);
    for (let a = 0; a < all.length; a++) for (let b = 0; b < a; b++) expect(gap(all[a]!, all[b]!)).toBeGreaterThan(0.6);
    for (const w of all) expect(gap(w, { x: 4, z: 0 })).toBeLessThan(3);
  });

  it("the player goes straight on and the others make way", () => {
    const me = new Walker("player", 0, 0);
    me.player = me.firm = true;
    const b = new Walker("b", 3, 0);
    to(me, 6, 0);
    let off = 0;
    run([me, b], 5, OPEN, () => (off = Math.max(off, Math.abs(me.z))));
    expect(off).toBe(0);
    expect(me.x).toBeCloseTo(6);
  });

  it("nobody is pushed into a wall", () => {
    const wall = (_x: number, z: number) => z < 0 || z > 1;
    const a = new Walker("a", 0.5, 0.5);
    const b = new Walker("b", 6.5, 0.5);
    to(a, 6.5, 0.5);
    to(b, 0.5, 0.5);
    let inside = true;
    run([a, b], 9, wall, () => (inside &&= !wall(a.x, a.z) && !wall(b.x, b.z)));
    expect(inside).toBe(true);
    expect(a.x).toBeGreaterThan(5);
    expect(b.x).toBeLessThan(2);
  });

  it("learns how fast the clock goes, and tells a skip from a walk", () => {
    const p = new Pace();
    expect(p.heard(600, 0)).toBe(false);
    for (let i = 1; i <= 10; i++) p.heard(600 + i, i * 100);
    expect(p.ms).toBeLessThan(150);
    expect(p.heard(850, 1500)).toBe(true);
    expect(p.ms).toBeLessThan(150);
    expect(paceFor(1, 2000, 1)).toBeLessThan(1);
    expect(paceFor(20, 100, 1)).toBeLessThanOrEqual(7);
  });
});

describe("ways round walls", () => {
  // A house from (2, -3) to (4, 3).
  const house = (x: number, y: number) => x >= 2 && x <= 4 && y >= -3 && y <= 3;

  it("sends no way when the straight one is clear, else the corners round the house", () => {
    expect(routeBetween({ x: 0, y: 5 }, { x: 6, y: 5 }, house, 1500)).toBeUndefined();
    const way = routeBetween({ x: 0, y: 0 }, { x: 6, y: 0 }, house, 1500)!;
    expect(way.at(-1)).toEqual({ x: 6, y: 0 });
    expect(way.length).toBeLessThan(8);
    let at = { x: 0, y: 0 };
    for (const p of way) {
      expect(straightWay(at, p, house)).toBe(true);
      at = p;
    }
  });
});
