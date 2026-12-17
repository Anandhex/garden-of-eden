/**
 * Everything needs something (N105) in the 2.5D view, on the town's own homes (never as drawn people): a woodpile by each door, stacked
 * high in autumn and gone in a hard winter; hay ricks by the fields; patches of new thatch or shingle on a worn roof and dark holes in a
 * failing one; a fallen-in home's broken beams and rubble; a ladder against a home being mended this week. The homes' weathered colour is
 * buildings.ts's, the street lamps going dark the lights', from the server's frame. Carts with a wheel gone stand at the edge of the
 * place; the pier's missing planks and boats drawn up on the shore are learning.ts's, at its quay. Fourth cut: tan pits and hides on
 * frames and the ash heap with its soap kettle below the place, washing on lines beside homes, tarred timbers and wormy sawdust at the
 * foot of walls, mice by the stores, gilt signs over masters' shops, and boards with the town's notice across a cheat's shut shop.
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
const PIT = 0x3a2a18;
const HIDE = 0xb89068;
const ASH = 0x8a8680;
const KETTLE = 0x222020;
const TAR = 0x1e1a16;
const SAWDUST = 0xdcc8a0;
const MOUSE = 0x6e6660;
const GILT = 0xd4a83a;
const NOTICE = 0xe8e0c8;
/** Washing on the line: linen, a dyed shift, a brown smock. */
const WASH = [0xeeeadc, 0x7a90b0, 0x9a7050, 0xd8d0b0];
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

    // ---- fourth cut: the tan yard, the ash heap and soap kettle, at the lower edge of the place ----
    let ex0 = Infinity, ex1 = -Infinity, ey1 = -Infinity;
    for (const b of buildings) {
      ex0 = Math.min(ex0, b.x);
      ex1 = Math.max(ex1, b.x + b.w);
      ey1 = Math.max(ey1, b.y + b.h);
    }
    const emx = (ex0 + ex1) / 2;
    if (n.tannery) {
      // Pits of dark bark-water sunk in the ground, and hides stretched on frames to dry beside them.
      for (let k = 0; k < n.tannery.pits; k++) box(emx + 2 + k * 1.2, ey1 + 3, 0.95, 0.06, 0.95, PIT, -0.02);
      for (let k = 0; k < n.tannery.frames; k++) {
        const x = emx + 2 + k * 1.1;
        const y = ey1 + 4.6;
        for (const dx of [-0.4, 0.4]) box(x + dx, y, 0.06, 1.1, 0.06, WOOD);
        box(x, y, 0.9, 0.06, 0.06, WOOD, 1.05);
        box(x, y, 0.72, 0.7, 0.02, HIDE, 0.3);
      }
    }
    if (n.ash) {
      const x = emx - 3;
      const y = ey1 + 3.2;
      const heap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.45, 9), mat(ASH));
      heap.position.set(x - o.x, this.ctx.height.at(x, y) + 0.22, y - o.y);
      this.group.add(heap);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.4, 10), mat(KETTLE));
      pot.position.set(x + 1 - o.x, this.ctx.height.at(x + 1, y) + 0.2, y - o.y);
      this.group.add(pot);
    }

    // ---- washing on the line beside the homes where folk can wash ----
    for (const lot of n.washing ?? []) {
      const b = byId.get(lot);
      if (!b) continue;
      const x = b.x + b.w + 0.35;
      const y0 = b.y + 0.3;
      const y1 = Math.min(b.y + b.h - 0.3, y0 + 1.8);
      for (const y of [y0, y1]) box(x, y, 0.05, 1.1, 0.05, WOOD);
      box(x, (y0 + y1) / 2, 0.02, 0.02, y1 - y0, WOOD, 1.05);
      const cloths = Math.max(2, Math.floor((y1 - y0) / 0.5));
      for (let k = 0; k < cloths; k++) box(x, y0 + 0.25 + k * ((y1 - y0 - 0.4) / Math.max(1, cloths - 1)), 0.02, 0.4, 0.3, WASH[(lot + k) % WASH.length]!, 0.62);
    }

    // ---- tarred timbers at the foot of the walls; sawdust where the worm is in ----
    for (const lot of n.tarred ?? []) {
      const b = byId.get(lot);
      if (b) box(b.x + b.w / 2, b.y + b.h / 2, b.w + 0.06, 0.32, b.h + 0.06, TAR);
    }
    for (const lot of n.worm ?? []) {
      const b = byId.get(lot);
      if (!b) continue;
      for (const [fx, fy] of [[0.25, 1.02], [0.7, 1.02], [1.02, 0.5]] as const) {
        const x = b.x + b.w * fx;
        const y = b.y + b.h * fy;
        const dust = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.08, 6), mat(SAWDUST));
        dust.position.set(x - o.x, this.ctx.height.at(x, y) + 0.04, y - o.y);
        this.group.add(dust);
      }
    }

    // ---- mice about the stores (the market, or the hay ricks) ----
    if (n.mice) {
      const market = buildings.find((b) => b.kind === "market");
      const bx = market ? market.x + market.w + 0.3 : ex1 + 1.8;
      const by = market ? market.y + market.h * 0.5 : (ey1 + Math.min(...buildings.map((b) => b.y))) / 2 + 3;
      for (let k = 0; k < n.mice * 2; k++) {
        const x = bx + ((k * 37) % 7) * 0.12;
        const y = by + ((k * 53) % 9) * 0.14 - 0.5;
        box(x, y, 0.14, 0.07, 0.08, MOUSE).rotation.y = k * 1.3;
      }
    }

    // ---- masters' gilt signs over the door; shops shut for fraud, boarded with the town's notice ----
    for (const id of n.masters ?? []) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      box(d.x + 0.35, d.y - 0.15, 0.5, 0.3, 0.04, GILT, 1.5);
      box(d.x + 0.1, d.y - 0.15, 0.04, 0.04, 0.3, WOOD, 1.75);
    }
    for (const id of n.shut ?? []) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      for (const rz of [0.7, -0.7]) box(d.x, d.y - 0.12, 0.9, 0.1, 0.04, WOOD, 0.55).rotation.z = rz;
      box(d.x + 0.45, d.y - 0.1, 0.3, 0.36, 0.02, NOTICE, 0.8);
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
