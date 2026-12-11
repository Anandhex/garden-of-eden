/**
 * What a place has built and is building (N95) in the 2.5D view, in simple geometry round the place's buildings, from the frame's
 * `locale.built`: building sites as scaffolding (poles and planks) round walls rising stage by stage, with a sign post for the builder;
 * a well, drains, a cistern, a mill with its wheel, a watchtower with its beacon (a fire when lit), archery butts (with archers on practice
 * days), a manor or a keep up on the side of the place, a town hall and bell tower; charred ruins, shacks outside the gate and fallen
 * houses; stalls in the square on market day; the inn's yard with horses (or a sagging sign when it is shut); and the roads out of each
 * gate coloured by their quality, with a toll bar, a bridge (or its broken span), a ford or a ferry.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Built = NonNullable<NonNullable<Frame["map"]["locale"]>["built"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: emissive ? 1 : 0 });
const ROAD_COLOURS = [0x5e7a3a, 0x8a6a45, 0x9a8466, 0xa8a29a];

export class IsoWorks {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(built: Built | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([built ?? null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!built || buildings.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const o = this.ctx.origin;
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, up = 0, rot = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x - o.x, this.ctx.height.at(x, y) + up + h / 2, y - o.y);
      mesh.rotation.y = rot;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const cyl = (r: number, h: number, m: THREE.Material, x: number, y: number, up = 0, top = r) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 8), m);
      mesh.position.set(x - o.x, this.ctx.height.at(x, y) + up + h / 2, y - o.y);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // Slots just inside and round the place, walked in a fixed order so each thing keeps its spot.
    const slots: Array<[number, number]> = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      slots.push([cx + Math.cos(a) * (hw * 0.75 + 1), cy + Math.sin(a) * (hh * 0.75 + 1)]);
    }
    let next = 0;
    const slot = () => slots[next++ % slots.length]!;
    const wood = mat(0xa9824f), raw = mat(0xc9b28a), stone = mat(0xb8b2a4), dark = mat(0x2a2420), roof = mat(0x7a3b2a), cloth = mat(0xc0392b);

    // Building sites: walls rising by stage, poles and planks round them, a sign post (B1, B2).
    for (const s of built.sites) {
      const [x, y] = slot();
      const heavy = /keep|bell|tower|temple|walls|bridge/.test(s.kind);
      const w = heavy ? 3 : 2.2;
      const tall = (heavy ? 3.2 : 2) * Math.max(0.15, (s.stage + 1) / 4);
      box(w, tall, w, heavy ? stone : raw, x, y);
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) cyl(0.05, tall + 0.8, wood, x + (dx * (w + 0.3)) / 2, y + (dy * (w + 0.3)) / 2);
      for (let k = 1; k <= s.stage + 1; k++) box(w + 0.4, 0.06, 0.25, wood, x, y - (w + 0.3) / 2, (k * (tall + 0.5)) / (s.stage + 2));
      // The builder's sign; a stopped site has no hands about it.
      cyl(0.04, 1.1, wood, x + w / 2 + 0.6, y + w / 2 + 0.6);
      box(0.6, 0.35, 0.05, s.stopped ? mat(0x6b6b6b) : mat(0xe8d9a8), x + w / 2 + 0.6, y + w / 2 + 0.6, 0.9);
      if (!s.stopped) for (let k = 0; k < Math.min(4, s.hands); k++) cyl(0.12, 0.7, mat(0x6b4f3a), x - w / 2 - 0.5 + k * 0.4, y + w / 2 + 0.9);
    }
    // Works that stand (B5, B7, B10, W7, W9).
    for (const t of built.works) {
      const [x, y] = slot();
      switch (t) {
        case "well":
          cyl(0.45, 0.6, built.fouled ? mat(0x4e5a2a) : stone, x, y);
          box(1.1, 0.08, 0.1, wood, x, y, 1.2);
          // People queueing at the well.
          for (let k = 0; k < 3; k++) cyl(0.12, 0.7, mat(0x5a6e8a), x + 0.8 + k * 0.4, y + 0.3);
          break;
        case "cistern":
          cyl(0.9, 0.9, stone, x, y);
          break;
        case "drain":
          box(4, 0.04, 0.3, dark, x, y, 0.01);
          break;
        case "bath":
          box(2.2, 1.2, 1.6, mat(0xd8d0c0), x, y);
          box(2.3, 0.3, 1.7, roof, x, y, 1.2);
          break;
        case "mill": {
          box(1.6, 2, 1.6, mat(0xd8cfb8), x, y);
          const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 6, 12), wood);
          wheel.position.set(x - o.x + 1, this.ctx.height.at(x, y) + 1, y - o.y);
          this.group.add(wheel);
          break;
        }
        case "tower":
          box(1, 4, 1, stone, x, y);
          if (built.beacon) {
            const fire = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 6), mat(0xff7a1a, 0xff5a00));
            fire.position.set(x - o.x, this.ctx.height.at(x, y) + 4.45, y - o.y);
            this.group.add(fire);
            const light = new THREE.PointLight(0xff8a30, 2, 18);
            light.position.copy(fire.position);
            this.group.add(light);
          } else cyl(0.35, 0.3, dark, x, y, 4);
          break;
        case "butts":
          for (let k = 0; k < 3; k++) {
            const tgt = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), mat(0xf2e6c8));
            tgt.position.set(x - o.x + k * 0.9, this.ctx.height.at(x, y) + 0.6, y - o.y);
            this.group.add(tgt);
          }
          if (built.practice) for (let k = 0; k < 4; k++) cyl(0.12, 0.7, mat(0x3c5a3a), x + k * 0.6 - 0.5, y + 4);
          break;
        case "manor":
        case "keep": {
          // Up on the side of the place, above the town.
          const kx = cx + hw + 5, ky = cy - hh - 3;
          if (t === "keep") {
            box(4, 6, 4, stone, kx, ky, 0.6);
            for (const [dx, dy] of [[-2, -2], [2, -2], [2, 2], [-2, 2]] as const) cyl(0.7, 7, stone, kx + dx, ky + dy, 0.6);
          } else {
            box(4, 2.4, 3, mat(0xcfc3a5), kx, ky, 0.3);
            box(4.2, 0.6, 3.2, roof, kx, ky, 2.7);
          }
          break;
        }
        case "hall":
          box(3, 2.4, 2, mat(0xe0d4b0), x, y);
          box(3.2, 0.6, 2.2, roof, x, y, 2.4);
          break;
        case "bell":
          box(0.9, 5, 0.9, stone, x, y);
          cyl(0.3, 0.4, built.bell ? mat(0xd4a017, 0x6a4a00) : mat(0xa07a20), x, y, 4.4, 0.15);
          break;
      }
    }
    // Houses: ruins inside, shacks in a ring outside the gate, fallen houses (B3).
    const h = built.houses;
    if (h) {
      const charred = mat(0x241c18), shack = mat(0x6e5a44), fallen = mat(0x5a5048);
      for (let k = 0; k < Math.min(12, h.ruins); k++) {
        const [x, y] = slots[(k * 5 + 3) % slots.length]!;
        box(1.4, 0.5, 1.2, charred, x + 1.5, y - 1.5);
      }
      for (let k = 0; k < Math.min(24, h.shacks); k++) {
        const a = (k / Math.max(6, h.shacks)) * Math.PI * 2;
        box(1, 0.8, 0.9, shack, cx + Math.cos(a) * (hw + 6), cy + Math.sin(a) * (hh + 6), 0, a);
      }
      for (let k = 0; k < Math.min(10, h.fallen); k++) {
        const [x, y] = slots[(k * 7 + 1) % slots.length]!;
        box(1.4, 0.3, 1.2, fallen, x - 1.5, y + 1.5);
      }
    }
    // Stalls filling the square on market day (B6).
    if (built.market?.today) {
      for (let k = 0; k < (built.market.fair ? 10 : 6); k++) {
        const x = cx - 3 + (k % 5) * 1.5, y = cy - 1 + Math.floor(k / 5) * 2;
        box(1, 0.8, 0.7, wood, x, y);
        box(1.2, 0.08, 0.9, k % 2 ? cloth : mat(0x2e6b9e), x, y, 1.1);
      }
    }
    // The inn's yard: horses when busy, a crooked sign when shut (R4).
    if (built.inn) {
      const [x, y] = slot();
      const horses = built.inn.shut ? 0 : Math.round(built.inn.busy * 5);
      for (let k = 0; k < horses; k++) box(0.9, 0.7, 0.3, mat(0x5a3a22), x + k * 0.7, y + 1.2, 0.3);
      const sign = box(0.7, 0.4, 0.05, mat(built.inn.shut ? 0x5a5048 : 0xb0402a), x - 0.8, y, 1.2);
      if (built.inn.shut) sign.rotation.z = 0.5;
    }
    // Roads out of the gates: quality by colour, toll bars, bridges and fords (R1, R2, E18).
    const gates: Array<[number, number, number, number]> = [
      [cx, cy - hh - 3, 0, -1],
      [cx + hw + 3, cy, 1, 0],
      [cx, cy + hh + 3, 0, 1],
      [cx - hw - 3, cy, -1, 0],
    ];
    built.roads.forEach((r, i) => {
      const [gx, gy, dx, dy] = gates[i % 4]!;
      const off = Math.floor(i / 4) * 2;
      for (let k = 0; k < 8; k++) {
        const x = gx + dx * k * 1.5 + (dy ? off : 0), y = gy + dy * k * 1.5 + (dx ? off : 0);
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(dx ? 1.6 : 1 + r.quality * 0.25, dx ? 1 + r.quality * 0.25 : 1.6).rotateX(-Math.PI / 2), mat(ROAD_COLOURS[r.quality] ?? 0x8a6a45));
        tile.position.set(x - o.x, this.ctx.height.at(x, y) + 0.02, y - o.y);
        tile.receiveShadow = true;
        this.group.add(tile);
      }
      const ex = gx + dx * 13 + (dy ? off : 0), ey = gy + dy * 13 + (dx ? off : 0);
      if (r.toll) {
        box(0.2, 1.2, 0.2, wood, ex - dy * 1.2, ey - dx * 1.2);
        box(dy ? 2.6 : 0.12, 0.12, dx ? 2.6 : 0.12, mat(0xd94a2a), ex, ey, 1);
        cyl(0.12, 0.7, mat(0x3a3a5a), ex + dy * 1.4, ey + dx * 1.4);
      }
      if (r.crossing) {
        const bx = ex + dx * 3, by = ey + dy * 3;
        const water = new THREE.Mesh(new THREE.PlaneGeometry(dx ? 2.5 : 5, dx ? 5 : 2.5).rotateX(-Math.PI / 2), mat(0x3a6e9e));
        water.position.set(bx - o.x, this.ctx.height.at(bx, by) + 0.015, by - o.y);
        this.group.add(water);
        if (r.crossing === "bridge") box(dx ? 2.8 : 1.6, 0.25, dx ? 1.6 : 2.8, stone, bx, by, 0.3);
        else if (r.crossing === "broken" || r.crossing === "building") {
          box(dx ? 0.9 : 1.6, 0.25, dx ? 1.6 : 0.9, r.crossing === "building" ? raw : stone, bx - dx * 0.9, by - dy * 0.9, 0.3);
          if (r.crossing === "building") for (const s of [-1, 1]) cyl(0.05, 1.4, wood, bx + dy * s * 0.8, by + dx * s * 0.8);
        } else if (r.crossing === "ferry") box(1.2, 0.2, 0.7, wood, bx, by, 0.05);
      }
    });
  }
}
