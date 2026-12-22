/**
 * Faith lived (N99) in the 2.5D view, from the frame's `locale.devotion`: a saint's shrine by the temple with candles (the more, the
 * richer), its niche empty where the relics were stolen (H1); a walled religious house outside the place with a bell tower and its field
 * (H2); a red mark daubed on a door after a hunt (H3); a preacher's cart (H4); fish tables busy and the butcher's hooks bare in a fast
 * (H7); a holy place out past the edge: a spring with offerings, a tree hung with ribbons or a ring of stones (toppled when desecrated,
 * H8); the bishop's palace, and a stripped priest's robe on the ground (H9); a minority's quarter with their own cloths by the doors and
 * a domed temple (H10); an order's tower and colours (H11). Preachers, crowds, sisters, mobs and knights are the place's own people.
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Devotion = NonNullable<Locale["devotion"]>;
/** The orders' colours (an order's `colour` picks one). */
const ORDER = [0xb8202a, 0x1a3a8a, 0x1a6a2a, 0x202020, 0x7a2a8a, 0xc8a020, 0xe8e8e8, 0x2a7a7a];
const RIBBON = [0xc8302a, 0xe8c040, 0x3060c0, 0xe8e8e8, 0x40a040];

export class IsoDevotion extends Scenery {
  draw(dev: Devotion | undefined, plan: readonly Building[]): void {
    if (!this.begin(dev, plan) || !dev) return;
    const s = this.spot("shrine");
    if (dev.shrine && s) {
      const y = s.y - 0.5;
      this.box(s.x, y, 1.3, 0.15, 0.9, C.stone);
      this.box(s.x, y - 0.1, 0.95, 1.05, 0.55, 0xb8b0a0, 0.15);
      this.roof(s.x, y - 0.1, 1.15, 0.8, 0.45, 0x8a8478, 1.2);
      if (dev.shrine.stolen) this.box(s.x, y + 0.19, 0.5, 0.55, 0.04, 0x1a1a1a, 0.4);
      else {
        this.box(s.x, y + 0.19, 0.5, 0.55, 0.04, 0x5a4a6a, 0.4);
        this.box(s.x, y + 0.22, 0.28, 0.24, 0.12, C.gold, 0.45);
      }
      for (let k = 0; k < Math.min(12, dev.shrine.candles); k++) this.candle(s.x - 0.5 + (k % 6) * 0.2, y + 0.55 + Math.floor(k / 6) * 0.17);
    }

    const h = this.spot("house");
    if (dev.house && h) {
      const y = h.y - 1.6;
      const wall = 0xb0a48e;
      for (const dy of [-2.4, 2.4]) this.box(h.x + (dy > 0 ? -1.7 : 0), y + dy, dy > 0 ? 2.6 : 6, 0.9, 0.25, wall);
      this.box(h.x + 2, y + 2.4, 2, 0.9, 0.25, wall);
      for (const dx of [-3, 3]) this.box(h.x + dx, y, 0.25, 0.9, 5, wall);
      this.house(h.x - 0.8, y - 0.8, 3, 1.7, 1.7, 0xd0c4aa, 0x7a4a3a);
      this.house(h.x - 2, y + 1, 1.2, 1.4, 1.1, 0xc8bca4, 0x7a4a3a);
      this.box(h.x + 1.6, y - 1.2, 0.8, 3, 0.8, 0xb8ac94);
      this.cone(h.x + 1.6, y - 1.2, 0.75, 0.9, 0x7a4a3a, 3, 4).rotation.y = Math.PI / 4;
      this.box(h.x + 1.6, y - 0.79, 0.34, 0.45, 0.03, 0xd8b040, 2.2);
      // The field where the house's own people work.
      this.patch(h.x, h.y + 3, 6.2, 2.8, 0x7a5c3a);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) this.ball(h.x - 2.7 + k * 0.67, h.y + 1.9 + r * 0.72, 0.1, 0x5a8a3a, 0.08);
    }

    // The hunt (H3): a mark daubed on a door.
    const mark = this.doorOf(dev.hunt?.mark);
    if (mark) for (const r of [0.7, -0.7]) this.box(mark.x, mark.y - 0.44, 0.09, 0.65, 0.04, 0xb01818, 0.45).rotation.z = r;

    const p = this.spot("preacher");
    if (dev.preacher && p) {
      this.cart(p.x + 0.2, p.y - 1.6, null);
      this.flag(p.x + 1.3, p.y - 1.7, 0xf0ead8, 2.4, 1.1);
    }

    const f = this.spot("fish");
    if (dev.fast && f) {
      for (const dx of [-1, 1]) {
        this.table(f.x + dx, f.y, 1.3, 0.6);
        for (let j = 0; j < 4; j++) this.put(new THREE.SphereGeometry(0.1, 6, 5).scale(0.7, 0.5, 2), 0xa8b8c0, f.x + dx - 0.42 + j * 0.28, f.y, 0.67);
      }
      // The butcher's rail, bare hooks over it.
      for (const dx of [-0.8, 0.8]) this.post(f.x + dx, f.y - 1.1, 1.3);
      this.box(f.x, f.y - 1.1, 1.7, 0.07, 0.07, 0x5a5a5a, 1.25);
      for (let k = 0; k < 4; k++) this.box(f.x - 0.6 + k * 0.4, f.y - 1.1, 0.03, 0.2, 0.03, 0x8a8a92, 1.05);
    }

