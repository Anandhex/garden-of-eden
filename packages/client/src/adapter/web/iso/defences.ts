/**
 * A place's defences (N91) in the 2.5D view: a ditch dug round it, a palisade of stakes or stone walls inside it, with a gate gap in the
 * middle of each side and wherever a road or a street runs through it (N106: roads reach a place all round, not only at one gate). Drawn round the place's buildings from the frame's `locale.defences`: a rotting palisade has stakes missing, a
 * place that has outgrown its ring has houses outside it, and a work under way stands part built in raw wood or pale stone.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Defences = NonNullable<NonNullable<Frame["map"]["locale"]>["defences"]>;
type Building = NonNullable<Frame["plan"]>[number];

const mat = (color: number, opacity = 1) => new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
/** A stable 0..1 for a post, so the same stakes are missing on every draw. */
const hash = (i: number, salt: number) => {
  let x = Math.imul(i ^ (salt * 0x9e3779b9), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
};

const MADE = new Set(["terrain/road", "terrain/path", "terrain/bridge", "terrain/ford"]);
/** How far out of the ring's line its works stand: the ditch is the outermost. */
const OUT = 3;

/** The ring's middle and half sizes: the buildings' box, as much of it as the ring was built round (`cover`). */
function extent(def: Defences, buildings: readonly Building[]): { cx: number; cy: number; hw: number; hh: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of buildings) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  const k = Math.sqrt(Math.max(0.2, Math.min(1, def.cover)));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: ((x1 - x0) / 2) * k + 2, hh: ((y1 - y0) / 2) * k + 2 };
}

export class IsoDefences {
  private group = new THREE.Group();
  private key = "";
  /** Made ground seen under the ring so far ("x,y"), as the land round the player comes and goes. */
  private readonly ways = new Set<string>();
  private waysOf = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  /** `land`: patches of the land came with this frame, so a road may now be known under the ring. */
  draw(def: Defences | undefined, buildings: readonly Building[], land = false): void {
    const place = JSON.stringify([def ?? null, buildings.length, buildings[0]?.x, buildings[0]?.y]);
    if (place !== this.waysOf) {
      this.waysOf = place;
      this.ways.clear();
      land = true;
    }
    if (land && def) this.lookForWays(def, buildings);
    const key = JSON.stringify([place, this.ways.size, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!def || buildings.length === 0) return;
    const { cx, cy, hw, hh } = extent(def, buildings);
    const work = def.work;
    // Each ring: the perimeter walked side by side, as many steps as `share` of it reaches (a work part done).
    const ring = (pad: number, step: number, share: number, put: (x: number, y: number, along: "x" | "y", i: number) => void) => {
      const sides: Array<[number, number, number, number, "x" | "y"]> = [
        [cx - hw - pad, cy - hh - pad, cx + hw + pad, cy - hh - pad, "x"],
        [cx + hw + pad, cy - hh - pad, cx + hw + pad, cy + hh + pad, "y"],
        [cx + hw + pad, cy + hh + pad, cx - hw - pad, cy + hh + pad, "x"],
        [cx - hw - pad, cy + hh + pad, cx - hw - pad, cy - hh - pad, "y"],
      ];
      const total = sides.reduce((a, [ax, ay, bx, by]) => a + Math.hypot(bx - ax, by - ay), 0);
      let walked = 0;
      let i = 0;
      for (const [ax, ay, bx, by, along] of sides) {
        const len = Math.hypot(bx - ax, by - ay);
        for (let t = 0; t <= len; t += step, i++) {
          if ((walked + t) / total > share) return;
          // A gate in the middle of each side.
          if (Math.abs(t - len / 2) < 1.2) continue;
          const x = ax + ((bx - ax) * t) / len;
          const y = ay + ((by - ay) * t) / len;
          if (this.ways.has(`${Math.floor(x)},${Math.floor(y)}`)) continue;
          put(x, y, along, i);
        }
        walked += len;
      }
    };
    const o = this.ctx.origin;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, up: number) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      mesh.castShadow = up > 0.05;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    // The ditch: dark earth outside the ring, fainter as it silts up.
    const ditchShare = work?.kind === "ditch" ? work.share : def.ditch !== undefined ? 1 : 0;
    if (ditchShare > 0) {
      const m = mat(0x3b2a1c, 0.35 + 0.5 * ((def.ditch ?? 60) / 100));
      ring(2.2, 1, ditchShare, (x, y, along) => add(new THREE.PlaneGeometry(along === "x" ? 1.05 : 0.9, along === "x" ? 0.9 : 1.05).rotateX(-Math.PI / 2), m, x, y, 0.012));
    }
    // Stone walls stand where the palisade did.
    const stoneShare = work?.kind === "stone" ? work.share : 0;
    if (def.stone > 0 || stoneShare > 0) {
      const tall = 1.3 + 0.35 * Math.max(1, def.stone);
      const old = mat(0x8a857c);
      const fresh = mat(0xc9c2b0);
      if (def.stone > 0) ring(0.8, 1, 1, (x, y, along) => add(new THREE.BoxGeometry(along === "x" ? 1.02 : 0.5, tall, along === "x" ? 0.5 : 1.02), old, x, y, tall / 2));
      if (stoneShare > 0) ring(0.4, 1, stoneShare, (x, y, along) => add(new THREE.BoxGeometry(along === "x" ? 1.02 : 0.45, tall * 0.8, along === "x" ? 0.45 : 1.02), fresh, x, y, tall * 0.4));
    }
    // The palisade: sharpened stakes, some missing as it rots; raw wood while it goes up.
    const palShare = work?.kind === "palisade" ? work.share : def.palisade !== undefined ? 1 : 0;
    if (palShare > 0 && def.stone === 0) {
      const cond = work?.kind === "palisade" ? 100 : (def.palisade ?? 100);
      const wood = mat(work?.kind === "palisade" ? 0xa9824f : cond < 50 ? 0x4e3d2c : 0x6b4f33);
      ring(0.8, 0.45, palShare, (x, y, _along, i) => {
        if (hash(i, 7) > 0.15 + 0.85 * (cond / 100)) return;
        const h = 1.1 + hash(i, 3) * 0.3;
        add(new THREE.CylinderGeometry(0.05, 0.11, h, 5), wood, x, y, h / 2);
      });
    }
  }

  /** Note the made ground in the band the ring stands in, from the patches at hand. */
  private lookForWays(def: Defences, buildings: readonly Building[]): void {
    if (buildings.length === 0) return;
    const { cx, cy, hw, hh } = extent(def, buildings);
    const m = this.ctx.core.frame;
    for (const p of m.patches.values()) {
      if (p.x0 + p.w < cx - hw - OUT || p.x0 > cx + hw + OUT || p.y0 + p.h < cy - hh - OUT || p.y0 > cy + hh + OUT) continue;
      for (let y = p.y0; y < p.y0 + p.h; y++) for (let x = p.x0; x < p.x0 + p.w; x++) {
        const dx = Math.abs(x + 0.5 - cx) - hw;
        const dy = Math.abs(y + 0.5 - cy) - hh;
        const off = Math.max(dx, dy);
        if (off < -1 || off > OUT) continue;
        if (MADE.has(m.tileAt(x, y)?.ground ?? "")) this.ways.add(`${x},${y}`);
      }
    }
  }
}
