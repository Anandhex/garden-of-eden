/**
 * Politics and war (N101) in the 2.5D view, in simple shapes from the frame's `locale.statecraft`: a young ward in home colours by the hall,
 * a chain at the wrist for a hostage (G5); two courtiers whispering by the hall, a courtier riding off by night, or a black pall at the hall
 * door after a sudden death (G6); the elders by their old stone with their backs to the crown's notice, torn down when a law was forced (G7);
 * envoys riding with banners, and a reception at the hall with a carpet and two banners (G10); a candidate on a box in the square with a
 * crowd, and households hanging their candidate's colours at the door (G11); barns burned black and smoking, retainers riding out in their
 * lord's colours (G12); the royal procession, a rider under a canopy and guards, or the court held in the square (G13); the crier on the
 * market steps with a scroll (G14); villagers in a ring under the moot tree (G15); a child with their true father's odd hair by a high
 * house (F4); the siege camp out past the edge with tents, an engine, smoke, a mine shaft per quarter of the mines and a breach in the
 * wall, thin townsfolk at an empty granary (W1); a free company's camp and banner, the gates barred with a beam (W4); burned black fields
 * and a refugee column with carts on the road (W5); a knight and squire with a lance and pennon, the tourney's striped tents (W6);
 * scaffolds of rebuilding, prisoners come home, a grey memorial stone, two banners over the gate for mixed loyalties (W8); deserters
 * slinking along a back road (W10); a chained gang working under a guard (W11). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import { beast } from "./beasts";
import type { IsoCtx } from "./ctx";

type Statecraft = NonNullable<NonNullable<Frame["map"]["locale"]>["statecraft"]>;
type Building = NonNullable<Frame["plan"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const HOUSE = [0xb8202a, 0x1a3a8a, 0x1a6a2a, 0xc8a020, 0x7a2a8a, 0x2a7a7a];
const HAIR = [0xc8501a, 0xe8d080, 0x1a1a1a, 0x8a5a2a, 0xd0d0d0, 0x6a3a1a];
const STEEL = 0x8a8a92;
const SOOT = 0x1e1a18;
const colourOf = (i: number) => HOUSE[((i % HOUSE.length) + HOUSE.length) % HOUSE.length]!;

export class IsoStatecraft {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(sc: Statecraft | undefined, buildings: readonly Building[], night: boolean): void {
    const key = JSON.stringify([sc ?? null, buildings.length, this.ctx.origin, night]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!sc || buildings.length === 0) return;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number, glow = 0) => {
      const m = new THREE.Mesh(g, mat(color, glow));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    const post = (x: number, y: number, h: number, color = 0x5a4030) => put(new THREE.BoxGeometry(0.14, h, 0.14), color, x, y, h / 2);
    const banner = (x: number, y: number, colour: number, h = 1.8) => {
      put(new THREE.CylinderGeometry(0.02, 0.02, h, 4), 0x6a5a48, x, y, h / 2);
      put(new THREE.BoxGeometry(0.02, 0.5, 0.4), colour, x, y + 0.2, h - 0.3);
    };
    // A saddled horse where riders came in; the riders themselves are the place's tracked people, not drawn here.
    const horse = (x: number, y: number, colour = 0x5a4a3a) => beast(this.ctx, this.group, x, y, "horse", 1.1, colour);
    const tent = (x: number, y: number, color: number, r = 0.8) => put(new THREE.ConeGeometry(r, r * 1.4, 6), color, x, y, r * 0.7);
    const fire = (x: number, y: number) => put(new THREE.SphereGeometry(0.16, 6, 5), 0xff6a20, x, y, 0.12, 0xff4000);
    const smoke = (x: number, y: number, n = 3) => {
      for (let k = 0; k < n; k++) put(new THREE.SphereGeometry(0.25 + k * 0.12, 6, 5), 0x4a4644, x + k * 0.15, y - k * 0.1, 1.4 + k * 0.6);
    };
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
    const market = at("market") ?? { x: mid.x, y: mid.y + 2 };
    const hall = at("hall") ?? at("manor") ?? { x: mid.x - 2, y: mid.y };

    // ---- G5 wards in their home colours by the hall; a hostage with a chain ----
    (sc.wards ?? []).forEach((w, k) => {
      const wx = hall.x + 1.2 + k * 0.5;
      const wy = hall.y + 0.8;
      if (w.hostage) {
        put(new THREE.TorusGeometry(0.08, 0.02, 4, 8), STEEL, wx + 0.15, wy, 0.4);
      }
    });

    // ---- G6 whispers in the hall; a courtier fled by night; a pall for a sudden death ----
    if (sc.whispers) {
      if (sc.whispers.fled) horse(x0 - 2.5, y0 - 1.5, 0x2a2420);
      if (sc.whispers.death) put(new THREE.BoxGeometry(0.9, 0.7, 0.04), 0x0e0e0e, hall.x, hall.y - 0.46, 1.4);
    }

    // ---- G7 the elders by the old stone, backs to the crown's notice (torn when a law was forced) ----
    if (sc.custom) {
      const cx = mid.x - 3.5;
      const cy = mid.y + 2.5;
      put(new THREE.BoxGeometry(0.6, 0.9, 0.4), 0x7a7a6a, cx, cy, 0.45);
      post(cx + 1.8, cy - 0.4, 1.4);
      const n = put(new THREE.BoxGeometry(0.5, 0.6, 0.04), 0xe8dcb8, cx + 1.8, cy - 0.31, 1.1);
      if (sc.custom.defied) {
        n.rotation.z = 0.9;
        n.position.y -= 0.6;
      }
    }

    // ---- G10 envoys riding with banners; a reception at the hall ----
    (sc.envoys?.riding ?? []).forEach((e, k) => {
      const ex = e.out ? x1 + 2 + k * 1.4 : x0 - 2 - k * 1.4;
      const ey = mid.y - 2 + k * 0.6;
      horse(ex, ey, 0xe8e0d0);
      banner(ex + 0.3, ey, colourOf(e.colour), 2.2);
    });
    if (sc.envoys?.received) {
      const c = colourOf(sc.envoys.received.colour);
      put(new THREE.BoxGeometry(0.8, 0.02, 2.2), 0x9a1a2a, hall.x, hall.y + 1.2, 0.01);
      banner(hall.x - 0.7, hall.y + 0.4, c);
      banner(hall.x + 0.7, hall.y + 0.4, 0xc8a020);
    }

    // ---- G11 a candidate's speech in the square; households in colours ----
    if (sc.speech) {
      put(new THREE.BoxGeometry(0.6, 0.4, 0.6), 0x8a6a4a, market.x - 1, market.y - 1.5, 0.2);
    }
    for (const h of sc.colours) {
      const b = byId.get(h.lot);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.3, 0.5, 0.03), colourOf(h.colour), d.x + 0.45, d.y - 0.45, 1.3);
    }

    // ---- G12 burned barns; retainers riding in their lord's colours ----
    for (const lot of sc.burned) {
      const b = byId.get(lot);
      if (!b) continue;
      const bx = b.x + b.w + 0.9;
      const by = b.y + b.h / 2;
      put(new THREE.BoxGeometry(1.1, 0.5, 0.9), SOOT, bx, by, 0.25);
      for (const dx of [-0.45, 0.45]) put(new THREE.BoxGeometry(0.1, 1.0, 0.1), 0x2a2420, bx + dx, by, 0.5);
      smoke(bx, by, 2);
    }
    if (sc.retainers) for (let k = 0; k < 3; k++) {
      horse(x1 + 1.5 + k * 1.1, y1 + 1, 0x4a3a2a);
      if (k === 0) banner(x1 + 1.8, y1 + 1, colourOf(sc.retainers.colour), 2.2);
    }

    // ---- G13 the royal procession, or the court held in the square ----
    if (sc.procession) {
      const c = colourOf(sc.procession.colour);
      if (sc.procession.court) {
        const cx = market.x + 1.5;
        const cy = market.y + 2.5;
        put(new THREE.BoxGeometry(1.6, 0.4, 0.8), 0x7a5a3a, cx, cy, 0.2);
        put(new THREE.BoxGeometry(0.5, 0.9, 0.5), 0xc8a020, cx, cy, 0.85, 0x302000);
        put(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 6), 0xe8c040, cx, cy, 1.4, 0x403000);
        banner(cx - 1.2, cy - 0.3, c);
        banner(cx + 1.2, cy - 0.3, c);
      } else {
        const rx = x0 - 2;
        const ry = y1 + 1.5;
        horse(rx, ry, 0xe8e0d0);
        put(new THREE.BoxGeometry(1.0, 0.04, 0.8), c, rx, ry, 2.0);
        for (const [dx, dy] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]] as const) put(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4), 0x6a5a48, rx + dx, ry + dy, 1.6);
        for (let k = 0; k < 4; k++) horse(rx - 1.2 - (k % 2) * 1.1, ry - 0.5 + Math.floor(k / 2), 0x4a3a2a);
      }
    }

    // ---- G14 the crier with a scroll on the market steps ----
    if (sc.cried) {
      const cx = market.x + 0.6;
      const cy = market.y - 1;
      put(new THREE.BoxGeometry(0.8, 0.25, 0.8), 0x8a8478, cx, cy, 0.12);
      put(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 6), 0xf2ead8, cx + 0.2, cy - 0.15, 1.0).rotation.z = Math.PI / 2;
      put(new THREE.ConeGeometry(0.06, 0.25, 6), 0xc8a020, cx - 0.2, cy - 0.15, 1.05);
    }

    // ---- G15 villagers in a ring under the moot tree ----
    if (sc.moot) {
      const mx = x0 - 3;
      const my = mid.y + 3;
      put(new THREE.CylinderGeometry(0.2, 0.3, 1.4, 6), 0x5a4030, mx, my, 0.7);
      put(new THREE.SphereGeometry(1.3, 8, 6), 0x3a5a2a, mx, my, 2.0);
    }

    // ---- F4 a child with their true father's hair ----
    if (sc.likeness) {
      const lx = hall.x + 2.6;
      const ly = hall.y + 1.6;
      put(new THREE.SphereGeometry(0.12, 6, 5), HAIR[sc.likeness.hair % HAIR.length]!, lx, ly, 0.76);
      if (sc.likeness.owned) {
        put(new THREE.SphereGeometry(0.12, 6, 5), HAIR[sc.likeness.hair % HAIR.length]!, lx + 0.4, ly, 1.17);
      }
    }

    // ---- W1 the siege camp: tents, an engine, smoke, mines, a breach; the starving within ----
    if (sc.siege) {
      const sx = x1 + 6;
      const sy = mid.y;
      for (let k = 0; k < 4; k++) tent(sx + (k % 2) * 1.8, sy - 2 + Math.floor(k / 2) * 2.4, 0x8a7a5a);
      fire(sx + 0.9, sy);
      smoke(sx + 0.9, sy, 3);
      // A trebuchet: a frame and an arm.
      put(new THREE.BoxGeometry(0.8, 1.2, 0.8), 0x5a4030, sx - 2, sy + 1, 0.6);
      put(new THREE.BoxGeometry(0.1, 2.4, 0.1), 0x6a4a30, sx - 2, sy + 1, 1.6).rotation.z = 0.6;
      const shafts = Math.min(4, Math.ceil(sc.siege.mines * 4));
      for (let k = 0; k < shafts; k++) {
        put(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 8), 0x1a1410, sx - 3 - k * 0.9, sy - 1.5, 0.02);
        put(new THREE.BoxGeometry(0.3, 0.3, 0.3), 0x7a6a4a, sx - 3 - k * 0.9 + 0.4, sy - 1.5, 0.15);
      }
      if (sc.siege.breach) {
        for (let k = 0; k < 5; k++) put(new THREE.BoxGeometry(0.4, 0.3, 0.4), 0x8a8478, x1 + 0.8 + (k % 3) * 0.35, mid.y - 0.5 + Math.floor(k / 3) * 0.4, 0.15 + Math.floor(k / 3) * 0.25);
      }
      if (sc.siege.starving) {
        put(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 8, 1, true), 0x7a6a4a, market.x + 2.5, market.y - 2.5, 0.6);
      }
    }

    // ---- W4 a free company's camp and banner; the gates barred ----
    if (sc.company) {
      const cx = x0 - 6;
      const cy = y0 - 2;
      const c = colourOf(sc.company.colour);
      for (let k = 0; k < 3; k++) tent(cx + k * 1.6, cy, k === 1 ? c : 0x6a5a40, 0.7);
      banner(cx + 1.6, cy + 1.2, c, 2.6);
      fire(cx + 0.8, cy + 1.5);
      if (sc.company.plunder) for (let k = 0; k < 2; k++) put(new THREE.CylinderGeometry(0.18, 0.2, 0.4, 6), 0xb89a6a, cx + 2.4 + k * 0.4, cy + 2.4, 0.2);
    }
    if (sc.barred) {
      const gx = x0 - 1;
      const gy = mid.y;
      for (const dy of [-0.8, 0.8]) post(gx, gy + dy, 2.0, 0x4a3a2a);
      put(new THREE.BoxGeometry(0.15, 0.2, 1.8), 0x3a2a1a, gx, gy, 1.0);
      put(new THREE.BoxGeometry(0.1, 1.6, 1.5), 0x5a4030, gx + 0.1, gy, 0.8);
    }

    // ---- W5 burned fields; the refugee column on the road ----
    if (sc.scorched) {
      for (let k = 0; k < 3; k++) {
        const fx = x0 - 4 + k * 3.2;
        const fy = y1 + 4;
        put(new THREE.BoxGeometry(2.8, 0.03, 2.2), SOOT, fx, fy, 0.015);
        if (k !== 1) smoke(fx, fy, 2);
      }
    }
    if (sc.refugees) {
      const n = Math.min(12, sc.refugees);
      for (let k = 0; k < Math.ceil(n / 5); k++) {
        put(new THREE.BoxGeometry(0.9, 0.4, 0.6), 0x7a5a3a, x1 + 2 + k * 2.6, y1 + 3.8, 0.45);
        put(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 6, 1, false, 0, Math.PI), 0xb8a888, x1 + 2 + k * 2.6, y1 + 3.8, 0.65).rotation.z = Math.PI / 2;
      }
    }

    // ---- W6 a knight and squire; the tourney's striped tents ----
    for (let k = 0; k < (sc.knights ?? 0); k++) {
      const kx = mid.x + 1 + k * 2.2;
      const ky = y0 - 2;
      horse(kx, ky, 0xe8e0d0);
      put(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 4), 0x8a6a4a, kx + 0.2, ky, 1.4).rotation.x = 0.4;
      put(new THREE.BoxGeometry(0.02, 0.2, 0.35), HOUSE[k % HOUSE.length]!, kx + 0.2, ky - 0.45, 2.5);
    }
    if (sc.tourney) {
      const tx = mid.x + 4;
      const ty = y0 - 5;
      for (let k = 0; k < 3; k++) {
        tent(tx + k * 1.8, ty, k % 2 ? 0xe8e0d0 : 0xb8202a, 0.6);
        put(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), 0x6a5a48, tx + k * 1.8, ty, 1.1);
      }
      put(new THREE.BoxGeometry(5, 0.6, 0.08), 0x8a6a4a, tx + 1.8, ty + 1.6, 0.3);
    }

    // ---- W8 scaffolds of rebuilding, prisoners home, the memorial stone, two banners over the gate ----
    if (sc.rebuild) {
      const b = buildings.find((x) => x.kind !== "hall") ?? buildings[0]!;
      const bx = b.x + b.w / 2;
      const by = b.y - 0.4;
      for (let k = 0; k < 3; k++) post(bx - 0.8 + k * 0.8, by, 2.2, 0x9a7a4a);
      for (const h of [0.8, 1.6]) put(new THREE.BoxGeometry(1.8, 0.06, 0.3), 0x9a7a4a, bx, by, h);
    }
    if (sc.memorial) {
      const mx = mid.x + 2.5;
      const my = mid.y + 3.5;
      put(new THREE.BoxGeometry(1.2, 0.2, 0.8), 0x6a6a64, mx, my, 0.1);
      put(new THREE.BoxGeometry(0.5, 1.2, 0.3), 0x8a8a84, mx, my, 0.8);
    }
    if (sc.mixed) {
      banner(x0 - 0.6, y0 - 0.6, HOUSE[0]!, 2.4);
      banner(x0 + 0.4, y0 - 0.6, HOUSE[1]!, 2.4);
    }

    // ---- W10 deserters slinking along a back road ----

    // ---- W11 a chained gang working under guard ----
    if (sc.gang) {
      const gx = x0 - 2;
      const gy = y1 + 1.5;
      const n = Math.min(12, sc.gang);
      for (let k = 0; k < n; k++) {
        put(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), 0x6a5a48, gx + k * 0.5 + 0.15, gy - 0.1, 0.5).rotation.z = 0.7;
      }
      put(new THREE.BoxGeometry(n * 0.5, 0.02, 0.02), STEEL, gx + (n - 1) * 0.25, gy, 0.25);
      if (night) fire(gx - 0.8, gy + 1.4);
    }
  }
}
