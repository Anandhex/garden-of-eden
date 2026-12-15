/**
 * Knowledge and the wider world (N103) in the 2.5D view, in simple shapes from the frame's `locale.learning`: a schoolroom (a low roofless
 * room) with children at benches and the master at the front, and a reader in the square reading a notice aloud to a ring of listeners
 * (K1); a library of chained books on shelves and monks copying at desks, blackened when the books burned (K2); the new plough in a field
 * or a loom at a shop door (K3); a workshop with a bar across its door, and an apprentice slipping out at night (K4); townsfolk in the
 * place's own dress colour (K5); a gathering with candles at the memorial stone (K6); a patron's statue on a plinth, a painted wall, a bard
 * (K7); a healer's sign, a queue at the door and herb beds (K8); the craze played at the fair: a ring round two players, or dancers (K9);
 * folk sitting at the gate who will not set out on the black day (K10); an interpreter between a foreign trader and a stallholder (K11);
 * children playing, carrying water from the well, minding geese (F8); apprentices at the master's bench, a masterpiece on a stand (E8);
 * fishing boats out on the water by day and drawn up at the quay by night, trading boats at the quay, a ferry on its rope (R5); a rider
 * galloping in, a letter read aloud on a doorstep (R6); the mapmaker's stall with a map spread out (R8); the crier with a bell and the
 * notice board with its papers (R9). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Learning = NonNullable<NonNullable<Frame["map"]["locale"]>["learning"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];
const WOOD = 0x6a5040;
const STONE = 0x9a948a;
const PAPER = 0xe8e0c8;
const hex = (s: string | undefined, fallback: number): number => (s && /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : fallback);

export class IsoLearning {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(le: Learning | undefined, buildings: readonly Building[], night: boolean): void {
    const key = JSON.stringify([le ?? null, buildings.length, this.ctx.origin, night]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!le || buildings.length === 0) return;
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number, glow = 0) => {
      const m = new THREE.Mesh(g, mat(color, glow));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    const figure = (x: number, y: number, coat: number, h = 0.9) => {
      put(new THREE.CylinderGeometry(0.11, 0.16, h, 6), coat, x, y, h / 2);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, x, y, h + 0.1);
    };
    const child = (x: number, y: number, coat: number) => figure(x, y, coat, 0.55);
    const box = (x: number, y: number, w: number, h: number, d: number, color: number, up = 0) => put(new THREE.BoxGeometry(w, h, d), color, x, y, up + h / 2);
    const post = (x: number, y: number, h: number, color = WOOD) => box(x, y, 0.12, h, 0.12, color);
    const boat = (x: number, y: number, len: number, color = 0x5a4030, sail = false) => {
      box(x, y, len, 0.22, len * 0.38, color, -0.05);
      if (sail) {
        post(x, y, 1.4);
        box(x + 0.02, y, 0.04, 0.9, len * 0.5, 0xd8d0b8, 0.5);
      }
    };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const at = (...kinds: string[]) => {
      const b = buildings.find((x) => kinds.includes(x.kind ?? ""));
      return b ? door(b) : null;
    };
    const temple = at("temple", "church", "chapel", "shrine") ?? { x: mid.x - 2, y: mid.y - 1 };
    const market = at("market", "stall") ?? { x: mid.x + 1.5, y: mid.y + 0.5 };
    const hall = at("guildhall", "hall") ?? { x: mid.x + 2.5, y: mid.y - 2 };
    const smithy = at("smithy", "workshop") ?? { x: mid.x - 3, y: mid.y + 2 };
    const dress = hex(le.dress, FOLK[0]!);
    const coat = (k: number) => (k % 2 === 0 ? dress : FOLK[k % FOLK.length]!);

    // ---- K1 the schoolroom; a reader reading a notice aloud ----
    if (le.school) {
      const sx = temple.x + 2.2;
      const sy = temple.y - 3.2;
      box(sx, sy, 3.2, 0.5, 2.4, 0xb0a080);
      box(sx - 1.2, sy, 0.3, 0.6, 0.8, WOOD, 0.5);
      figure(sx - 1.2, sy - 0.6, 0x2a2a2a);
      const n = Math.min(12, le.school.pupils);
      for (let k = 0; k < n; k++) {
        const bx = sx - 0.4 + Math.floor(k / 4) * 0.7;
        const by = sy - 0.8 + (k % 4) * 0.5;
        if (k % 4 === 0) box(bx + 0.18, sy - 0.05, 0.12, 0.28, 2, WOOD, 0.5);
        child(bx, by, FOLK[k % FOLK.length]!);
      }
    }
    // ---- R9 the notice board and the crier; K1 the reader reading it out ----
    const nb = { x: temple.x - 1.5, y: temple.y + 1.2 };
    if (le.notices > 0) {
      post(nb.x - 0.5, nb.y, 1.6);
      post(nb.x + 0.5, nb.y, 1.6);
      box(nb.x, nb.y, 1.3, 0.8, 0.08, WOOD, 0.9);
      for (let k = 0; k < le.notices; k++) box(nb.x - 0.45 + k * 0.23, nb.y + 0.06, 0.18, 0.26, 0.02, PAPER, 1.1 + (k % 2) * 0.2);
      if (le.reading) {
        figure(nb.x, nb.y + 0.7, 0x3a3a5a);
        for (let k = 0; k < 6; k++) figure(nb.x + Math.cos(k) * 1.4, nb.y + 1.2 + Math.sin(k) * 0.8, coat(k));
      }
    }
    if (le.crier) {
      figure(mid.x, mid.y + 0.5, 0x8a2a2a);
      put(new THREE.ConeGeometry(0.12, 0.2, 6), 0xc8a040, mid.x + 0.25, mid.y + 0.5, 1.0);
    }

    // ---- K2 the library: shelves of chained books, copyists at desks ----
    if (le.library) {
      const lx = temple.x - 4;
      const ly = temple.y - 2.5;
      const shelves = Math.min(4, Math.ceil(le.library.books / 8));
      for (let k = 0; k < shelves; k++) {
        box(lx + k * 0.8, ly, 0.6, 1.4, 0.3, le.library.burned ? 0x2a2420 : WOOD);
        for (let r = 0; r < 3; r++) box(lx + k * 0.8, ly + 0.18, 0.5, 0.18, 0.05, le.library.burned ? 0x1a1816 : [0x7a2a2a, 0x2a4a6a, 0x4a5a2a][r]!, 0.25 + r * 0.42);
        box(lx + k * 0.8, ly + 0.25, 0.5, 0.02, 0.02, 0x9a9a9a, 0.6);
      }
      for (let k = 0; k < Math.min(4, le.library.copyists); k++) {
        box(lx + k * 0.9, ly + 1.4, 0.6, 0.5, 0.4, WOOD);
        box(lx + k * 0.9, ly + 1.4, 0.3, 0.02, 0.22, PAPER, 0.52);
        figure(lx + k * 0.9, ly + 1.95, 0x4a3a2a);
      }
    }

    // ---- K3 new ways: a heavy plough in the field, a loom at a shop, a mill wheel, a kiln ----
    const fx = x0 - 1;
    const fy = y1 + 2.5;
    if (le.ways.includes("plough")) {
      box(fx + 3, fy, 1.4, 0.18, 0.3, WOOD, 0.2);
      put(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), WOOD, fx + 2.4, fy + 0.25, 0.3).rotation.x = Math.PI / 2;
      put(new THREE.ConeGeometry(0.14, 0.4, 4), 0x6a6a6a, fx + 3.8, fy, 0.15).rotation.z = Math.PI / 2;
    }
    if (le.ways.includes("loom")) {
      box(market.x - 1.6, market.y + 0.8, 1, 1, 0.6, WOOD);
      box(market.x - 1.6, market.y + 0.8, 0.8, 0.5, 0.05, 0xc8b890, 0.4);
    }
    if (le.ways.includes("mill")) put(new THREE.CylinderGeometry(0.9, 0.9, 0.2, 12), WOOD, x1 + 3, y0 - 1, 0.9).rotation.x = Math.PI / 2;
    if (le.ways.includes("kiln")) {
      put(new THREE.CylinderGeometry(0.5, 0.7, 1.1, 8), 0x9a5a3a, smithy.x - 1.2, smithy.y + 1.4, 0.55);
      put(new THREE.SphereGeometry(0.2, 6, 5), 0xff7a30, smithy.x - 1.2, smithy.y + 1.4, 1.2, 0xff5000);
    }
    if (le.ways.includes("crossbow")) box(smithy.x + 1, smithy.y + 0.6, 0.7, 0.08, 0.5, WOOD, 0.9);
    if (le.newWay) {
      // Folk gathered round the new thing (or turning their backs on it).
      for (let k = 0; k < 3; k++) figure(fx + 2.4 + k * 0.7, fy + (le.newWay.scorned ? 1.4 : 0.9), coat(k));
    }

    // ---- K4 the locked workshop; an apprentice slipping out at night ----
    if (le.locked) {
      box(hall.x, hall.y + 0.15, 1.1, 0.1, 0.1, 0x3a3a3a, 0.6);
      box(hall.x, hall.y + 0.2, 0.18, 0.22, 0.1, 0x9a8a5a, 0.5);
    }
    if (le.slipped && night) {
      figure(hall.x + 1.6, hall.y + 1.2, 0x2a2a2a, 0.8);
      put(new THREE.SphereGeometry(0.1, 6, 5), 0xffc860, hall.x + 1.9, hall.y + 1.2, 0.6, 0xffa020);
      if (le.slipped.caught) figure(hall.x + 2.2, hall.y + 1.6, 0x5a5a2a);
    }

    // ---- K6 candles at the memorial stone ----
    const ms = { x: temple.x + 3.5, y: temple.y + 2.5 };
    if (le.remembering) {
      box(ms.x, ms.y, 0.6, 1.2, 0.3, STONE);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        put(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5), 0xf0e8d0, ms.x + Math.cos(a) * 0.6, ms.y + Math.sin(a) * 0.5, 0.09);
        put(new THREE.SphereGeometry(0.04, 5, 4), 0xffd060, ms.x + Math.cos(a) * 0.6, ms.y + Math.sin(a) * 0.5, 0.22, 0xffa020);
      }
      for (let k = 0; k < 7; k++) figure(ms.x + Math.cos(k * 0.9) * 1.5, ms.y + Math.sin(k * 0.9) * 1.2, coat(k));
    }

    // ---- K7 the patron's statue, a painted wall, a bard ----
    for (const [k, w] of le.works.entries()) {
      if (w.kind === "statue") {
        box(mid.x - 1 + k * 0.3, mid.y - 1.5, 0.7, 0.5, 0.7, STONE);
        figure(mid.x - 1 + k * 0.3, mid.y - 1.5, STONE, 1.1);
      } else if (w.kind === "wall") {
        box(temple.x + 0.9, temple.y - 0.1, 1.2, 0.8, 0.04, [0xa83a2a, 0x2a5a9a, 0xc8a040][k % 3]!, 0.6);
      } else if (w.kind === "song") {
        figure(market.x + 1.2, market.y - 0.8, 0x6a2a6a);
        box(market.x + 1.45, market.y - 0.8, 0.12, 0.3, 0.2, 0xa07a3a, 0.5);
      }
    }

    // ---- K8 the healer's sign, a queue, herb beds ----
    if (le.healer) {
      const hb = buildings.find((b) => b.kind === "house" && b.x > mid.x) ?? buildings[0]!;
      const hd = door(hb);
      post(hd.x + 0.7, hd.y, 1.5);
      box(hd.x + 0.95, hd.y, 0.5, 0.4, 0.05, le.healer.method === "quackery" ? 0xc8a040 : le.healer.method === "prayer" ? 0xe8e0d0 : 0x3a7a3a, 1.2);
      for (let k = 0; k < Math.min(6, le.healer.queue); k++) figure(hd.x + 0.3 * (k % 2), hd.y + 0.8 + k * 0.55, coat(k), 0.85);
      if (le.healer.method === "herbs" || le.healer.skill >= 3) for (let k = 0; k < 3; k++) box(hd.x - 1.4, hd.y + 0.6 + k * 0.6, 0.9, 0.12, 0.4, [0x4a7a3a, 0x6a8a3a, 0x7a6a9a][k]!);
    }

    // ---- K9 the craze at the fair ----
    if (le.craze) {
      const cx = market.x + 2.5;
      const cy = market.y + 2.2;
      const dance = le.craze.kind === "dance";
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        figure(cx + Math.cos(a) * (dance ? 0.9 : 1.4), cy + Math.sin(a) * (dance ? 0.9 : 1.1), coat(k), dance ? 0.85 : 0.9);
      }
      if (!dance) {
        figure(cx - 0.3, cy, 0x7a3a2a);
        figure(cx + 0.3, cy, 0x2a3a7a);
        box(cx, cy, 0.4, 0.3, 0.3, WOOD);
      }
    }

    // ---- K10 folk at the gate who will not set out on the black day ----
    if (le.black && le.black.stayed > 0) {
      const gx = x1 + 0.5;
      const gy = mid.y + 2;
      for (let k = 0; k < Math.min(4, le.black.stayed); k++) {
        figure(gx + k * 0.5, gy, coat(k), 0.6);
        box(gx + k * 0.5 + 0.2, gy + 0.2, 0.3, 0.3, 0.3, 0x8a6a4a);
      }
      put(new THREE.SphereGeometry(0.12, 6, 5), 0x111111, gx + 1, gy - 0.8, 1.6);
    }

    // ---- K11 an interpreter between a foreign trader and a stallholder ----
    if (le.interpreter && le.interpreter.n > 0) {
      figure(market.x - 0.6, market.y + 1.5, 0x8a6a2a);
      figure(market.x, market.y + 1.5, 0x3a5a5a, 0.85);
      figure(market.x + 0.6, market.y + 1.5, 0xa03a6a);
      box(market.x + 0.9, market.y + 1.5, 0.4, 0.4, 0.4, 0x7a5a3a);
    } else if (le.interpreter?.lacking) {
      figure(market.x - 0.4, market.y + 1.5, 0x8a6a2a);
      figure(market.x + 0.4, market.y + 1.5, 0xa03a6a);
    }

    // ---- F8 children playing, carrying water, minding geese ----
    if (le.kids && !night) {
      const well = { x: mid.x + 0.5, y: mid.y + 2.5 };
      if (le.kids.water > 0) put(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 10), STONE, well.x, well.y, 0.25);
      for (let k = 0; k < Math.min(5, le.kids.play); k++) child(mid.x - 2 + (k % 3) * 0.6, mid.y + 3.5 + Math.floor(k / 3) * 0.6, FOLK[(k + 2) % FOLK.length]!);
      if (le.kids.play > 0) put(new THREE.SphereGeometry(0.08, 6, 5), 0xa04a2a, mid.x - 1.4, mid.y + 3.2, 0.08);
      for (let k = 0; k < Math.min(3, le.kids.water); k++) {
        child(well.x + 0.8 + k * 0.6, well.y + 0.5, FOLK[k % FOLK.length]!);
        box(well.x + 1.0 + k * 0.6, well.y + 0.5, 0.14, 0.16, 0.14, WOOD, 0.2);
      }
      if (le.kids.geese > 0) {
        const gx = x0 - 3;
        const gy = y1 + 1;
        child(gx, gy, FOLK[3]!);
        for (let k = 0; k < 5; k++) {
          put(new THREE.SphereGeometry(0.12, 6, 5), 0xf0f0e8, gx + 0.6 + (k % 3) * 0.35, gy + 0.3 + Math.floor(k / 3) * 0.35, 0.14);
          put(new THREE.SphereGeometry(0.05, 5, 4), 0xf0f0e8, gx + 0.7 + (k % 3) * 0.35, gy + 0.3 + Math.floor(k / 3) * 0.35, 0.3);
        }
      }
    }

    // ---- E8 apprentices at the master's bench; a masterpiece shown in the hall ----
    for (let k = 0; k < Math.min(3, le.bench); k++) {
      const bx = smithy.x + 0.8 + k * 1.4;
      box(bx, smithy.y + 1, 1, 0.5, 0.45, WOOD);
      figure(bx - 0.3, smithy.y + 1.5, 0x5a4a3a);
      child(bx + 0.3, smithy.y + 1.5, 0x7a6a5a);
    }
    if (le.masterpiece?.passed) {
      box(hall.x - 1, hall.y + 0.8, 0.4, 0.8, 0.4, STONE);
      put(new THREE.OctahedronGeometry(0.22), 0xc8a040, hall.x - 1, hall.y + 0.8, 1.05, 0x302000);
    }

    // ---- R5 boats on the water, at the quay, the ferry ----
    if (le.boats) {
      const wx = x1 + 6;
      const wy = mid.y;
      if (le.boats.quay) {
        box(wx - 1, wy, 0.8, 0.25, 4, WOOD, -0.05);
        for (let k = 0; k < 4; k++) post(wx - 1.35, wy - 1.8 + k * 1.2, 0.5);
      }
      for (let k = 0; k < le.boats.fishing; k++) {
        if (night) boat(wx - 0.2, wy - 1.5 + k * 0.7, 1.1);
        else boat(wx + 1.5 + (k % 3) * 1.6, wy - 2 + Math.floor(k / 3) * 1.8 + (k % 2) * 0.6, 1.1, 0x5a4030, true);
      }
      for (let k = 0; k < le.boats.trade; k++) {
        boat(wx - 0.1, wy + 1 + k * 1.1, 1.8, 0x6a4a2a, true);
        for (let c = 0; c < 2; c++) box(wx - 0.3 + c * 0.4, wy + 1 + k * 1.1, 0.3, 0.3, 0.3, 0x8a6a3a, 0.15);
      }
      if (le.boats.ferry) {
        box(wx + 1, wy + 4, 1.4, 0.15, 1, WOOD, 0);
        box(wx + 1, wy + 4, 5, 0.02, 0.02, 0xb0a080, 0.9);
        figure(wx + 0.8, wy + 4, 0x4a4a3a);
      }
      if (le.boats.sunk) put(new THREE.BoxGeometry(0.9, 0.1, 0.3), 0x3a2a1a, wx + 3, wy + 2.5, 0).rotation.z = 0.6;
    }

    // ---- R6 a rider galloping in; a letter read aloud on a doorstep ----
    if (le.rider && !night) {
      const rx = x1 + 2.5;
      const ry = mid.y - 4;
      box(rx, ry, 1.1, 0.5, 0.35, 0x5a3a22, 0.5);
      box(rx + 0.6, ry, 0.35, 0.35, 0.3, 0x5a3a22, 0.8);
      for (const dx of [-0.4, 0.4]) box(rx + dx, ry, 0.08, 0.5, 0.08, 0x5a3a22);
      put(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), 0x7a2a2a, rx, ry, 1.3);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, rx, ry, 1.7);
    }
    if (le.readAloud) {
      const hb = buildings.find((b) => b.kind === "house") ?? buildings[0]!;
      const hd = door(hb);
      figure(hd.x - 0.3, hd.y + 0.3, 0x3a3a5a);
      box(hd.x - 0.1, hd.y + 0.3, 0.2, 0.25, 0.02, PAPER, 0.75);
      figure(hd.x + 0.4, hd.y + 0.4, coat(1));
    }

    // ---- R8 the mapmaker's stall ----
    if (le.mapmaker) {
      const mx = market.x - 2.6;
      const my = market.y - 1.2;
      box(mx, my, 1.4, 0.75, 0.8, WOOD);
      box(mx, my, 1.1, 0.02, 0.6, 0xd8c8a0, 0.76);
      for (let k = 0; k < Math.min(6, Math.ceil(le.mapmaker.places / 5)); k++) box(mx - 0.4 + (k % 3) * 0.4, my - 0.15 + Math.floor(k / 3) * 0.3, 0.06, 0.02, 0.06, 0x7a3a2a, 0.78);
      figure(mx, my - 0.7, 0x3a4a6a);
    }
  }
}
