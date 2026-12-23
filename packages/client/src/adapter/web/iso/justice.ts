/**
 * Crime and justice (N100) in the 2.5D view, from the frame's `locale.justice`: smashed windows on the shops that would not pay (C2); the
 * gaol, a squat stone block with a light behind the bars for each prisoner (C3); a gold heirloom laid out on a stall far from home (C4); a
 * swindler's brightly painted cart (C6); a ransom note at a family's door, and the band's camp out past the edge with its ropes (C7); the
 * stocks or the whipping post, and a gallows on a hill (C8); the table where blood money is weighed (C9); a lantern and sacks at the back
 * doors of shops by night (C11); shutters up and the guild's banner in a strike (E11); the judge's horse at the gate, or the court's bench
 * under its canopy (G3); the outlaws' camp in the woods (G8); a gibbet by the road, a warning post on an empty one (R7). Wanted names hang
 * on the notice board (learning.ts). Guards, families, crowds, swindlers and patrols are the place's own people.
 */
import * as THREE from "three";
import { C, houseColour, Scenery, type Building, type Locale } from "./scenery";

type Justice = NonNullable<Locale["justice"]>;
const PAINT = [0xc83a2a, 0x2a6ac8, 0xe8b020, 0x2a9a4a, 0x9a2ac8, 0xe86a20];

