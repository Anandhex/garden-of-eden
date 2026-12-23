/**
 * A world that runs itself (N82–N90) in the 2.5D view: red daubs on walls where gangs work; a dark banner outside a place a warlord's host is bound for; a cairn where a relic lies; a founding stone in a hamlet a party founded; and the banner
 * and arms where fighters muster when a call for help went out (N81). Wanted names hang on the notice board (learning.ts), and a feast's
 * trestles and bunting in raised.ts.
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Life = NonNullable<Locale["life"]>;

export class IsoLife extends Scenery {
  draw(l: Life | undefined, help: Locale["help"], plan: readonly Building[]): void {
    const call = help?.call;
    if (!this.begin(l || call ? [l ? { g: l.gangs, wl: !!l.warlord, r: !!l.relic, fo: !!l.founder } : null, !!call] : null, plan)) return;
    const muster = this.spot("muster");
    if (call && muster) {
      // Arms stacked where the fighters gather, and the lord's banner over them.
      this.flag(muster.x + 2.2, muster.y - 1, 0x8a1a1a, 3.2, 1.6);
      for (let k = 0; k < 5; k++) this.cyl(muster.x - 2.2 + Math.cos(k * 1.26) * 0.12, muster.y - 1 + Math.sin(k * 1.26) * 0.12, 0.03, 1.5, C.paleWood, 0, 0.02, 5).rotation.set(Math.sin(k * 1.26) * -0.2, 0, Math.cos(k * 1.26) * 0.2);
      this.crate(muster.x + 1.4, muster.y - 1.1);
    }
    if (!l) return;
    // Gangs at work: a red daub on the wall of a few buildings, two for each gang.
    for (let i = 0; i < Math.min(8, (l.gangs ?? 0) * 2); i++) {
      const b = this.plan[(i * 7) % this.plan.length]!;
      const d = this.door(b);
      for (const r of [0.6, -0.6]) this.box(d.x + 0.8, d.y - 0.44, 0.5, 0.1, 0.03, 0x9e1b1b, 0.85).rotation.z = r;
    }
    const w = this.spot("warlord");
    if (l.warlord && w) {
      this.flag(w.x, w.y, C.black, 4.6, 3);
      for (const [dx, dy] of [[-0.8, 0.5], [0.7, 0.6]] as const) {
        this.post(w.x + dx, w.y + dy, 1.4);
        this.ball(w.x + dx, w.y + dy, 0.16, 0xe0d8c0, 1.5);
      }
    }
    const r = this.spot("relic");
    if (l.relic && r) {
      for (let i = 0; i < 4; i++) this.put(new THREE.DodecahedronGeometry(0.5 - i * 0.09), 0x8a8a80, r.x, r.y, 0.25 + i * 0.36);
      this.put(new THREE.OctahedronGeometry(0.17), 0xffe680, r.x, r.y, 1.75, 0xc09020);
    }
    const s = this.spot("founder");
    if (l.founder && s) {
      this.box(s.x, s.y, 0.55, 1.5, 0.35, C.stone, 0, 0.2);
      this.box(s.x, s.y, 1.1, 0.12, 0.8, C.darkStone, 0, 0.2);
    }
  }
}
