/**
 * Inner life (N98) in the 2.5D view, in simple shapes from the frame's `locale.mind`: circles of regulars (D5) as a ring of stools with
 * the same few figures (a table at the inn, a ring by the well, a bench of old men by the hall, the youths' corner in the square); this
 * week's quarrel (D1) as a fence between two neighbours' houses with two figures at it and a red flag of temper; houses left by a family
 * that moved away (P7) with dark shutters across the door; an oath sworn in public (P9) as a raised white banner at the temple or hall;
 * the mad (P4) in the square with a crowd gathered round (worship, pity) or kept off (fear); lovers meeting at night (D3) at the edge of
 * the place; drunks (P3) about the inn after dark. Redrawn only when it, the hour's dark or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Mind = NonNullable<NonNullable<Frame["map"]["locale"]>["mind"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];

export class IsoMind {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(mind: Mind | undefined, buildings: readonly Building[], hour: number): void {
    const dark = hour >= 20 || hour < 4;
    const key = JSON.stringify([mind ?? null, buildings.length, this.ctx.origin, dark]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!mind || buildings.length === 0) return;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number) => {
      const m = new THREE.Mesh(g, mat(color));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const figure = (x: number, y: number, k: number) => put(new THREE.CylinderGeometry(0.11, 0.15, 0.9, 6), FOLK[k % FOLK.length]!, x, y, 0.45);
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const at = (kind: string) => {
      const b = buildings.find((x) => x.kind === kind);
      return b ? door(b) : null;
    };
    // ---- D5 circles: the same faces in the same place ----
    for (const c of mind.circles) {
      const spot = c.kind === "regulars" ? at("inn") : c.kind === "well" ? at("well") ?? { x: mid.x - 2, y: mid.y + 2 } : c.kind === "bench" ? at("hall") ?? { x: mid.x + 3, y: mid.y - 2 } : { x: mid.x - 3, y: mid.y - 2 };
      if (!spot) continue;
      const cx = spot.x + (c.kind === "regulars" ? 1.5 : 0.8);
      const cy = spot.y + 1;
      if (c.kind === "regulars") put(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 10), 0x6a4a2a, cx, cy, 0.6);
      if (c.kind === "bench") put(new THREE.BoxGeometry(1.6, 0.08, 0.3), 0x7a5a3a, cx, cy, 0.35);
      for (let k = 0; k < c.faces; k++) {
        const a = (k / c.faces) * Math.PI * 2;
        if (c.kind === "bench") figure(cx - 0.6 + k * 0.3, cy - 0.1, k);
        else figure(cx + Math.cos(a) * 0.8, cy + Math.sin(a) * 0.8, k);
      }
    }
    // ---- D1 a quarrel at the fence between two houses ----
    if (mind.quarrel && mind.quarrel.homes.length === 2) {
      const a = byId.get(mind.quarrel.homes[0]!);
      const b = byId.get(mind.quarrel.homes[1]!);
      if (a && b) {
        const da = door(a);
        const db = door(b);
        const fx = (da.x + db.x) / 2;
        const fy = (da.y + db.y) / 2 + 0.6;
        put(new THREE.BoxGeometry(1.6, 0.06, 0.06), 0x7a5a3a, fx, fy, 0.5);
        put(new THREE.BoxGeometry(1.6, 0.06, 0.06), 0x7a5a3a, fx, fy, 0.3);
        for (const dx of [-0.7, 0, 0.7]) put(new THREE.BoxGeometry(0.07, 0.7, 0.07), 0x6a4a2a, fx + dx, fy, 0.35);
        figure(fx - 0.4, fy - 0.45, 0);
        figure(fx + 0.4, fy + 0.45, 2);
        put(new THREE.BoxGeometry(0.18, 0.12, 0.02), 0xc8302a, fx, fy, 1.3);
      }
    }
    // ---- P7 a house left empty, shutters closed ----
    for (const id of mind.shut) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.5, 0.7, 0.04), 0x3a2e24, d.x, d.y - 0.48, 0.5);
      put(new THREE.BoxGeometry(0.56, 0.06, 0.05), 0x2a2018, d.x, d.y - 0.46, 0.5);
    }
    // ---- P9 an oath sworn in public: a white banner on a pole ----
    if (mind.oath) {
      const d = at(mind.oath === "hall" ? "hall" : "temple") ?? mid;
      put(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), 0x6a5232, d.x + 1, d.y + 0.6, 1.1);
      put(new THREE.BoxGeometry(0.6, 0.4, 0.02), 0xf2efe6, d.x + 1.3, d.y + 0.6, 1.9);
    }
    // ---- P4 the mad in the square, and how the place takes them ----
    for (let k = 0; k < mind.mad; k++) {
      const mx = mid.x + 1 + k * 2.5;
      const my = mid.y + 1;
      put(new THREE.CylinderGeometry(0.1, 0.15, 0.95, 6), 0xe8e4d8, mx, my, 0.48);
      const ring = mind.madSeen === "fear" ? 2.4 : 1.1;
      const n = mind.madSeen === "fear" ? 3 : 5;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + k;
        figure(mx + Math.cos(a) * ring, my + Math.sin(a) * ring, j + 1);
      }
    }
    if (!dark) return;
    // ---- D3 lovers meeting at night at the edge of the place ----
    for (let k = 0; k < mind.trysts; k++) {
      const lx = x1 + 1.5 + k * 2;
      const ly = y0 + 2 + k * 3;
      figure(lx, ly, 3);
      figure(lx + 0.3, ly, 5);
    }
    // ---- P3 drunks about the inn after dark ----
    const inn = at("inn");
    if (inn) for (let k = 0; k < mind.drunks; k++) put(new THREE.CylinderGeometry(0.11, 0.15, 0.9, 6), 0x7a5a4a, inn.x - 1 + (k % 3) * 0.9, inn.y + 1.6 + Math.floor(k / 3) * 0.8, 0.4).rotation.z = k % 2 ? 0.25 : -0.2;
  }
}