export class IsoJustice extends Scenery {
  draw(jus: Justice | undefined, plan: readonly Building[], night: boolean): void {
    if (!this.begin(jus ? [jus, night] : null, plan) || !jus) return;
    for (const lot of jus.smashed) {
      const d = this.doorOf(lot);
      if (!d) continue;
      this.box(d.x + 0.75, d.y - 0.45, 0.5, 0.45, 0.04, 0x101010, 0.7).rotation.z = 0.15;
      for (let k = 0; k < 4; k++) this.box(d.x + 0.45 + k * 0.2, d.y + 0.15 + (k % 2) * 0.2, 0.1, 0.02, 0.08, 0xc8e0e8, 0, k);
      if (jus.gutted) this.box(d.x, d.y - 0.43, 0.8, 0.35, 0.05, C.soot, 1.3);
    }

    const g = this.spot("gaol");
    if (jus.gaol && g) {
      const y = g.y - 0.6;
      this.box(g.x, y, 3, 1.7, 1.9, 0x7e786c);
      this.box(g.x, y, 3.2, 0.2, 2.1, 0x5a554c, 1.7);
      for (const dx of [-1.35, -0.45, 0.45, 1.35]) this.box(g.x + dx, y + 0.9, 0.4, 0.25, 0.3, 0x5a554c, 1.9);
      const n = Math.max(2, Math.min(4, jus.gaol.prisoners));
      for (let k = 0; k < n; k++) {
        const wx = g.x - 0.35 + (k * 1.6) / Math.max(1, n - 1);
        const lit = k < jus.gaol.prisoners;
        this.box(wx, y + 0.95, 0.34, 0.34, 0.03, lit ? 0xffc060 : 0x1a1a1a, 0.95).material = this.mat(lit ? 0xffc060 : 0x1a1a1a, lit ? 0x905010 : 0);
        for (const dx of [-0.1, 0, 0.1]) this.box(wx + dx, y + 0.98, 0.03, 0.38, 0.03, 0x2a2a2a, 0.93);
      }
      this.box(g.x - 1, y + 0.96, 0.55, 1.05, 0.05, 0x35281c);
      if (jus.gaol.escaped) {
        this.put(new THREE.TorusGeometry(0.12, 0.03, 5, 10).rotateX(Math.PI / 2), 0x9a9aa2, g.x - 0.6, y + 1.5, 0.04);
        this.box(g.x + 0.45, y + 1.05, 0.03, 0.4, 0.03, 0x2a2a2a, 0.75).rotation.z = 0.9;
      }
    }

    const st = this.spot("heirloom");
    if (jus.stall && st) {
      this.stall(st.x, st.y, 0x5a3a6a, C.gold, 1.4);
      this.ball(st.x + 0.3, st.y + 0.12, 0.09, 0xc02040, 0.76, 0x400010);
    }

    const sw = this.spot("swindler");
    if (jus.swindler && sw) {
      const paint = PAINT[jus.swindler.paint % PAINT.length]!;
      const trim = PAINT[(jus.swindler.paint + 2) % PAINT.length]!;
      const y = sw.y - 0.7;
      this.box(sw.x, y, 1.9, 0.9, 0.95, paint, 0.42);
      this.roof(sw.x, y, 2.1, 1.25, 0.5, trim, 1.32);
      for (const dx of [-0.6, 0.6]) this.wheel(sw.x + dx, y + 0.52, 0.32, 0x5a4030);
      this.box(sw.x, y + 0.6, 1.2, 0.06, 0.3, C.paleWood, 0.75);
      for (let k = 0; k < 5; k++) this.cyl(sw.x - 0.45 + k * 0.22, y + 0.6, 0.05, 0.18, PAINT[k]!, 0.81, 0.03);
      this.flag(sw.x + 0.95, y, trim, 2.4, 0.8);
    }

    for (const id of jus.notes) {
      const d = this.doorOf(id);
      if (!d) continue;
      this.box(d.x + 0.3, d.y - 0.44, 0.28, 0.36, 0.03, 0xf6eed8, 0.8);
      this.box(d.x + 0.3, d.y - 0.42, 0.06, 0.06, 0.04, 0x8a1818, 1.05);
    }

    const cp = this.spot("captives");
    if (jus.captives > 0 && cp) {
      for (const [dx, dy] of [[-2.8, -2.2], [-0.8, -2.5], [1.4, -2.3], [3, -1], [-3, 0.6]] as const) this.pine(cp.x + dx, cp.y + dy);
      this.tent(cp.x + 1.4, cp.y - 0.8, 0x6a5a42);
      this.fire(cp.x + 0.2, cp.y + 0.8);
      // The stakes the captives are roped to.
      for (let k = 0; k < Math.min(4, jus.captives); k++) {
        this.post(cp.x - 2.2 + k * 0.5, cp.y - 0.5, 1.1);
        this.put(new THREE.TorusGeometry(0.12, 0.03, 5, 10).rotateX(Math.PI / 2), 0xb89a6a, cp.x - 2.2 + k * 0.5, cp.y - 0.5, 0.6);
      }
    }

    const p = this.spot("stocks");
    if (jus.punished && p) {
      this.box(p.x, p.y - 0.2, 1.9, 0.12, 1.1, C.wood);
      if (jus.punished.kind === "flogging") {
        this.post(p.x, p.y - 0.2, 1.9, C.darkWood, 0.1);
        for (const dx of [-0.12, 0.12]) this.put(new THREE.TorusGeometry(0.07, 0.02, 5, 8), C.iron, p.x + dx, p.y - 0.08, 1.5);
      } else {
        for (const dx of [-0.75, 0.75]) this.post(p.x + dx, p.y - 0.2, 1.15, C.darkWood, 0.08);
        this.box(p.x, p.y - 0.2, 1.5, 0.4, 0.12, 0x8a6a44, 0.7);
        for (const [dx, r] of [[-0.42, 0.06], [0, 0.11], [0.42, 0.06]] as const) this.put(new THREE.CylinderGeometry(r, r, 0.14, 10).rotateX(Math.PI / 2), C.black, p.x + dx, p.y - 0.2, 0.9);
      }
      if (jus.punished.jeers) for (let k = 0; k < 7; k++) this.ball(p.x - 0.8 + ((k * 37) % 10) * 0.17, p.y + 0.2 + (k % 3) * 0.17, 0.06, k % 2 ? 0x6a7a20 : 0x8a4a2a, 0.05);
    }
    const ga = this.spot("gallows");
    if (jus.gallows && ga) {
      this.cone(ga.x, ga.y, 2.4, 0.9, 0x6a7a4a, -0.1, 14);
      this.box(ga.x, ga.y, 1.7, 0.5, 1.2, C.wood, 0.55);
      this.box(ga.x - 0.6, ga.y, 0.16, 2.4, 0.16, C.darkWood, 1);
      this.box(ga.x, ga.y, 1.4, 0.15, 0.15, C.darkWood, 3.3);
      this.cyl(ga.x + 0.45, ga.y, 0.02, 0.6, 0xc8aa7a, 2.7);
      this.put(new THREE.TorusGeometry(0.12, 0.025, 5, 10), 0xc8aa7a, ga.x + 0.45, ga.y, 2.6);
    }

    const bl = this.spot("blood");
    if (jus.blood && bl) {
      this.table(bl.x, bl.y - 0.4, 1, 0.5);
      for (let k = 0; k < 5; k++) this.cyl(bl.x - 0.3 + k * 0.14, bl.y - 0.4, 0.05, 0.04 + (k % 3) * 0.04, C.gold, 0.62);
    }

    // C11 the back doors by night: a lantern, sacks.
    if (jus.black) for (const lot of jus.black.lots) {
      const b = this.byId.get(lot);
      if (!b) continue;
      const x = b.x + b.w / 2;
      const y = b.y - 0.35;
      this.ball(x, y, 0.09, 0xffc060, 1.2, night ? 0xc08020 : 0x402000);
      this.sack(x + 0.45, y);
      this.sack(x + 0.85, y + 0.05);
    }

    if (jus.strike) {
      for (const lot of jus.strike.lots) {
        const d = this.doorOf(lot);
        if (!d) continue;
        this.box(d.x + 0.75, d.y - 0.44, 0.75, 0.6, 0.05, 0x5a4a38, 0.65);
        this.box(d.x + 0.75, d.y - 0.41, 0.07, 0.85, 0.05, 0x3a2a1a, 0.52).rotation.z = 0.8;
      }
      const s = this.spot("strike");
      if (s) {
        this.brazier(s.x - 1.6, s.y - 0.9);
        this.flag(s.x + 1.6, s.y - 1, houseColour(jus.strike.colour), 2.8, 1.5);
      }
    }

    if (jus.court?.arriving) {
      const v = this.spot("visitors");
      if (v) {
        this.horses(v.x, v.y - 0.3, 2, 0x3a2a1a, this.mounts("court"));
        this.flag(v.x + 1.7, v.y - 0.8, 0x9a1a1a, 2.6, 1.3);
      }
    } else if (jus.court) {
      const c = this.spot("court");
      if (c) {
        const y = c.y - 1.2;
        this.box(c.x, y, 2.8, 0.25, 1.2, C.wood);
        this.box(c.x, y + 0.35, 1.9, 0.55, 0.35, 0x5a3a28, 0.25);
        this.box(c.x, y - 0.25, 0.5, 1.2, 0.12, 0x7a1a1a, 0.25);
        for (const dx of [-1.15, 1.15]) this.post(c.x + dx, y - 0.35, 2.3, C.darkWood, 0.05);
        this.box(c.x, y - 0.2, 2.6, 0.06, 0.9, 0x9a1a1a, 2.25).rotation.x = 0.15;
      }
    }

    const o = this.spot("outlaws");
    if (jus.outlaws && o) {
      for (const [dx, dy] of [[-3, -2.8], [-1.2, -3], [0.8, -2.7], [2.8, -2.4], [-3.1, -0.8], [3.1, 0], [-2.9, 1.8], [2.8, 2.2]] as const) this.pine(o.x + dx, o.y + dy, 2.6);
      this.tent(o.x - 1.2, o.y - 1, 0x4a5a3a);
      if (jus.outlaws.n > 3) this.tent(o.x + 1.3, o.y - 0.8, 0x5a5a42);
      this.fire(o.x, o.y + 0.9);
      this.crate(o.x + 1.7, o.y + 1.1);
      if (jus.outlaws.hero) this.sack(o.x + 1.2, o.y + 1.4);
    }

    if (jus.road?.gibbet) {
      const s = this.spot("gibbet");
      if (s) {
        this.post(s.x - 0.4, s.y, 2.5, C.darkWood, 0.08);
        this.box(s.x, s.y, 1, 0.13, 0.13, C.darkWood, 2.4);
        for (const up of [1.3, 1.6, 1.9]) this.put(new THREE.TorusGeometry(0.2, 0.02, 5, 10).rotateX(Math.PI / 2), C.iron, s.x + 0.35, s.y, up);
        for (let k = 0; k < 4; k++) this.box(s.x + 0.35 + Math.cos(k * 1.57) * 0.2, s.y + Math.sin(k * 1.57) * 0.2, 0.03, 0.8, 0.03, C.iron, 1.2);
      }
    }
    if (jus.road?.empty) {
      const s = this.spot("patrol");
      if (s) this.notice(s.x + 1.4, s.y - 0.6, 0x9a1818);
    }
  }
}
