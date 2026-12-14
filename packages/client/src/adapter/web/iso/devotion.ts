/**
 * Faith lived (N99) in the 2.5D view, in simple shapes from the frame's `locale.devotion`: a saint's shrine by the temple with candles
 * (the more, the richer the shrine) and the saint's-day crowd round it, or an empty niche where the relics were stolen (H1); a walled
 * religious house outside the place with a bell tower and robed figures in its field (H2); a mob with torches and a red mark daubed on a
 * door after a hunt (H3); a preacher on a cart in the square with a crowd (H4); a black-robed priest at the doors of the dying and a line at
 * the temple to confess (H6); fish stalls busy and the butcher's board shut in a fast (H7); a holy place out past the edge: a spring with
 * offerings, a tree hung with ribbons or a ring of stones (toppled when desecrated, H8); the bishop's palace (a tall house with a mitre-gold
 * roof) and a priest in white shift in the square, stripped of his robes (H9); a minority's quarter, its folk in their own dress and a
 * domed temple of their own (H10); knights in an order's colours on the road out (H11). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Devotion = NonNullable<NonNullable<Frame["map"]["locale"]>["devotion"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];
/** The orders' colours (an order's `colour` picks one). */
const ORDER = [0xb8202a, 0x1a3a8a, 0x1a6a2a, 0x202020, 0x7a2a8a, 0xc8a020, 0xe8e8e8, 0x2a7a7a];
const RIBBON = [0xc8302a, 0xe8c040, 0x3060c0, 0xe8e8e8, 0x40a040];

export class IsoDevotion {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(dev: Devotion | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([dev ?? null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!dev || buildings.length === 0) return;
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
    /** A standing figure: body and head. */
    const figure = (x: number, y: number, coat: number) => {
      put(new THREE.CylinderGeometry(0.11, 0.16, 0.9, 6), coat, x, y, 0.45);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, x, y, 1.0);
    };
    /** A robed figure: a long cone of a habit and a hood. */
    const robed = (x: number, y: number, coat: number) => {
      put(new THREE.ConeGeometry(0.2, 0.95, 7), coat, x, y, 0.47);
      put(new THREE.SphereGeometry(0.12, 6, 5), coat, x, y, 1.0);
    };
    const torch = (x: number, y: number) => {
      put(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 4), 0x5a4030, x + 0.18, y, 1.0);
      put(new THREE.SphereGeometry(0.09, 6, 5), 0xff8a20, x + 0.18, y, 1.4, 0xff6a00);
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
    const temple = at("temple") ?? { x: mid.x + 2, y: mid.y - 3 };
    const market = at("market") ?? { x: mid.x, y: mid.y + 2 };

    // ---- H1 the shrine: a small stone niche by the temple with candles, the saint's-day crowd ----
    if (dev.shrine) {
      const sx = temple.x + 1.6;
      const sy = temple.y + 0.4;
      put(new THREE.BoxGeometry(0.8, 1.0, 0.5), 0xb8b0a0, sx, sy, 0.5);
      put(new THREE.ConeGeometry(0.55, 0.4, 4), 0x8a8478, sx, sy, 1.2).rotation.y = Math.PI / 4;
      if (dev.shrine.stolen) put(new THREE.BoxGeometry(0.4, 0.4, 0.05), 0x1a1a1a, sx, sy + 0.26, 0.55);
      else put(new THREE.BoxGeometry(0.3, 0.22, 0.18), 0xd8b040, sx, sy + 0.2, 0.55);
      for (let k = 0; k < dev.shrine.candles; k++) {
        const cx = sx - 0.5 + (k % 6) * 0.2;
        const cy = sy + 0.45 + Math.floor(k / 6) * 0.15;
        put(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5), 0xf2ead8, cx, cy, 0.09);
        put(new THREE.SphereGeometry(0.035, 5, 4), 0xffd060, cx, cy, 0.22, 0xffa020);
      }
      const n = Math.min(14, Math.ceil(dev.shrine.crowd / 2));
      for (let k = 0; k < n; k++) {
        const a = (k / Math.max(1, n)) * Math.PI + Math.PI * 0.05;
        figure(sx + Math.cos(a) * (1.4 + (k % 2) * 0.5), sy + 0.3 + Math.sin(a) * (1.4 + (k % 2) * 0.5), FOLK[k % FOLK.length]!);
      }
    }

