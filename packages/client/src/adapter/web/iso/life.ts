/**
 * A world that runs itself (N82–N90) in the 2.5D view, in simple geometry like defences.ts and trade.ts: on a feast day, bunting strung
 * across the place and its feast's own sign (a maypole for midsummer, sheaves for harvest, a bonfire for midwinter); a notice board with
 * a sheet for each wanted name posted here; red daubs on walls where gangs work; braziers at the edge in a panic; a dark banner on a pole
 * outside a place a warlord's host is bound for; a cairn where a relic lies; and a founding stone in a hamlet a party founded.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Life = NonNullable<NonNullable<Frame["map"]["locale"]>["life"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, glow = false) => (glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color }));
const BUNTING = [0xc0392b, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xe8e0cc];

export class IsoLife {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(l: Life | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([l ? { f: l.feast?.kind, h: l.feast?.how, g: l.gangs, w: l.wanted, p: l.panic, wl: !!l.warlord, r: !!l.relic, fo: !!l.founder } : null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!l || buildings.length === 0) return;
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
      this.group.add(mesh);
      return mesh;
    };
    // A feast: bunting on two lines across the middle, and its sign.
    if (l.feast && l.feast.how !== "none") {
      const flags = l.feast.how === "poor" ? 6 : 14;
      for (const [dy, len] of [[-2, 10], [2, 10]] as const) {
        add(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5), mat(0x6b4f33), cx - len / 2, cy + dy, 1.6);
        add(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5), mat(0x6b4f33), cx + len / 2, cy + dy, 1.6);
        for (let i = 0; i < flags; i++) {
          const t = (i + 0.5) / flags;
          const sag = Math.sin(t * Math.PI) * 0.5;
          const flag = add(new THREE.ConeGeometry(0.18, 0.35, 3), mat(BUNTING[i % BUNTING.length]!), cx - len / 2 + t * len, cy + dy, 3 - sag);
          flag.rotation.x = Math.PI;
        }
      }
      if (l.feast.kind === "midsummer") {
        add(new THREE.CylinderGeometry(0.12, 0.16, 5, 6), mat(0xd9c9a3), cx, cy, 2.5);
        add(new THREE.SphereGeometry(0.4, 8, 6), mat(0x4f8a3a), cx, cy, 5.1);
        for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.06, 4.2, 0.02), mat(BUNTING[i % BUNTING.length]!), cx + Math.cos(i) * 0.9, cy + Math.sin(i) * 0.9, 2.6).rotateZ(Math.cos(i) * 0.2);
      } else if (l.feast.kind === "harvest") {
        for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.35, 1.1, 7), mat(0xd8b860), cx - 1.2 + i * 0.6, cy, 0.55);
      } else {
        add(new THREE.ConeGeometry(0.9, 1.4, 7), mat(0x5a3d2a), cx, cy, 0.7);
        add(new THREE.ConeGeometry(0.6, 1.3, 7), mat(0xff8a2a, true), cx, cy, 1.4);
      }
    }
    // Wanted names posted: a board on two legs by the middle, a sheet for each (up to six).
    if (l.wanted) {
      const bx = cx + 4, by = cy - 3;
      for (const dx of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.12, 1.8, 0.12), mat(0x5a4330), bx + dx, by, 0.9);
      add(new THREE.BoxGeometry(2, 1.1, 0.1), mat(0x7a5a36), bx, by, 1.5);
      for (let i = 0; i < Math.min(6, l.wanted); i++) add(new THREE.BoxGeometry(0.4, 0.5, 0.02), mat(0xf0e8d0), bx - 0.7 + (i % 3) * 0.7, by + 0.06, 1.75 - Math.floor(i / 3) * 0.55);
    }
    // Gangs at work: a red daub on the wall of a few buildings, two for each gang.
    for (let i = 0; i < Math.min(8, (l.gangs ?? 0) * 2); i++) {
      const b = buildings[(i * 7) % buildings.length];
      if (!b) continue;
      add(new THREE.BoxGeometry(0.6, 0.6, 0.02), mat(0x8e1b1b), b.x + b.w / 2 + 0.4, b.y + b.h + 0.05, 1, 0).rotateZ(0.6);
    }
    // A panic: braziers burning at the edges, the night through.
    if (l.panic) {
      for (const [x, y] of [[x0 - 1, cy], [x1 + 1, cy], [cx, y0 - 1], [cx, y1 + 1]] as const) {
        add(new THREE.CylinderGeometry(0.35, 0.2, 0.6, 8), mat(0x3b3b3b), x, y, 0.9);
        add(new THREE.ConeGeometry(0.3, 0.6, 6), mat(0xff7a1a, true), x, y, 1.4);
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 5), mat(0x3b3b3b), x, y, 0.3);
      }
    }
    // A warlord's host bound here: a black banner on a tall pole outside the place, to the west.
    if (l.warlord) {
      add(new THREE.CylinderGeometry(0.1, 0.12, 5, 6), mat(0x3a2a1a), x0 - 5, cy, 2.5);
      add(new THREE.BoxGeometry(1.4, 1.8, 0.05), mat(0x1c1c1c), x0 - 4.3, cy, 4);
    }
    // A relic lying here: a cairn with a glint on top, just outside to the south.
    if (l.relic) {
      for (let i = 0; i < 4; i++) add(new THREE.DodecahedronGeometry(0.45 - i * 0.08), mat(0x8a8a80), cx + 2, y1 + 3, 0.3 + i * 0.4);
      add(new THREE.OctahedronGeometry(0.18), mat(0xffe680, true), cx + 2, y1 + 3, 2);
    }
    // A hamlet a party founded: a standing stone by the middle.
    if (l.founder) add(new THREE.BoxGeometry(0.5, 1.6, 0.35), mat(0x9a9488), cx - 3, cy + 3, 0.8, 0.3);
  }
}
