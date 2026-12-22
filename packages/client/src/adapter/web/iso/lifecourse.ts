/**
 * A whole life (N93) in the 2.5D view, from the frame's `locale.lifecourse`: a dark wreath on the door of a house in mourning, a white
 * ribbon on one with a newborn, a bench by the door where an old master sits watching the work they handed on, a pot over a fire at the
 * temple's almshouse, and the old tree with a bench round it where the elders sit in council. Those who sit, queue and beg there are the
 * place's own people (the server's cast).
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Life = NonNullable<Locale["lifecourse"]>;

export class IsoLifecourse extends Scenery {
  draw(life: Life | undefined, plan: readonly Building[]): void {
    if (!this.begin(life, plan) || !life) return;
    for (const id of life.wreaths) {
      const d = this.doorOf(id);
      if (!d) continue;
      this.put(new THREE.TorusGeometry(0.17, 0.055, 6, 12), 0x1e3020, d.x, d.y - 0.45, 1.1);
      this.box(d.x, d.y - 0.44, 0.07, 0.24, 0.02, 0x111114, 0.8);
    }
    for (const id of life.newborn) {
      const d = this.doorOf(id);
      if (!d) continue;
      for (const r of [0.35, -0.35]) this.box(d.x + 0.3 + r * 0.15, d.y - 0.44, 0.07, 0.32, 0.02, 0xf6f2ea, 0.85).rotation.z = r;
      this.ball(d.x + 0.3, d.y - 0.43, 0.06, 0xf6f2ea, 1.18);
    }
    for (const id of life.benches) {
      const d = this.doorOf(id);
      if (d) this.bench(d.x + 1, d.y + 0.35, 0.9);
    }
    const temple = life.almshouse ? this.doorAt("temple") : null;
    if (temple) {
      this.fire(temple.x - 1.1, temple.y + 0.9, 0.7);
      this.cyl(temple.x - 1.1, temple.y + 0.9, 0.22, 0.3, 0x2a2420, 0.35, 0.28);
      for (const s of [-1, 1]) this.post(temple.x - 1.1 + s * 0.4, temple.y + 0.9, 0.9, C.darkWood, 0.03);
      this.box(temple.x - 1.1, temple.y + 0.9, 0.85, 0.05, 0.05, C.darkWood, 0.88);
    }
    const c = this.spot("council");
    if (life.council && c) {
      this.cyl(c.x, c.y, 0.26, 2.3, 0x5a4030, 0, 0.18, 8);
      this.ball(c.x, c.y, 1.15, C.leaf, 3.1);
      this.ball(c.x + 0.7, c.y + 0.3, 0.75, 0x5a8a40, 2.8);
      this.ball(c.x - 0.7, c.y - 0.2, 0.8, 0x44702f, 2.9);
      this.put(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 10, 1, true), C.darkWood, c.x, c.y, 0.15);
      this.put(new THREE.RingGeometry(0.3, 0.72, 12).rotateX(-Math.PI / 2), C.paleWood, c.x, c.y, 0.31);
    }
  }
}
