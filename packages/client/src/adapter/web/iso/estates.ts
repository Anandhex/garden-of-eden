/**
 * Land, money and class (N97) in the 2.5D view, from the frame's `locale.estates`: the goods bailiffs carry out of a debtor's house, the
 * laden handcarts of families put out on the road, the hedge and fence where the commons were enclosed, a counting house's scales in a
 * city (dark when the bank has fallen), snares in the woods, a hunt's hounds and pennon, a family sign over a shop door, the bier of a
 * guild funeral, the royal arms over the chartered house, and the overturned tax chest of a revolt. The collectors, guards, clerks,
 * mourners and rebels are the place's own people.
 */
import { whose } from "./beasts";
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Estates = NonNullable<Locale["estates"]>;

export class IsoEstates extends Scenery {
  draw(est: Estates | undefined, plan: readonly Building[]): void {
    if (!this.begin(est, plan) || !est) return;
    for (const id of est.bailiff) {
      const d = this.doorOf(id);
      if (!d) continue;
      this.box(d.x + 1.3, d.y + 0.7, 0.6, 0.35, 0.35, 0x7a5028);
      this.table(d.x + 1.4, d.y + 1.3, 0.7, 0.4);
      this.put(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 8).rotateX(Math.PI / 2), 0xb8a888, d.x + 0.8, d.y + 1.2, 0.15);
    }
    const road = this.spot("convoy");
    if (road) est.evicted.slice(0, 3).forEach((_, k) => this.handcart(road.x - 2.5 + k * 3, road.y));
    const e = this.spot("enclosed");
    if (est.enclosed > 0 && e) {
      const len = Math.min(e.w - 0.6, 4 + est.enclosed * 2);
      for (let k = 0; k < len; k += 0.8) this.box(e.x - len / 2 + k + 0.4, e.y - 0.7, 0.85, 0.75 + ((k * 7) % 3) * 0.06, 0.55, k % 1.6 ? 0x34602a : 0x2f5a26);
      this.fence(e.x - len / 2, e.y + 0.4, e.x + len / 2, e.y + 0.4);
    }
    const c = this.spot("counting");
    if (est.counting && c) {
      const gold = est.counting.fallen ? 0x3a3a3a : C.gold;
      this.table(c.x, c.y - 0.2, 1.2, 0.6);
      this.cyl(c.x, c.y - 0.2, 0.04, 0.7, gold, 0.62);
      this.box(c.x, c.y - 0.2, 0.7, 0.04, 0.04, gold, 1.3);
      for (const dx of [-0.32, 0.32]) this.cyl(c.x + dx, c.y - 0.2, 0.1, 0.05, gold, 1.02, 0.15);
      if (!est.counting.fallen) for (let k = 0; k < 3; k++) this.cyl(c.x - 0.45 + k * 0.12, c.y, 0.05, 0.05 + k * 0.03, C.gold, 0.62);
    }
    const s = this.spot("snares");
    if (s) for (let k = 0; k < Math.min(6, est.snares); k++) {
      const x = s.x - 1.2 + (k % 3) * 1.2;
      const y = s.y - 0.6 + Math.floor(k / 3) * 1.2;
      this.post(x, y, 0.35, C.darkWood, 0.03);
      this.put(new THREE.TorusGeometry(0.15, 0.02, 4, 10), 0x9a8a62, x + 0.18, y, 0.17);
    }
    const h = this.spot("hunt");
    if (est.hunt && h) ([[-1, 1.1], [0.4, 1.3], [1.4, 0.9]] as const).forEach(([dx, dy], k) => this.beast(h.x + dx, h.y + dy, "wolf", 0.6, 0xb89a70, { tintAll: true, ...whose(this.mounts("hunt")[k]) }));
    for (const id of est.signs) {
      const d = this.doorOf(id);
      if (d) this.box(d.x, d.y - 0.44, 0.65, 0.32, 0.05, 0x9a7a32, 1.45);
    }
    const f = this.spot("funeral");
    if (est.funeral && f) {
      for (const dx of [-0.45, 0.45]) this.box(f.x + dx, f.y, 0.08, 0.5, 0.45, C.darkWood);
      this.box(f.x, f.y, 1.4, 0.34, 0.5, 0x2a2018, 0.5);
      this.box(f.x, f.y, 0.55, 0.36, 0.54, 0x5a1a3a, 0.5);
    }
    if (est.charter) {
      const d = this.doorAt("market", "hall") ?? this.door(this.plan[0]!);
      this.box(d.x + 0.6, d.y - 0.43, 0.5, 0.6, 0.06, 0xb02020, 1.4);
      this.box(d.x + 0.6, d.y - 0.42, 0.22, 0.22, 0.08, 0xe0c040, 1.6);
    }
    const m = this.spot("muster");
    if (est.revolt && m) {
      this.box(m.x - 1.8, m.y - 1, 0.7, 0.35, 0.4, 0x7a5028, 0.1).rotation.z = 1.1;
      for (let k = 0; k < 6; k++) this.box(m.x - 1.3 + ((k * 37) % 10) * 0.13, m.y - 0.9 + (k % 3) * 0.14, 0.24, 0.02, 0.18, C.paper, 0, k);
      this.flag(m.x + 2, m.y - 1, 0x7a6a4a, 2.4, 1.4);
    }
  }
}
