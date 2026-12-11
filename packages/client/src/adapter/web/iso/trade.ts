/**
 * A place's market (N94) in the 2.5D view, in simple geometry like defences.ts: its mill (a stone tower with four sails, or a wheel at the
 * water side), crates and sacks stacked by the market as full as its stalls are, carts at the edge of the place coming in or going out
 * (guards beside a caravan, a cart on its side after a raid), and planks nailed across the fronts of shops that closed.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Trade = NonNullable<NonNullable<Frame["map"]["locale"]>["trade"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });

export class IsoTrade {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(t: Trade | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([t ? { m: t.mill, s: Math.round(t.stalls * 4), c: t.carts, b: t.boarded } : null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!t || buildings.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const o = this.ctx.origin;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, up: number, rot = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      mesh.rotation.y = rot;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // The mill, just outside the place on its north-east corner.
    if (t.mill) {
      const mx = x1 + 3, my = y0 - 1;
      if (t.mill.kind === "wind") {
        add(new THREE.CylinderGeometry(0.9, 1.3, 4, 8), mat(t.mill.lord ? 0xbdb3a0 : 0xa08c6a), mx, my, 2);
        add(new THREE.ConeGeometry(1.1, 1.2, 8), mat(0x5a3d2a), mx, my, 4.6);
        const sails = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3, 0.05), mat(0xe8e0cc));
          s.position.y = 1.5;
          const arm = new THREE.Group();
          arm.rotation.z = (i * Math.PI) / 2 + 0.3;
          arm.add(s);
          sails.add(arm);
        }
        sails.position.set(mx - o.x, this.ctx.height.at(mx, my) + 3.6, my - o.y + 1);
        this.group.add(sails);
      } else {
        add(new THREE.BoxGeometry(2.6, 2.2, 2.2), mat(0x8a7a62), mx, my, 1.1);
        add(new THREE.ConeGeometry(2, 1.2, 4), mat(0x5a3d2a), mx, my, 2.8, Math.PI / 4);
        add(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 12).rotateX(Math.PI / 2), mat(0x6b4f33), mx + 1.5, my, 1.2, Math.PI / 2);
      }
    }
    // Stacked goods by the market: as many crates and sacks as the stalls are full.
    const crates = Math.round(t.stalls * 10);
    for (let i = 0; i < crates; i++) {
      const sack = i % 3 === 2;
      add(sack ? new THREE.SphereGeometry(0.3, 6, 4) : new THREE.BoxGeometry(0.55, 0.45, 0.55), mat(sack ? 0xcdb98a : 0x8b6a43), cx - 2 + (i % 5) * 0.65, cy + 1.5 + Math.floor(i / 5) * 0.65, sack ? 0.25 : 0.23 + (i % 2) * 0.45);
    }
    // Carts at the edge: in from the west, out to the east; a guard post beside each guarded one; a wreck on its side.
    t.carts.slice(0, 6).forEach((c, i) => {
      const x = c.dir === "in" ? x0 - 3 : x1 + 3;
      const y = cy - 3 + i * 2;
      const body = add(new THREE.BoxGeometry(1.6, 0.5, 0.9), mat(c.wrecked ? 0x4a3a2a : 0x7a5a36), x, y, 0.6);
      if (c.wrecked) body.rotation.x = 1.2;
      for (const dx of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 10).rotateX(Math.PI / 2), mat(0x3b2a1c), x + dx, y + 0.5, 0.35);
      if (!c.wrecked) add(new THREE.BoxGeometry(1.2, 0.4, 0.7), mat(c.kind === "relief" || c.good === "grain" ? 0xd8c690 : 0x9c8462), x, y, 1.05);
      for (let g = 0; g < Math.min(3, c.guards); g++) add(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), mat(0x55606e), x - 1 + g * 0.6, y - 0.9, 0.6);
    });
    // Boarded shop fronts: two planks crossed in front of the building.
    for (const i of t.boarded) {
      const b = buildings[i];
      if (!b) continue;
      const fx = b.x + b.w / 2, fy = b.y + b.h + 0.05;
      for (const r of [0.6, -0.6]) add(new THREE.BoxGeometry(1.4, 0.15, 0.06), mat(0x6e5a40), fx, fy, 0.9, 0).rotateZ(r);
    }
  }
}
