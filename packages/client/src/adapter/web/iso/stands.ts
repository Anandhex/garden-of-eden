/**
 * What people work and sit at outdoors (`frame.stands`, server view/stands.ts): anvils, benches, tables, looms, tubs, counters and stools,
 * each in the place the server gave it, whether or not someone is at it. Nothing is decided here.
 */
import * as THREE from "three";
import type { PropPart, Stand } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";
import { shapeOf } from "./propMesh";

const legs = (w: number, d: number, h: number): PropPart[] => [-1, 1].flatMap((i) => [-1, 1].map((k): PropPart => ["b", "wood", (i * w) / 2, 0, (k * d) / 2, 0.05, h, 0.05]));

/** Each kind's shape, its middle at 0,0 and whoever is at it on the far side (-y), looking this way. */
const SHAPES: Record<Exclude<Stand["kind"], "stall">, readonly PropPart[]> = {
  anvil: [["c", "wood", 0, 0, 0, 0.3, 0.26, 0.27], ["b", "iron", 0, 0.26, 0, 0.2, 0.07, 0.14], ["b", "iron", 0, 0.33, 0, 0.4, 0.09, 0.13]],
  bench: [...legs(0.7, 0.24, 0.4), ["b", "wood", 0, 0.4, 0, 0.8, 0.05, 0.32], ["b", "pale", 0.05, 0.45, 0, 0.42, 0.03, 0.1], ["b", "iron", -0.28, 0.45, 0.05, 0.14, 0.04, 0.05]],
  trestle: [...legs(0.55, 0.2, 0.36), ["b", "pale", 0, 0.36, 0, 0.95, 0.04, 0.16], ["b", "straw", 0.1, 0, 0, 0.3, 0.02, 0.24]],
  table: [...legs(0.66, 0.26, 0.42), ["b", "pale", 0, 0.42, 0, 0.76, 0.04, 0.36], ["s", "white", 0, 0.46, 0, 0.26, 0.09, 0.18], ["s", "straw", 0.26, 0.46, 0.05, 0.15, 0.09, 0.11], ["s", "straw", -0.26, 0.46, 0.05, 0.15, 0.09, 0.11]],
  cauldron: [["b", "dark", 0, 0, 0, 0.34, 0.05, 0.08, 0.6], ["b", "dark", 0, 0, 0, 0.34, 0.05, 0.08, -0.6], ["s", "ember", 0, 0.03, 0, 0.18, 0.16, 0.18], ["s", "iron", 0, 0.14, 0, 0.4, 0.34, 0.4], ["c", "soot", 0, 0.4, 0, 0.32, 0.03, 0.36]],
  tub: [["c", "wood", 0, 0, 0, 0.42, 0.18, 0.5], ["c", "water", 0, 0.16, 0, 0.42, 0.03, 0.42], ["s", "white", 0.08, 0.17, 0.05, 0.18, 0.05, 0.14]],
  loom: [["b", "wood", -0.32, 0, 0, 0.05, 0.86, 0.06], ["b", "wood", 0.32, 0, 0, 0.05, 0.86, 0.06], ["b", "wood", 0, 0.82, 0, 0.72, 0.05, 0.05], ["b", "wood", 0, 0.34, 0, 0.72, 0.05, 0.05], ["b", "linen", 0, 0.39, 0, 0.54, 0.43, 0.02], ["b", "dyeB", 0, 0.39, 0.005, 0.54, 0.14, 0.022]],
  wheel: [["c", "wood", 0, 0.03, 0, 0.42, 0.05, 0.42], ["c", "dark", 0, 0.05, 0, 0.05, 0.28, 0.05], ["c", "pale", 0, 0.33, 0, 0.26, 0.03, 0.26], ["s", "clay", 0, 0.35, 0, 0.15, 0.18, 0.15]],
  desk: [...legs(0.5, 0.26, 0.38), ["b", "wood", 0, 0.38, 0, 0.6, 0.04, 0.34], ["b", "white", 0.04, 0.42, 0, 0.2, 0.01, 0.16], ["b", "hide", -0.2, 0.42, 0.04, 0.12, 0.05, 0.15]],
  stump: [["c", "wood", 0, 0, 0, 0.36, 0.24, 0.32], ["c", "pale", 0, 0.24, 0, 0.1, 0.2, 0.1], ["b", "logs", 0.34, 0, 0.05, 0.12, 0.1, 0.4]],
  stool: [["c", "pale", 0, 0.2, 0, 0.24, 0.04, 0.26], ["c", "wood", -0.07, 0, 0.05, 0.03, 0.2, 0.03], ["c", "wood", 0.07, 0, 0.05, 0.03, 0.2, 0.03], ["c", "wood", 0, 0, -0.08, 0.03, 0.2, 0.03]],
  counter: [...legs(0.74, 0.28, 0.4), ["b", "wood", 0, 0.4, 0, 0.86, 0.04, 0.38], ["b", "dyeA", 0, 0.14, 0.19, 0.84, 0.28, 0.015], ["s", "fruit", -0.26, 0.43, 0, 0.2, 0.12, 0.2], ["s", "cabbage", 0, 0.43, 0, 0.2, 0.13, 0.2], ["s", "grain", 0.26, 0.43, 0, 0.2, 0.1, 0.2]],
};
const TURN = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 } as const;
const AHEAD = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] } as const;
/** How far before whoever is at it a thing stands: a stool is where they are. */
const BEFORE = 0.62;
const UNDER = 0.2;

export class IsoStands {
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private meshes: THREE.InstancedMesh[] = [];
  private shown: readonly Stand[] | null = null;
  private key = "";

  constructor(private readonly ctx: IsoCtx) {}

  /** `again`: the land came in or changed, so everything is put back on it. */
  draw(again = false): void {
    const f = this.ctx.core.frame;
    const key = `${this.ctx.origin.x},${this.ctx.origin.y}|${(f.map?.locale?.colours ?? []).join()}`;
    if (!again && f.stands === this.shown && key === this.key) return;
    if (key !== this.key) for (const g of [...this.shapes.values()].splice(0)) g.dispose();
    if (key !== this.key) this.shapes.clear();
    this.shown = f.stands;
    this.key = key;
    for (const m of this.meshes) {
      this.ctx.scene.remove(m);
      m.dispose();
    }
    this.meshes = [];
    const by = new Map<keyof typeof SHAPES, Stand[]>();
    // The market's own five stalls are the market's to draw (raised.ts).
    for (const s of f.stands) if (s.kind !== "stall") (by.get(s.kind) ?? by.set(s.kind, []).get(s.kind)!).push(s);
    const [dyeA, dyeB, dyeC] = f.map?.locale?.colours ?? [];
    const at = new THREE.Matrix4();
    for (const [kind, list] of by) {
      let g = this.shapes.get(kind);
      if (!g) this.shapes.set(kind, (g = shapeOf(SHAPES[kind], { ...(dyeA ? { dyeA } : {}), ...(dyeB ? { dyeB } : {}), ...(dyeC ? { dyeC } : {}) })));
      const mesh = new THREE.InstancedMesh(g, this.material, list.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      list.forEach((s, i) => {
        const far = kind === "stool" ? UNDER : BEFORE;
        const x = s.x + 0.5 + AHEAD[s.face][0] * far;
        const y = s.y + 0.5 + AHEAD[s.face][1] * far;
        mesh.setMatrixAt(i, at.makeRotationY(TURN[s.face]).setPosition(x - this.ctx.origin.x, this.ctx.height.at(x, y), y - this.ctx.origin.y));
      });
      this.ctx.scene.add(mesh);
      this.meshes.push(mesh);
    }
  }
}