    // ---- H2 the religious house: walls outside the place, a bell tower, the robed in the field ----
    if (dev.house) {
      const hx = x1 + 6;
      const hy = y0 + 1;
      const wall = 0xa89c88;
      put(new THREE.BoxGeometry(5, 0.9, 0.25), wall, hx, hy - 2.5, 0.45);
      put(new THREE.BoxGeometry(5, 0.9, 0.25), wall, hx, hy + 2.5, 0.45);
      put(new THREE.BoxGeometry(0.25, 0.9, 5), wall, hx - 2.5, hy, 0.45);
      put(new THREE.BoxGeometry(0.25, 0.9, 5), wall, hx + 2.5, hy, 0.45);
      put(new THREE.BoxGeometry(2.4, 1.6, 1.4), 0xc8bca4, hx, hy - 1, 0.8);
      put(new THREE.ConeGeometry(1.5, 0.8, 4), 0x6a4a3a, hx, hy - 1, 2.0).rotation.y = Math.PI / 4;
      put(new THREE.BoxGeometry(0.6, 2.8, 0.6), 0xb8ac94, hx + 1.6, hy - 1.6, 1.4);
      put(new THREE.CylinderGeometry(0.16, 0.22, 0.3, 8), 0xb08a30, hx + 1.6, hy - 1.6, 2.55);
      // The field beside it, with the robed at work (a convent's in white, a monastery's in brown).
      put(new THREE.BoxGeometry(4, 0.04, 3), 0x6a7a3a, hx, hy + 4.6, 0.02);
      const coat = dev.house.kind === "convent" ? 0xe8e4d8 : 0x5a4030;
      for (let k = 0; k < dev.house.robed; k++) robed(hx - 1.6 + (k % 4) * 1.1, hy + 3.8 + Math.floor(k / 4) * 1.2, coat);
    }

    // ---- H3 the hunt: a mark on the door, a mob with torches ----
    if (dev.hunt) {
      const b = dev.hunt.mark !== undefined ? byId.get(dev.hunt.mark) : undefined;
      const d = b ? door(b) : { x: mid.x - 2, y: mid.y + 1 };
      if (b) {
        put(new THREE.BoxGeometry(0.06, 0.5, 0.04), 0xb01818, d.x - 0.12, d.y - 0.46, 0.75).rotation.z = 0.6;
        put(new THREE.BoxGeometry(0.06, 0.5, 0.04), 0xb01818, d.x + 0.12, d.y - 0.46, 0.75).rotation.z = -0.6;
      }
      if (dev.hunt.mob) {
        for (let k = 0; k < 7; k++) {
          const mx = d.x - 1.5 + (k % 4) * 0.9;
          const my = d.y + 1.2 + Math.floor(k / 4) * 0.8;
          figure(mx, my, FOLK[(k + 2) % FOLK.length]!);
          if (k % 2 === 0) torch(mx, my);
        }
      }
    }

