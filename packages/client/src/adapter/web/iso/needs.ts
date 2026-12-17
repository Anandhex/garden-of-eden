/**
 * Everything needs something (N105) in the 2.5D view, on the town's own homes (never as drawn people): a woodpile by each door, stacked
 * high in autumn and gone in a hard winter; hay ricks by the fields; patches of new thatch or shingle on a worn roof and dark holes in a
 * failing one; a fallen-in home's broken beams and rubble; a ladder against a home being mended this week. The homes' weathered colour is
 * buildings.ts's, the street lamps going dark the lights', from the server's frame. Carts with a wheel gone stand at the edge of the
 * place; the pier's missing planks and boats drawn up on the shore are learning.ts's, at its quay.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { RoofAt } from "./buildings";
import type { IsoCtx } from "./ctx";

type Needs = NonNullable<NonNullable<Frame["map"]["locale"]>["needs"]>;
type Building = NonNullable<Frame["plan"]>[number];

const WOOD = 0x6a4a2c;
const LOG_END = 0xb08a5a;
const HAY = 0xc8a850;
const HOLE = 0x1a1612;
const RUBBLE = 0x7a7068;
const CART = 0x6a4e30;
const WHEEL = 0x3b2a1c;
/** A fresh patch on a roof, by what the roof is. */
const PATCH: Record<string, number> = { thatch: 0xd8c070, shingle: 0xa07850, slate: 0x5a6068, tile: 0xb86a48 };

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });

export class IsoNeeds {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(n: Needs | undefined, buildings: readonly Building[], roofs: Map<number, RoofAt>): void {
    const key = JSON.stringify([n ?? null, buildings.length, [...roofs.keys()], this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!n || buildings.length === 0) return;
    const o = this.ctx.origin;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    /** A box at tile (x, y), `up` over the ground there. */
    const box = (x: number, y: number, w: number, h: number, d: number, color: number, up = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up + h / 2, y - o.y);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    /** A box in scene units (on a roof). */
    const at = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
      m.position.set(x, y, z);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });

    // ---- woodpiles: split logs stacked against the house by the door, as high as the household's store ----
    for (const w of n.woodpiles) {
      const b = byId.get(w.lot);
      if (!b) continue;
      const d = door(b);
      const x = d.x + 0.9 < b.x + b.w ? d.x + 0.9 : d.x - 0.9;
      const y = b.y + b.h + 0.22;
      const h = 0.25 * w.size;
      box(x, y, 0.8, h, 0.35, WOOD);
      // The cut ends of the logs, lighter, on the front face.
      box(x, y + 0.18, 0.76, h * 0.9, 0.01, LOG_END, 0.02);
    }

    // ---- hay ricks: past the edge of the place, where the fields begin ----
    if (n.hay > 0) {
      let x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const b of buildings) {
        x1 = Math.max(x1, b.x + b.w);
        y0 = Math.min(y0, b.y);
        y1 = Math.max(y1, b.y + b.h);
      }
      const my = (y0 + y1) / 2;
      for (let k = 0; k < n.hay; k++) {
        const x = x1 + 2.5 + k * 1.6;
        const y = my + 3 + (k % 2) * 1.2;
        const rick = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 10), mat(HAY));
        rick.position.set(x - o.x, this.ctx.height.at(x, y) + 0.45, y - o.y);
        rick.castShadow = true;
        this.group.add(rick);
        const top = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.6, 10), mat(HAY));
        top.position.set(x - o.x, this.ctx.height.at(x, y) + 1.2, y - o.y);
        top.castShadow = true;
        this.group.add(top);
      }
    }

    // ---- carts with a wheel gone, stood idle at the edge of the place (the place's own carts, second cut) ----
    const broken = (n.carts ?? []).filter((c) => c.broken).length;
    if (broken > 0) {
      let x0 = Infinity, y1 = -Infinity;
      for (const b of buildings) {
        x0 = Math.min(x0, b.x);
        y1 = Math.max(y1, b.y + b.h);
      }
      for (let k = 0; k < Math.min(3, broken); k++) {
        const x = x0 - 2.2;
        const y = y1 - 1 - k * 2.2;
        // The bed tipped down on the side with no wheel; the good wheel on, the broken one flat on the ground beside it.
        box(x, y, 1.6, 0.45, 0.9, CART, 0.25).rotation.x = 0.25;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 10).rotateX(Math.PI / 2), mat(WHEEL));
        wheel.position.set(x - o.x, this.ctx.height.at(x, y) + 0.35, y - 0.5 - o.y);
        this.group.add(wheel);
        const flat = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 10), mat(WHEEL));
        flat.position.set(x + 0.9 - o.x, this.ctx.height.at(x + 0.9, y + 0.8) + 0.05, y + 0.8 - o.y);
        this.group.add(flat);
      }
    }

    // ---- worn, failing and fallen homes, on their roofs; a ladder at a mend ----
    for (const h of n.homes) {
      const b = byId.get(h.lot);
      const r = roofs.get(h.lot);
      if (!b || !r) continue;
      const cx = (r.box.x0 + r.box.x1) / 2;
      const cz = (r.box.z0 + r.box.z1) / 2;
      const wide = r.box.x1 - r.box.x0;
      const ridge = r.base + r.box.top;
      const patch = PATCH[h.roofOf] ?? PATCH.thatch!;
      if (h.roof === 3) {
        // Fallen in: the ridge is gone; broken rafters stand up against the sky, rubble at the foot of the wall.
        at(cx, ridge - 0.25, cz, wide * 0.7, 0.3, 0.9, HOLE);
        for (let k = 0; k < 3; k++) at(cx - wide * 0.3 + k * wide * 0.3, ridge - 0.1, cz + 0.2, 0.08, 0.7, 0.08, WOOD).rotation.z = (k - 1) * 0.5;
        const d = door(b);
        box(d.x - 0.6, b.y + b.h + 0.4, 0.9, 0.25, 0.5, RUBBLE);
      } else if (h.roof === 2) {
        // Failing: dark holes where the roof has gone through, a patch or two where someone tried.
        at(cx - wide * 0.22, ridge - 0.12, cz, 0.42, 0.06, 0.5, HOLE);
        at(cx + wide * 0.18, ridge - 0.1, cz, 0.36, 0.06, 0.4, patch);
      } else if (h.roof === 1) {
        // Worn: a fresh patch on the ridge, lighter than the rest.
        at(cx + wide * 0.15, ridge - 0.05, cz, 0.5, 0.06, 0.45, patch);
      }
      if (h.walls >= 2 || h.frame >= 2) {
        // Boards nailed over the worst of the wall, by the door.
        const d = door(b);
        for (const rz of [0.5, -0.4]) box(d.x + 0.7, b.y + b.h + 0.04, 0.6, 0.1, 0.04, WOOD, 0.8).rotation.z = rz;
      }
      if (h.mending) {
        // A ladder against the front wall up to the eaves, and a bundle of stuff at its foot.
        const x = r.box.x1 - 0.5;
        const z = r.box.z1 + 0.25;
        const height = Math.max(1.2, r.box.top * 0.8);
        for (const dx of [-0.16, 0.16]) at(x + dx, r.base + height / 2, z, 0.05, height, 0.05, WOOD).rotation.x = -0.18;
        for (let k = 1; k < 5; k++) at(x, r.base + (k * height) / 5, z - 0.03 * k, 0.34, 0.04, 0.04, WOOD);
        at(x + 0.55, r.base + 0.12, z, 0.4, 0.24, 0.3, patch);
      }
    }
  }
}
