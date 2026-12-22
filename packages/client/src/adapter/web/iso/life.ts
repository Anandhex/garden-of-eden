/**
 * A world that runs itself (N82–N90) in the 2.5D view: on a feast day, bunting strung over the feast's ground and its own sign (a maypole
 * for midsummer, sheaves and a laden table for harvest, a bonfire for midwinter); red daubs on walls where gangs work; a dark banner
 * outside a place a warlord's host is bound for; a cairn where a relic lies; a founding stone in a hamlet a party founded; and the banner
 * and arms where fighters muster when a call for help went out (N81). Wanted names hang on the notice board (learning.ts).
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Life = NonNullable<Locale["life"]>;
const BUNTING = [0xc0392b, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xe8e0cc];

export class IsoLife extends Scenery {
  draw(l: Life | undefined, help: Locale["help"], plan: readonly Building[]): void {
    const call = help?.call;
    if (!this.begin(l || call ? [l ? { f: l.feast?.kind, h: l.feast?.how, g: l.gangs, wl: !!l.warlord, r: !!l.relic, fo: !!l.founder } : null, !!call] : null, plan)) return;
    const muster = this.spot("muster");
    if (call && muster) {
      // Arms stacked where the fighters gather, and the lord's banner over them.
      this.flag(muster.x + 2.2, muster.y - 1, 0x8a1a1a, 3.2, 1.6);
      for (let k = 0; k < 5; k++) this.cyl(muster.x - 2.2 + Math.cos(k * 1.26) * 0.12, muster.y - 1 + Math.sin(k * 1.26) * 0.12, 0.03, 1.5, C.paleWood, 0, 0.02, 5).rotation.set(Math.sin(k * 1.26) * -0.2, 0, Math.cos(k * 1.26) * 0.2);
      this.crate(muster.x + 1.4, muster.y - 1.1);
    }
    if (!l) return;
    const f = this.spot("feast");
    if (l.feast && l.feast.how !== "none" && f) this.feast(f.x, f.y, l.feast.kind, l.feast.how === "poor");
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

  private feast(x: number, y: number, kind: string, poor: boolean): void {
    const flags = poor ? 6 : 13;
    const len = 8.6;
    for (const dy of [-2.6, 2.6]) {
      for (const dx of [-len / 2, len / 2]) this.cyl(x + dx, y + dy, 0.08, 2.9, C.darkWood, 0, 0.06, 6);
      for (let i = 0; i < flags; i++) {
        const t = (i + 0.5) / flags;
        const m = this.put(new THREE.ConeGeometry(0.17, 0.34, 3), BUNTING[i % BUNTING.length]!, x - len / 2 + t * len, y + dy, 2.7 - Math.sin(t * Math.PI) * 0.5);
        m.rotation.x = Math.PI;
      }
    }
    if (kind === "midsummer") {
      this.cyl(x, y, 0.13, 4.4, 0xd9c9a3, 0, 0.09, 8);
      this.put(new THREE.TorusGeometry(0.5, 0.1, 6, 14).rotateX(Math.PI / 2), C.leaf, x, y, 4.1);
      this.ball(x, y, 0.2, 0xe8c040, 4.5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const from = new THREE.Vector3(Math.cos(a) * 0.45, 4.05, Math.sin(a) * 0.45);
        const to = new THREE.Vector3(Math.cos(a) * 1.5, 1, Math.sin(a) * 1.5);
        const g = new THREE.CylinderGeometry(0.03, 0.03, from.distanceTo(to), 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
        this.put(g, BUNTING[i % BUNTING.length]!, x, y, 0);
      }
    } else if (kind === "harvest") {
      this.table(x, y, 2.4, 0.8);
      for (let i = 0; i < 4; i++) this.ball(x - 0.9 + i * 0.6, y, 0.15, [0xc8702a, 0xb03a2a, 0xd8b040, 0x8a9a3a][i]!, 0.75);
      for (const dx of [-3.6, -3, 3, 3.6]) {
        this.cone(x + dx, y - 1.4, 0.34, 0.95, 0xd8b860, 0.12, 8).rotation.x = Math.PI;
        this.cyl(x + dx, y - 1.4, 0.13, 0.5, 0xc8a040, 0, 0.1);
      }
    } else {
      this.cone(x, y, 0.85, 1.2, C.darkWood, 0, 8);
      this.cone(x, y, 0.6, 1.7, 0xff7a1a, 0.4, 8, 0xd04000);
      this.cone(x, y, 0.32, 1.1, 0xffd060, 0.5, 8, 0xffa020);
    }
  }
}