    if (dev.sacred) this.sacred(dev.sacred);

    const b = this.spot("palace");
    if (dev.bishop && b) {
      this.house(b.x, b.y - 0.2, 2.9, 2.2, 2.4, 0xe0d4ba, 0x8a6a2a);
      for (const dx of [-0.9, 0.9]) this.box(b.x + dx, b.y + 0.93, 0.3, 0.8, 0.04, 0x4a5a8a, 1);
      this.box(b.x, b.y - 0.2, 0.08, 0.6, 0.08, C.gold, 3.6);
      this.box(b.x, b.y - 0.2, 0.34, 0.08, 0.08, C.gold, 3.9);
    }
    const q = this.spot("stripped");
    if (dev.stripped && q) {
      this.put(new THREE.IcosahedronGeometry(0.4, 1).scale(1, 0.16, 0.7), 0x202024, q.x, q.y, 0.05);
      this.box(q.x + 0.15, q.y + 0.1, 0.08, 0.02, 0.34, C.gold, 0.12, 0.5);
    }

    if (dev.quarter) {
      const dress = dev.quarter.treat === "persecuted" ? 0xc8b040 : 0x2a7a7a;
      for (const id of dev.quarter.homes) {
        const d = this.doorOf(id);
        if (!d) continue;
        this.box(d.x + 0.5, d.y - 0.43, 0.32, 0.75, 0.03, dress, 0.55);
        this.box(d.x + 0.5, d.y - 0.42, 0.32, 0.1, 0.03, 0xf0e8d0, 0.8);
      }
      const t = this.spot("quarter");
      if (dev.quarter.temple && t) {
        this.box(t.x, t.y, 2, 1.3, 2, 0xe0d8c0);
        this.put(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a7a8a, t.x, t.y, 1.3);
        this.cone(t.x, t.y, 0.08, 0.5, C.gold, 2.15);
        this.box(t.x, t.y + 1.01, 0.55, 0.9, 0.04, 0x2a4a5a);
      }
    }

    if (dev.knights) {
      const colour = ORDER[dev.knights.colour % ORDER.length]!;
      const k = this.spot("knights");
      if (k) this.flag(k.x + 2.7, k.y - 1, colour, 2.8, 1.6);
      const t = this.spot("ordertower");
      if (dev.knights.castle && t) {
        this.box(t.x, t.y, 1.9, 3.4, 1.9, 0x8a8478);
        for (const dx of [-0.75, 0, 0.75]) for (const dy of [-0.75, 0.75]) this.box(t.x + dx, t.y + dy, 0.42, 0.35, 0.42, 0x8a8478, 3.4);
        this.box(t.x, t.y + 0.97, 0.6, 1, 0.06, 0x3a2a1c);
        this.box(t.x, t.y + 0.98, 0.6, 1.1, 0.03, colour, 1.7);
        this.flag(t.x, t.y, colour, 5, 1.5);
      }
    }
  }

  private candle(x: number, y: number): void {
    this.cyl(x, y, 0.035, 0.2, 0xf2ead8, 0, 0.03, 5);
    this.ball(x, y, 0.045, 0xffd060, 0.24, 0xffa020);
  }

  /** The holy place out past the edge (H8). */
  private sacred(s: NonNullable<Devotion["sacred"]>): void {
    const p = this.spot("sacred");
    if (!p) return;
    if (s.kind === "stones") {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const st = this.box(p.x + Math.cos(a) * 2, p.y + Math.sin(a) * 2, 0.5, 1.4, 0.32, 0x8a8a82, s.desecrated ? -0.5 : 0, -a);
        if (s.desecrated) st.rotation.z = Math.PI / 2;
      }
      this.box(p.x, p.y, 1, 0.3, 0.7, 0x7a7a72);
    } else if (s.kind === "grove") {
      if (s.desecrated) this.stump(p.x, p.y);
      else {
        this.cyl(p.x, p.y, 0.42, 2.4, 0x4a3828, 0, 0.26, 8);
        this.ball(p.x, p.y, 1.5, 0x3f6a2e, 3.3);
        this.ball(p.x + 0.9, p.y + 0.4, 0.95, 0x4a7a36, 2.9);
        this.ball(p.x - 0.9, p.y - 0.2, 1, 0x35602a, 3);
        for (let k = 0; k < Math.min(14, s.ribbons); k++) this.box(p.x + Math.cos(k * 1.3) * 1.1, p.y + Math.sin(k * 1.3) * 1.1, 0.07, 0.55, 0.02, RIBBON[k % RIBBON.length]!, 1.5 + (k % 3) * 0.15);
      }
    } else {
      this.cyl(p.x, p.y, 1, 0.05, s.desecrated ? 0x5a4a3a : 0x5a9ab8, 0.02, 1, 16);
      for (let k = 0; k < 11; k++) this.put(new THREE.DodecahedronGeometry(0.2), 0x8a8478, p.x + Math.cos(k * 0.571) * 1.1, p.y + Math.sin(k * 0.571) * 1.1, 0.1);
      if (!s.desecrated) for (let k = 0; k < Math.min(8, s.ribbons); k++) this.cyl(p.x + Math.cos(k * 0.8) * 1.55, p.y + Math.sin(k * 0.8) * 1.55, 0.1, 0.1, k % 2 ? 0xd8c090 : 0xb84a3a, 0, 0.13);
    }
    if (s.banned && !s.desecrated) this.notice(p.x + 2.4, p.y + 1.6);
  }
}
