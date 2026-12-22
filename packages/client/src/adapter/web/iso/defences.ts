/**
 * A place's defences (N91) in the 2.5D view: a ditch dug round it, a palisade of stakes or stone walls inside it, along the line the
 * server's stage gives (broken wherever a street, a house or water crosses it). A rotting palisade has stakes missing, a place that has
 * outgrown its ring has stretches with none, and a work under way stands part built in raw wood or pale stone. Its gate stands where the
 * road goes out: open, or shut and barred (a siege, a dusk rule, strangers kept out).
 */
import * as THREE from "three";
import { C, HOUSE, Scenery, type Building, type Locale } from "./scenery";

type Defences = NonNullable<Locale["defences"]>;
type Side = "n" | "e" | "s" | "w";
const OUT: Record<Side, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** A stable 0..1 for a post, so the same stakes are missing on every draw. */
const hash = (i: number, salt: number) => {
  let x = Math.imul(i ^ (salt * 0x9e3779b9), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
};

/** What else the gate shows: shut, two flags over it (a place of mixed loyalties), fires lit along the line (a panic). */
export interface GateState {
  shut: boolean;
  mixed: boolean;
  alarm: boolean;
}

export class IsoDefences extends Scenery {
  draw(def: Defences | undefined, gate: GateState, plan: readonly Building[]): void {
    if (!this.begin(def || gate.shut || gate.mixed || gate.alarm ? [def ?? null, gate] : null, plan)) return;
    const stage = this.ctx.core.frame.stage!;
    const ring = stage.ring;
    const total = ring.reduce((a, r) => a + Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0) + 1, 0);
    /** Walk the line `step` by `step`, as far round as `share` of it, `out` tiles outside it. */
    const along = (share: number, step: number, out: number, put: (x: number, y: number, flat: boolean, i: number) => void) => {
      let walked = 0;
      let i = 0;
      for (const r of ring) {
        const len = Math.abs(r.x1 - r.x0) + Math.abs(r.y1 - r.y0) + 1;
        const [dx, dy] = [Math.sign(r.x1 - r.x0), Math.sign(r.y1 - r.y0)];
        const [ox, oy] = OUT[r.side];
        for (let t = step / 2 - 0.5; t <= len - 0.5; t += step, i++) {
          if ((walked + t) / Math.max(1, total) > share) return;
          put(r.x0 + 0.5 + dx * t + ox * out, r.y0 + 0.5 + dy * t + oy * out, dx !== 0, i);
        }
        walked += len;
      }
    };
    if (def) {
      const work = def.work;
      // The ditch: dark earth outside the line, fainter as it silts up, the dug earth banked behind it.
      const ditch = work?.kind === "ditch" ? work.share : def.ditch !== undefined ? def.cover : 0;
      if (ditch > 0) {
        const fresh = (def.ditch ?? 60) / 100;
        const dark = new THREE.Color(0x5a5a3c).lerp(new THREE.Color(0x2c2016), fresh).getHex();
        along(ditch, 1, 0.75, (x, y) => this.patch(x, y, 1.02, 1.02, dark, 0.012));
        along(ditch, 1, 0.15, (x, y, flat) => this.box(x, y, flat ? 1.05 : 0.45, 0.16, flat ? 0.45 : 1.05, C.earth, -0.04));
      }
      if (!stage.walled) {
        // Stone walls stand where the palisade did, with merlons.
        const tall = 1.3 + 0.35 * Math.max(1, def.stone);
        const wall = (share: number, h: number, colour: number) =>
          along(share, 1, -0.2, (x, y, flat, i) => {
            this.box(x, y, flat ? 1.02 : 0.5, h, flat ? 0.5 : 1.02, colour);
            if (i % 2) this.box(x, y, 0.5, 0.28, 0.5, colour, h);
          });
        if (def.stone > 0) wall(def.cover, tall, 0x8a857c);
        else if (work?.kind === "stone") wall(work.share, tall * 0.8, 0xc9c2b0);
        // The palisade: sharpened stakes, some missing as it rots; raw wood while it goes up.
        const pal = work?.kind === "palisade" ? work.share : def.palisade !== undefined ? def.cover : 0;
        if (pal > 0 && def.stone === 0) {
          const cond = work?.kind === "palisade" ? 100 : (def.palisade ?? 100);
          const wood = work?.kind === "palisade" ? 0xa9824f : cond < 50 ? 0x4e3d2c : 0x6b4f33;
          along(pal, 0.34, -0.1, (x, y, _flat, i) => {
            if (hash(i, 7) > 0.15 + 0.85 * (cond / 100)) return;
            const h = 1.15 + hash(i, 3) * 0.3;
            this.cyl(x, y, 0.13, h, wood, 0, 0.12, 5);
            this.cone(x, y, 0.12, 0.22, wood, h, 5);
          });
        }
      }
    }
    // The gate: the gap in the line where the road goes out, nearest the ground kept by the gate.
    const by = this.spot("waiting");
    let gap: { x: number; y: number; len: number; flat: boolean } | null = null;
    let best = Infinity;
    ring.forEach((a, k) => {
      const b = ring[k + 1];
      if (!b || b.side !== a.side) return;
      const len = Math.abs(b.x0 - a.x1) + Math.abs(b.y0 - a.y1) - 1;
      const x = (a.x1 + b.x0) / 2 + 0.5;
      const y = (a.y1 + b.y0) / 2 + 0.5;
      const far = by ? Math.hypot(x - by.x, y - by.y) : 0;
      if (len >= 2 && len <= 6 && far < best) [gap, best] = [{ x, y, len, flat: a.y1 === b.y0 }, far];
    });
    const standing = def && !stage.walled && (def.stone > 0 || def.palisade !== undefined);
    if (gap && best < 30 && (standing || gate.shut || gate.mixed)) {
      const g = gap as { x: number; y: number; len: number; flat: boolean };
      const half = g.len / 2;
      const [ux, uy] = g.flat ? [1, 0] : [0, 1];
      for (const s of [-1, 1]) {
        this.box(g.x + ux * s * half, g.y + uy * s * half, 0.4, 2.3, 0.4, C.darkWood);
        this.cone(g.x + ux * s * half, g.y + uy * s * half, 0.32, 0.35, C.thatch, 2.3, 4);
        if (gate.mixed) this.flag(g.x + ux * s * half, g.y + uy * s * half, HOUSE[s > 0 ? 1 : 0]!, 3.4);
      }
      if (gate.shut) {
        this.box(g.x, g.y, g.flat ? g.len - 0.3 : 0.14, 1.6, g.flat ? 0.14 : g.len - 0.3, 0x5e4430);
        for (const up of [0.4, 1.15]) this.box(g.x, g.y, g.flat ? g.len : 0.26, 0.16, g.flat ? 0.26 : g.len, 0x35281c, up);
      } else if (standing) for (const s of [-1, 1]) this.box(g.x + ux * s * half - uy * 0.8, g.y + uy * s * half - ux * 0.8, g.flat ? 0.12 : 1.5, 1.6, g.flat ? 1.5 : 0.12, 0x5e4430);
    }
    if (gate.alarm) for (const side of ["n", "e", "s", "w"] as const) {
      const run = ring.filter((r) => r.side === side).sort((a, b) => Math.abs(b.x1 - b.x0) + Math.abs(b.y1 - b.y0) - Math.abs(a.x1 - a.x0) - Math.abs(a.y1 - a.y0))[0];
      if (run) this.brazier((run.x0 + run.x1) / 2 + 0.5 - OUT[side][0], (run.y0 + run.y1) / 2 + 0.5 - OUT[side][1]);
    }
  }
}
