/**
 * Land, money and class (N97) in the 2.5D view, in simple shapes from the frame's `locale.estates`: a collector with a ledger at the doors
 * rent is gathered from, a tax collector with two guards (spears) at others (a red-capped one where the taxes are farmed), bailiffs carrying
 * a chest out of a debtor's house, a family with a laden handcart on the road out of the place, hedges and fences on the edge where the
 * commons were enclosed, a guard at the moneylender's door, a counting house's sign of scales in a city (dark when the bank has fallen), a
 * clerk with a ledger, snares in the woods and a hunting party with a banner, a family sign over a shop door, a line of mourners in guild
 * colours, a crier on a box in the square for a scandal, the royal arms over the salt (or other chartered) house, and men with staves in a
 * tax revolt. Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Estates = NonNullable<NonNullable<Frame["map"]["locale"]>["estates"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number) => new THREE.MeshLambertMaterial({ color });

export class IsoEstates {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(est: Estates | undefined, buildings: readonly Building[]): void {
    const key = JSON.stringify([est ?? null, buildings.length, this.ctx.origin]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!est || buildings.length === 0) return;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number) => {
      const m = new THREE.Mesh(g, mat(color));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    /** A standing figure: body and head. */
    const figure = (x: number, y: number, coat: number, small = false) => {
      const h = small ? 0.55 : 0.9;
      put(new THREE.CylinderGeometry(0.11, 0.16, h, 6), coat, x, y, h / 2);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, x, y, h + 0.1);
    };
    const spear = (x: number, y: number) => put(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), 0x6a5a48, x + 0.15, y, 0.75);
    const ledger = (x: number, y: number) => put(new THREE.BoxGeometry(0.22, 0.04, 0.16), 0x5a2a1a, x + 0.14, y, 0.62);
    // Rent collectors: a man in brown with a ledger.
    for (const id of est.rent) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      figure(d.x + 0.4, d.y + 0.5, 0x6a5030);
      ledger(d.x + 0.4, d.y + 0.5);
    }
    // Tax collectors and their two guards.
    for (const id of est.tax.slice(0, 3)) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      figure(d.x - 0.3, d.y + 0.6, est.farmed ? 0x8a2020 : 0x30406a);
      ledger(d.x - 0.3, d.y + 0.6);
      for (const dx of [-0.8, 0.2]) {
        figure(d.x + dx, d.y + 1.1, 0x505050);
        spear(d.x + dx, d.y + 1.1);
      }
    }
    // Bailiffs carrying a chest out between them.
    for (const id of est.bailiff) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      figure(d.x - 0.35, d.y + 0.8, 0x3a3a30);
      figure(d.x + 0.35, d.y + 0.8, 0x3a3a30);
      put(new THREE.BoxGeometry(0.55, 0.3, 0.3), 0x7a5028, d.x, d.y + 0.8, 0.55);
    }
    // The edge of the place, for the road out, the fences and the woods.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // Evicted families on the road: two grown, a child and a handcart piled high.
    est.evicted.slice(0, 3).forEach((_, k) => {
      const x = x1 + 2 + k * 2.2, y = cy + 1;
      figure(x, y, 0x5a5040);
      figure(x + 0.4, y + 0.2, 0x6a4a40);
      figure(x + 0.75, y + 0.1, 0x6a6050, true);
      put(new THREE.BoxGeometry(0.8, 0.3, 0.5), 0x7a5a3a, x - 0.8, y, 0.35);
      put(new THREE.BoxGeometry(0.6, 0.35, 0.4), 0x9a8a6a, x - 0.8, y, 0.65);
      for (const dz of [-0.28, 0.28]) put(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), 0x4a3a2a, x - 0.8, y + dz, 0.2).rotation.x = Math.PI / 2;
    });
    // Enclosed land: a hedge and a post-and-rail fence along the far edge, longer the more is enclosed.
    if (est.enclosed > 0) {
      const len = Math.min(x1 - x0 + 6, 4 + est.enclosed * 3);
      const y = y0 - 3;
      put(new THREE.BoxGeometry(len, 0.7, 0.45), 0x2f5a26, x0 + len / 2, y, 0.35);
      for (let k = 0; k <= len; k += 1.5) put(new THREE.BoxGeometry(0.08, 0.7, 0.08), 0x6a5030, x0 + k, y + 1, 0.35);
      for (const h of [0.3, 0.6]) put(new THREE.BoxGeometry(len, 0.05, 0.05), 0x7a6040, x0 + len / 2, y + 1, h);
    }
    // A guard at the moneylender's door.
    if (est.lender !== undefined) {
      const b = byId.get(est.lender);
      if (b) {
        const d = door(b);
        figure(d.x + 0.6, d.y + 0.3, 0x404048);
        spear(d.x + 0.6, d.y + 0.3);
      }
    }
    // The counting house: scales on a post by the market (or the middle), dark when the bank has fallen.
    if (est.counting) {
      const m = buildings.find((b) => b.kind === "market") ?? buildings.find((b) => b.kind === "hall");
      const d = m ? door(m) : { x: cx, y: cy };
      put(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5), 0x5a4030, d.x - 1.2, d.y, 0.8);
      put(new THREE.BoxGeometry(0.8, 0.04, 0.04), est.counting.fallen ? 0x333333 : 0xc8a040, d.x - 1.2, d.y, 1.6);
      for (const dx of [-0.35, 0.35]) put(new THREE.CylinderGeometry(0.14, 0.1, 0.05, 8), est.counting.fallen ? 0x333333 : 0xc8a040, d.x - 1.2 + dx, d.y, 1.35);
    }
    // A census clerk with his ledger, near the middle.
    if (est.clerk) {
      figure(cx - 2, cy + 1.5, 0x2a2a3a);
      ledger(cx - 2, cy + 1.5);
    }
    // Snares at the edge of the woods; the lord's hunting party with a banner.
    for (let k = 0; k < est.snares; k++) put(new THREE.TorusGeometry(0.12, 0.02, 4, 8), 0x8a7a5a, x0 - 3 - (k % 3), y1 + 1 + Math.floor(k / 3), 0.05).rotation.x = Math.PI / 2;
    if (est.hunt) {
      const x = x0 - 4, y = cy;
      for (let k = 0; k < 3; k++) {
        put(new THREE.BoxGeometry(0.35, 0.5, 0.9), 0x5a3a20, x + k * 1.1, y, 0.55);
        figure(x + k * 1.1, y, 0x2a4a2a, true);
      }
      put(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 4), 0x5a4030, x - 0.6, y, 0.9);
      put(new THREE.BoxGeometry(0.02, 0.4, 0.5), 0x8a1a1a, x - 0.6, y + 0.25, 1.6);
    }
    // Family signs over shop doors.
    for (const id of est.signs) {
      const b = byId.get(id);
      if (!b) continue;
      const d = door(b);
      put(new THREE.BoxGeometry(0.6, 0.3, 0.04), 0x8a6a2a, d.x, d.y - 0.45, 1.6);
    }
    // A guild funeral: a short line in the guild's colours behind a bier.
    if (est.funeral) {
      put(new THREE.BoxGeometry(1, 0.15, 0.4), 0x2a2018, cx + 3, cy - 2, 0.75);
      for (let k = 0; k < 4; k++) figure(cx + 4.2 + k * 0.5, cy - 2, 0x2a5a8a);
    }
    // A crier on a box in the square.
    if (est.scandal) {
      put(new THREE.BoxGeometry(0.5, 0.35, 0.5), 0x6a5030, cx, cy - 1, 0.18);
      put(new THREE.CylinderGeometry(0.11, 0.16, 0.9, 6), 0xa03030, cx, cy - 1, 0.8);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, cx, cy - 1, 1.35);
    }
    // The royal arms over the chartered house (the market, or the biggest stall).
    if (est.charter) {
      const m = buildings.find((b) => b.kind === "market") ?? buildings[0]!;
      const d = door(m);
      put(new THREE.BoxGeometry(0.5, 0.6, 0.06), 0xb02020, d.x + 0.5, d.y - 0.45, 1.9);
      put(new THREE.BoxGeometry(0.22, 0.22, 0.07), 0xe0c040, d.x + 0.5, d.y - 0.45, 1.95);
    }
    // A tax revolt: men with staves in the square.
    if (est.revolt) {
      for (let k = 0; k < 6; k++) {
        const x = cx + 1 + (k % 3) * 0.6, y = cy + 1 + Math.floor(k / 3) * 0.6;
        figure(x, y, 0x6a5a40);
        put(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 4), 0x7a6040, x + 0.15, y, 0.9);
      }
    }
  }
}