    // ---- H4 the preacher: a cart in the square, a crowd that grows ----
    if (dev.preacher) {
      const px = market.x - 2.5;
      const py = market.y + 1.5;
      put(new THREE.BoxGeometry(1.4, 0.3, 0.9), 0x7a5a3a, px, py, 0.55);
      for (const dx of [-0.5, 0.5]) put(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10), 0x4a3a2a, px + dx, py + 0.5, 0.32).rotation.x = Math.PI / 2;
      put(new THREE.CylinderGeometry(0.12, 0.17, 0.9, 6), 0x3a3028, px, py, 1.15);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, px, py, 1.7);
      put(new THREE.BoxGeometry(0.06, 0.4, 0.06), 0x3a3028, px + 0.2, py, 1.7).rotation.z = -0.8;
      const n = Math.min(16, Math.max(2, Math.ceil(dev.preacher.crowd / 2.5)));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 1.2 + Math.PI * 0.4;
        const r = 1.6 + (k % 3) * 0.5;
        figure(px + Math.cos(a) * r, py + Math.sin(a) * r, FOLK[k % FOLK.length]!);
      }
    }

    // ---- H6 priests at the doors of the dying; a line to confess at the temple ----
    for (const id of dev.deathbeds) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      robed(d.x + 0.4, d.y + 0.5, 0x1a1a1a);
      put(new THREE.BoxGeometry(0.04, 0.3, 0.04), 0xd8b040, d.x + 0.6, d.y + 0.5, 0.95);
    }
    for (let k = 0; k < dev.confession; k++) figure(temple.x - 0.4 - k * 0.45, temple.y + 0.9 + (k % 2) * 0.1, FOLK[k % FOLK.length]!);

    // ---- H7 a fast: fish stalls busy, the butcher's board shut ----
    if (dev.fast) {
      for (let k = 0; k < 2; k++) {
        const fx = market.x + 1.5 + k * 1.6;
        const fy = market.y - 1;
        put(new THREE.BoxGeometry(1.2, 0.08, 0.6), 0x8a6a4a, fx, fy, 0.75);
        for (let j = 0; j < 4; j++) put(new THREE.CapsuleGeometry(0.05, 0.22, 3, 6), 0xa8b8c0, fx - 0.4 + j * 0.27, fy, 0.84).rotation.z = Math.PI / 2;
        figure(fx, fy + 0.7, FOLK[(k + 1) % FOLK.length]!);
        figure(fx + 0.4, fy + 0.9, FOLK[(k + 3) % FOLK.length]!);
      }
      // The butcher's board: shuttered, an empty hook rail.
      const bx = market.x - 1.5;
      const by = market.y - 1.2;
      put(new THREE.BoxGeometry(1.2, 0.8, 0.08), 0x4a3828, bx, by, 0.6);
      put(new THREE.BoxGeometry(1.3, 0.06, 0.06), 0x5a5a5a, bx, by + 0.1, 1.2);
    }
    if (dev.fastBroken) {
      // The fast-breaker pointed at: one figure with a leg of meat, two pointing.
      const fx = market.x + 0.5;
      const fy = market.y + 2.2;
      figure(fx, fy, 0x8a5a3a);
      put(new THREE.CapsuleGeometry(0.07, 0.2, 3, 6), 0xa84a3a, fx + 0.2, fy, 0.8);
      figure(fx + 1.0, fy + 0.4, 0x3a3028);
      figure(fx - 1.0, fy + 0.4, 0x3a3028);
    }

    // ---- H8 the holy place out past the edge ----
    if (dev.sacred) {
      const sx = x0 - 5;
      const sy = y1 + 3;
      const s = dev.sacred;
      if (s.kind === "stones") {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const st = put(new THREE.BoxGeometry(0.4, 1.3, 0.3), 0x8a8a82, sx + Math.cos(a) * 1.8, sy + Math.sin(a) * 1.8, s.desecrated ? 0.15 : 0.65);
          st.rotation.y = a;
          if (s.desecrated) st.rotation.z = Math.PI / 2;
        }
      } else if (s.kind === "grove") {
        put(new THREE.CylinderGeometry(0.25, 0.4, s.desecrated ? 0.4 : 2.2, 7), 0x4a3828, sx, sy, s.desecrated ? 0.2 : 1.1);
        if (!s.desecrated) {
          put(new THREE.SphereGeometry(1.4, 8, 6), 0x3a5a2a, sx, sy, 2.8);
          for (let k = 0; k < s.ribbons; k++) put(new THREE.BoxGeometry(0.05, 0.4, 0.02), RIBBON[k % RIBBON.length]!, sx + Math.cos(k * 1.3) * 0.9, sy + Math.sin(k * 1.3) * 0.9, 1.7);
        }
      } else {
        put(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 14), s.desecrated ? 0x5a4a3a : 0x5a8aa8, sx, sy, 0.04);
        put(new THREE.TorusGeometry(0.95, 0.12, 5, 14), 0x8a8478, sx, sy, 0.08).rotation.x = Math.PI / 2;
        if (!s.desecrated) for (let k = 0; k < s.ribbons; k++) put(new THREE.BoxGeometry(0.14, 0.08, 0.14), k % 2 ? 0xd8c090 : 0xb84a3a, sx + Math.cos(k * 0.9) * 1.25, sy + Math.sin(k * 0.9) * 1.25, 0.06);
      }
      if (s.banned && !s.desecrated) put(new THREE.BoxGeometry(0.5, 0.35, 0.04), 0xe8e4d8, sx + 2.4, sy, 1.0);
    }

    // ---- H9 the bishop's palace; a priest stripped in the square ----
    if (dev.bishop) {
      const bx = temple.x - 4;
      const by = temple.y - 1.5;
      put(new THREE.BoxGeometry(2.2, 2.2, 1.6), 0xd8ccb4, bx, by, 1.1);
      put(new THREE.ConeGeometry(1.5, 1.0, 4), 0xc8a030, bx, by, 2.7).rotation.y = Math.PI / 4;
    }
    if (dev.stripped) {
      const sx = mid.x + 1.5;
      const sy = mid.y - 1.5;
      put(new THREE.CylinderGeometry(0.11, 0.16, 0.9, 6), 0xf0ece0, sx, sy, 0.45);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, sx, sy, 1.0);
      put(new THREE.BoxGeometry(0.5, 0.06, 0.3), 0x1a1a1a, sx + 0.6, sy, 0.03);
      robed(sx - 0.6, sy + 0.4, 0x6a1a5a);
      for (let k = 0; k < 4; k++) figure(sx - 1.2 + k * 0.8, sy + 1.6, FOLK[k % FOLK.length]!);
    }

    // ---- H10 the minority's quarter: their own dress at their doors, a temple of their own ----
    if (dev.quarter) {
      const dress = dev.quarter.treat === "persecuted" ? 0xc8b040 : 0x2a6a6a;
      let qx = 0, qy = 0, n = 0;
      for (const id of dev.quarter.homes) {
        const b = byId.get(id);
        if (!b) continue;
        const d = door(b);
        qx += d.x;
        qy += d.y;
        n++;
        put(new THREE.ConeGeometry(0.2, 0.95, 7), dress, d.x + 0.4, d.y + 0.4, 0.47);
        put(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 7), 0xe8e4d8, d.x + 0.4, d.y + 0.4, 1.05);
      }
      if (dev.quarter.temple && n > 0) {
        const tx = qx / n + 2.5;
        const ty = qy / n + 1.5;
        put(new THREE.BoxGeometry(1.4, 1.1, 1.4), 0xd8d0b8, tx, ty, 0.55);
        put(new THREE.SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a7a8a, tx, ty, 1.1);
      }
    }

    // ---- H11 knights of an order on the road out ----
    if (dev.knights) {
      const colour = ORDER[dev.knights.colour % ORDER.length]!;
      const kx = dev.knights.castle ? x0 - 2 : x1 + 2;
      const ky = mid.y;
      for (let k = 0; k < dev.knights.n; k++) {
        const x = kx + (k % 2) * 0.9;
        const y = ky - 2 + Math.floor(k / 2) * 1.2;
        put(new THREE.BoxGeometry(0.9, 0.55, 0.35), 0x5a4a3a, x, y, 0.6);
        put(new THREE.CylinderGeometry(0.14, 0.18, 0.6, 6), colour, x, y, 1.15);
        put(new THREE.SphereGeometry(0.12, 6, 5), 0xa8a8b0, x, y, 1.55);
        if (k === 0) {
          put(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4), 0x6a5a48, x + 0.25, y, 1.6);
          put(new THREE.BoxGeometry(0.02, 0.35, 0.45), colour, x + 0.25, y + 0.22, 2.1);
        }
      }
      if (dev.knights.castle) {
        put(new THREE.BoxGeometry(1.4, 3.2, 1.4), 0x8a8478, kx - 2.5, ky, 1.6);
        put(new THREE.BoxGeometry(0.02, 0.5, 0.7), colour, kx - 2.5, ky + 0.35, 3.5);
      }
    }
  }
}
