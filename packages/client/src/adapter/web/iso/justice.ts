/**
 * Crime and justice (N100) in the 2.5D view, in simple shapes from the frame's `locale.justice`: thugs in dark coats at the doors of the
 * shops they call on, and a smashed (black, jagged) window on the shops that would not pay (C2); the gaol, a squat stone block with barred
 * windows (a light behind each for a prisoner) and families with baskets at the grate (C3); a stall with a gold heirloom laid out on it far
 * from home (C4); a watchman at the corner with a coin in his hand and his back turned (C5); a swindler's brightly painted cart with a crowd
 * round it (C6); a white ransom note pinned at a family's door, and captives roped at a band's camp out past the edge (C7); the stocks in
 * the square with someone in them pelted (brown splats) or pitied, the whipping post, and a gallows on the hill (C8); two figures before
 * the elders with a purse passing between them (C9); a figure whispering to a watchman in an alley (C10); a lantern and sacks at the back
 * doors of shops by night (C11); shutters up on the workshops and guildsmen with banners at the hall (E11); the judge's procession (a
 * red-robed rider and guards) arriving, or the court's bench in the square with its crowd (G3); the outlaws' camp among trees out past the
 * edge, and a wanted notice on a post by the market (G8); a patrol riding the road out, a gibbet at the crossroads, and a road shown empty
 * with a warning post (R7). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Justice = NonNullable<NonNullable<Frame["map"]["locale"]>["justice"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];
const THUG = 0x2a2a2e;
const WATCH = 0x3a4a6a;
const PAINT = [0xc83a2a, 0x2a6ac8, 0xe8b020, 0x2a9a4a, 0x9a2ac8, 0xe86a20];
const BANNER = [0xb8202a, 0x1a3a8a, 0x1a6a2a, 0xc8a020, 0x7a2a8a, 0x2a7a7a];

export class IsoJustice {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(jus: Justice | undefined, buildings: readonly Building[], night: boolean): void {
    const key = JSON.stringify([jus ?? null, buildings.length, this.ctx.origin, night]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!jus || buildings.length === 0) return;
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
    const figure = (x: number, y: number, coat: number, h = 0.9) => {
      put(new THREE.CylinderGeometry(0.11, 0.16, h, 6), coat, x, y, h / 2);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, x, y, h + 0.1);
    };
    const post = (x: number, y: number, h: number, color = 0x5a4030) => put(new THREE.BoxGeometry(0.14, h, 0.14), color, x, y, h / 2);
    const tree = (x: number, y: number) => {
      put(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 5), 0x5a4030, x, y, 0.45);
      put(new THREE.ConeGeometry(0.7, 1.8, 7), 0x2a4a2a, x, y, 1.7);
    };
    const notice = (x: number, y: number) => {
      post(x, y, 1.5);
      put(new THREE.BoxGeometry(0.5, 0.6, 0.04), 0xe8dcb8, x, y + 0.09, 1.2);
      put(new THREE.BoxGeometry(0.3, 0.3, 0.05), 0x6a4a3a, x, y + 0.1, 1.28);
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
    const hall = at("hall") ?? { x: mid.x - 2, y: mid.y };

    // ---- C2 the racket: thugs at the shops' doors, smashed windows ----
    jus.thugs.forEach((lot, k) => {
      const b = byId.get(lot);
      if (!b) return;
      const d = door(b);
      figure(d.x - 0.3, d.y + 0.5, THUG, 1.0);
      if (k < 2) figure(d.x + 0.35, d.y + 0.6, THUG, 1.0);
    });
    for (const lot of jus.smashed) {
      const b = byId.get(lot);
      if (!b) continue;
      const d = door(b);
      const w = put(new THREE.BoxGeometry(0.55, 0.45, 0.04), 0x101010, d.x + 0.7, d.y - 0.46, 0.95);
      w.rotation.z = 0.15;
      for (let k = 0; k < 3; k++) put(new THREE.BoxGeometry(0.08, 0.02, 0.08), 0xc8e0e8, d.x + 0.5 + k * 0.2, d.y + 0.1 + (k % 2) * 0.15, 0.02);
      if (jus.gutted) put(new THREE.BoxGeometry(0.7, 0.3, 0.05), 0x2a2018, d.x, d.y - 0.44, 1.6);
    }

    // ---- C3 the gaol: barred windows, a light per prisoner, families at the grate ----
    if (jus.gaol) {
      const gx = hall.x - 3.5;
      const gy = hall.y + 2;
      put(new THREE.BoxGeometry(2.2, 1.6, 1.6), 0x7a7468, gx, gy, 0.8);
      put(new THREE.BoxGeometry(2.4, 0.2, 1.8), 0x5a554c, gx, gy, 1.7);
      const n = Math.max(2, Math.min(4, jus.gaol.prisoners));
      for (let k = 0; k < n; k++) {
        const wx = gx - 0.75 + k * 0.5;
        const lit = k < jus.gaol.prisoners;
        put(new THREE.BoxGeometry(0.3, 0.3, 0.03), lit ? 0xffc060 : 0x1a1a1a, wx, gy + 0.81, 1.0, lit ? 0x804000 : 0);
        for (let b = 0; b < 3; b++) put(new THREE.BoxGeometry(0.025, 0.34, 0.03), 0x2a2a2a, wx - 0.1 + b * 0.1, gy + 0.83, 1.0);
      }
      // The grate at street level, with families and their baskets.
      put(new THREE.BoxGeometry(0.6, 0.3, 0.03), 0x2a2a2a, gx + 0.7, gy + 0.81, 0.2);
      jus.gaol.grate.forEach((_, k) => {
        figure(gx + 0.4 + k * 0.45, gy + 1.4, FOLK[k % FOLK.length]!);
        put(new THREE.CylinderGeometry(0.12, 0.09, 0.14, 6), 0x9a7a4a, gx + 0.55 + k * 0.45, gy + 1.3, 0.45);
      });
      if (jus.gaol.escaped) put(new THREE.BoxGeometry(0.4, 0.04, 0.4), 0x6a5a48, gx - 1.4, gy + 0.6, 0.02);
    }

    // ---- C4 a stolen heirloom laid out on a stall ----
    if (jus.stall) {
      const sx = market.x + 2.2;
      const sy = market.y + 0.8;
      put(new THREE.BoxGeometry(1.2, 0.08, 0.7), 0x8a6a4a, sx, sy, 0.7);
      for (const [dx, dy] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]] as const) post(sx + dx, sy + dy, 0.7);
      put(new THREE.BoxGeometry(0.4, 0.06, 0.12), 0xd8b040, sx, sy, 0.78, 0x403000);
      put(new THREE.SphereGeometry(0.07, 6, 5), 0xc02040, sx + 0.25, sy, 0.8);
      figure(sx, sy - 0.7, 0x4a3a2a);
    }

    // ---- C5 a watchman pocketing coin, back to the den ----
    if (jus.watch?.pocketing || jus.watch?.crooked) {
      const wx = mid.x + 3;
      const wy = mid.y - 1.5;
      figure(wx, wy, WATCH);
      put(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), 0x6a5a48, wx + 0.25, wy, 0.75);
      if (jus.watch.pocketing) {
        put(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 8), 0xe8c040, wx - 0.2, wy - 0.1, 0.6, 0x403000);
        figure(wx - 0.6, wy - 0.3, THUG);
      }
    }

    // ---- C6 a swindler's painted cart and the crowd ----
    if (jus.swindler) {
      const cx = market.x - 2.5;
      const cy = market.y + 1.5;
      const paint = PAINT[jus.swindler.paint % PAINT.length]!;
      put(new THREE.BoxGeometry(1.6, 0.9, 0.9), paint, cx, cy, 0.75);
      put(new THREE.BoxGeometry(1.7, 0.1, 1.0), PAINT[(jus.swindler.paint + 2) % PAINT.length]!, cx, cy, 1.25);
      for (const dx of [-0.6, 0.6]) {
        const w = put(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), 0x5a4030, cx + dx, cy + 0.5, 0.3);
        w.rotation.x = Math.PI / 2;
      }
      figure(cx, cy - 0.7, 0x7a2a6a, 1.0);
      for (let k = 0; k < jus.swindler.crowd; k++) {
        const a = (k / Math.max(1, jus.swindler.crowd)) * Math.PI + 0.2;
        figure(cx + Math.cos(a) * 1.8, cy - 0.6 - Math.sin(a) * 1.4, FOLK[k % FOLK.length]!);
      }
    }

    // ---- C7 ransom notes at the doors; captives at the band's camp ----
    for (const home of jus.notes) {
      const b = byId.get(home);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.25, 0.32, 0.03), 0xf2ead8, d.x + 0.3, d.y - 0.45, 1.0);
      put(new THREE.BoxGeometry(0.05, 0.05, 0.04), 0x8a1818, d.x + 0.3, d.y - 0.44, 1.12);
    }
    if (jus.captives > 0) {
      const bx = x0 - 7;
      const by = y1 + 2;
      for (let k = 0; k < 3; k++) tree(bx - 2 + k * 2, by - 2);
      put(new THREE.ConeGeometry(0.8, 1.1, 6), 0x4a3a2a, bx + 1.5, by, 0.55);
      put(new THREE.SphereGeometry(0.2, 6, 5), 0xff6a20, bx, by + 1, 0.15, 0xff4000);
      post(bx - 1.2, by + 0.6, 1.2);
      for (let k = 0; k < Math.min(4, jus.captives); k++) {
        figure(bx - 1.2 + (k % 2) * 0.4, by + 0.9 + Math.floor(k / 2) * 0.35, 0x8a8070, 0.75);
        put(new THREE.BoxGeometry(0.4, 0.02, 0.02), 0xb89a6a, bx - 1.0 + (k % 2) * 0.4, by + 0.8, 0.5);
      }
      figure(bx + 0.7, by + 1.4, THUG, 1.0);
    }

    // ---- C8 the stocks, the whipping post, the gallows on the hill ----
    if (jus.punished) {
      const px = market.x + 0.5;
      const py = market.y - 2.5;
      if (jus.punished.kind === "stocks" || jus.punished.kind === "branded") {
        put(new THREE.BoxGeometry(1.2, 0.18, 0.2), 0x6a4a30, px, py, 0.7);
        post(px - 0.5, py, 0.8);
        post(px + 0.5, py, 0.8);
        figure(px, py - 0.35, 0x8a8070, 0.55);
      } else if (jus.punished.kind === "flogging") {
        post(px, py, 1.6);
        figure(px, py + 0.25, 0xd8b898, 0.9);
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI + 0.3;
        figure(px + Math.cos(a) * 2, py + 1 + Math.sin(a) * 1.2, FOLK[k % FOLK.length]!);
      }
      if (jus.punished.jeers) for (let k = 0; k < 4; k++) put(new THREE.SphereGeometry(0.06, 5, 4), 0x6a5a20, px - 0.3 + k * 0.2, py - 0.2, 0.7 + (k % 2) * 0.15);
    }
    if (jus.gallows) {
      const hx = x1 + 3;
      const hy = y0 - 3;
      put(new THREE.CylinderGeometry(1.6, 2.0, 0.6, 10), 0x6a7a4a, hx, hy, 0.3);
      post(hx, hy, 2.6);
      put(new THREE.BoxGeometry(1.2, 0.14, 0.14), 0x5a4030, hx + 0.5, hy, 2.55);
      put(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4), 0xb89a6a, hx + 0.95, hy, 2.2);
    }

    // ---- C9 blood money handed over before the elders ----
    if (jus.blood) {
      const bx = hall.x + 1.5;
      const by = hall.y + 2;
      figure(bx - 0.4, by, 0x5a4a3a);
      figure(bx + 0.4, by, 0x3a3a3a);
      put(new THREE.SphereGeometry(0.1, 6, 5), 0xa08040, bx, by, 0.8);
      for (let k = 0; k < 3; k++) figure(bx - 0.8 + k * 0.8, by + 1.1, 0x8a8a8a);
    }

    // ---- C10 an informer whispering in an alley ----
    if (jus.informer) {
      const ix = x0 + 1.2;
      const iy = mid.y + 1.5;
      put(new THREE.BoxGeometry(0.2, 1.8, 2.4), 0x6a6458, ix - 0.6, iy, 0.9);
      figure(ix, iy, jus.informer.side === "gang" ? WATCH : 0x4a4a4a, 0.85);
      figure(ix + 0.35, iy + 0.1, jus.informer.side === "gang" ? THUG : WATCH);
      if (jus.informer.unmasked) put(new THREE.BoxGeometry(0.5, 0.15, 0.25), 0x4a4a4a, ix + 1.2, iy + 0.6, 0.08);
    }

    // ---- C11 the back doors by night: a lantern, sacks ----
    if (jus.black) {
      jus.black.lots.forEach((lot, k) => {
        const b = byId.get(lot);
        if (!b) return;
        const bx = b.x + b.w / 2;
        const by = b.y - 0.4;
        put(new THREE.SphereGeometry(0.08, 6, 5), 0xffc060, bx, by, 1.2, night ? 0xc08020 : 0x402000);
        put(new THREE.CylinderGeometry(0.18, 0.2, 0.4, 6), 0xb89a6a, bx + 0.3, by - 0.2, 0.2);
        figure(bx - 0.3, by - 0.3, 0x2a2a2a);
        if (k === 0) figure(bx + 0.1, by - 0.7, FOLK[2]!);
      });
    }

    // ---- E11 shutters up on the workshops, the guild's banners at the hall ----
    if (jus.strike) {
      for (const lot of jus.strike.lots) {
        const b = byId.get(lot);
        if (!b) continue;
        const d = door(b);
        put(new THREE.BoxGeometry(0.8, 0.6, 0.05), 0x5a4a38, d.x + 0.6, d.y - 0.45, 0.9);
        put(new THREE.BoxGeometry(0.06, 0.8, 0.07), 0x3a2a1a, d.x + 0.6, d.y - 0.43, 0.9).rotation.z = 0.8;
      }
      const colour = BANNER[jus.strike.colour % BANNER.length]!;
      for (let k = 0; k < 6; k++) {
        const gx = hall.x - 1.5 + (k % 3) * 0.8;
        const gy = hall.y + 1.4 + Math.floor(k / 3) * 0.8;
        figure(gx, gy, FOLK[(k + 1) % FOLK.length]!);
        if (k % 3 === 0) {
          put(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4), 0x6a5a48, gx + 0.2, gy, 1.2);
          put(new THREE.BoxGeometry(0.02, 0.5, 0.4), colour, gx + 0.2, gy + 0.2, 1.75);
        }
      }
    }

    // ---- G3 the judge's procession arriving, or the court in the square ----
    if (jus.court) {
      if (jus.court.arriving) {
        const rx = x1 + 1.5;
        const ry = mid.y + 2;
        put(new THREE.BoxGeometry(0.9, 0.55, 0.35), 0x3a2a1a, rx, ry, 0.6);
        put(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 6), 0xa01818, rx, ry, 1.15);
        put(new THREE.SphereGeometry(0.12, 6, 5), 0xd8b898, rx, ry, 1.55);
        for (let k = 0; k < 4; k++) figure(rx + 1 + (k % 2) * 0.5, ry - 0.5 + Math.floor(k / 2) * 0.9, WATCH);
      } else {
        const cx = hall.x;
        const cy = hall.y + 2.5;
        put(new THREE.BoxGeometry(2, 0.5, 0.7), 0x6a4a30, cx, cy, 0.25);
        figure(cx, cy - 0.5, 0xa01818, 1.0);
        for (let k = 0; k < Math.min(20, jus.court.crowd); k++) figure(cx - 2.5 + (k % 7) * 0.8, cy + 1.2 + Math.floor(k / 7) * 0.7, FOLK[k % FOLK.length]!);
      }
    }

    // ---- G8 the outlaws' hidden camp in the woods; the wanted notice ----
    if (jus.outlaws) {
      const ox = x1 + 8;
      const oy = y1 + 4;
      for (let k = 0; k < 5; k++) tree(ox - 2.5 + (k % 3) * 2.2, oy - 2 + Math.floor(k / 3) * 3.5);
      put(new THREE.ConeGeometry(0.7, 1.0, 5), 0x4a5a3a, ox, oy, 0.5);
      put(new THREE.SphereGeometry(0.16, 6, 5), 0xff6a20, ox + 1, oy + 0.6, 0.12, 0xff4000);
      for (let k = 0; k < jus.outlaws.n; k++) figure(ox + 0.6 + (k % 3) * 0.5, oy + 1.2 + Math.floor(k / 3) * 0.5, jus.outlaws.hero ? 0x2a6a2a : 0x3a4a2a);
      notice(market.x + 3.2, market.y - 1);
    }

    // ---- R7 the road: a patrol, a gibbet at the crossroads, an empty road with a warning post ----
    if (jus.road) {
      const rx = x0 - 3;
      const ry = mid.y;
      if (jus.road.patrol) {
        for (let k = 0; k < 3; k++) {
          const x = rx - k * 1.1;
          put(new THREE.BoxGeometry(0.9, 0.55, 0.35), 0x5a4a3a, x, ry, 0.6);
          put(new THREE.CylinderGeometry(0.14, 0.18, 0.6, 6), WATCH, x, ry, 1.15);
          put(new THREE.SphereGeometry(0.12, 6, 5), 0xa8a8b0, x, ry, 1.55);
        }
      }
      if (jus.road.gibbet) {
        const gx = rx - 2;
        const gy = ry + 2;
        post(gx, gy, 2.4);
        put(new THREE.BoxGeometry(0.8, 0.12, 0.12), 0x5a4030, gx + 0.35, gy, 2.35);
        put(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 6, 1, true), 0x3a3a3a, gx + 0.7, gy, 1.85);
      }
      if (jus.road.empty) {
        post(rx + 0.5, ry - 1, 1.3);
        put(new THREE.BoxGeometry(0.5, 0.35, 0.04), 0x8a1818, rx + 0.5, ry - 0.92, 1.15);
      }
    }
  }
}
