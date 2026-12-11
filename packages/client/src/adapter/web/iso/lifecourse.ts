/**
 * A whole life (N93) in the 2.5D view, in simple shapes from the frame's `locale.life`: a dark wreath on the door of a house in mourning,
 * a white ribbon on one with a newborn, a bench by the door where an old master sits watching the work he handed on, a pot and a short
 * line of waiting figures at the temple's almshouse, a ring of stools under a tree where the elders sit in council, and a few small
 * ragged figures about the middle of the place (street children). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Life = NonNullable<NonNullable<Frame["map"]["locale"]>["lifecourse"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });

export class IsoLifecourse {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(life: Life | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([life ?? null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!life || buildings.length === 0) return;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number) => {
      const m = new THREE.Mesh(g, mat(color));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    /** The door of a building (its tile, or the middle of its front). */
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    for (const id of life.wreaths) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      put(new THREE.TorusGeometry(0.16, 0.05, 6, 12), 0x1e3020, d.x, d.y - 0.45, 1.1);
      put(new THREE.BoxGeometry(0.06, 0.22, 0.02), 0x111114, d.x, d.y - 0.44, 0.9);
    }
    for (const id of life.newborn) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.12, 0.3, 0.02), 0xf2efe6, d.x + 0.25, d.y - 0.44, 1.0);
    }
    for (const id of life.benches) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.9, 0.08, 0.3), 0x7a5a3a, d.x + 0.8, d.y + 0.2, 0.35);
      put(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 6), 0x5a5048, d.x + 0.8, d.y + 0.2, 0.7);
    }
    const temple = buildings.find((b) => b.kind === "temple");
    if (life.almshouse && temple) {
      const d = door(temple);
      put(new THREE.CylinderGeometry(0.25, 0.2, 0.35, 10), 0x2a2420, d.x - 1, d.y + 0.4, 0.18);
      for (let k = 0; k < life.almshouse.queue; k++) put(new THREE.CylinderGeometry(0.11, 0.15, 0.9, 6), 0x6a5e50, d.x - 1 + (k + 1) * 0.45, d.y + 0.9, 0.45);
    }
    // The middle of the place: the council's tree, and the street children about it.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (life.council) {
      put(new THREE.CylinderGeometry(0.15, 0.2, 1.6, 6), 0x5a4030, cx + 2, cy + 2, 0.8);
      put(new THREE.SphereGeometry(1.1, 8, 6), 0x3e6a2e, cx + 2, cy + 2, 2.1);
      for (let k = 0; k < life.council; k++) {
        const a = (k / life.council) * Math.PI * 2;
        put(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 6), 0x7a5a3a, cx + 2 + Math.cos(a) * 1.4, cy + 2 + Math.sin(a) * 1.4, 0.15);
      }
    }
    for (let k = 0; k < (life.street ?? 0); k++) put(new THREE.CylinderGeometry(0.08, 0.11, 0.55, 5), 0x6a5a48, cx - 1.5 + (k % 3) * 0.5, cy - 1 + Math.floor(k / 3) * 0.6, 0.28);
  }
}
