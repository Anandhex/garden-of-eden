/**
 * Politics and war (N101) in the 2.5D view, from the frame's `locale.statecraft`: a black pall at the hall door after a sudden death (G6);
 * the old stone where the elders stand by custom, and the crown's notice, torn down when a law was forced (G7); envoys' and retainers'
 * horses tied by the road with their colours, and a carpet laid for a reception (G10, G12); a candidate's box and the households' colours
 * (G11); a barn's burned timbers (G12); the royal court under its canopy, or the ruler's horses on the way (G13); the moot tree (G15); the
 * siege camp out past the edge with its engine and mine shafts, the breach, the empty granary (W1); a free company's camp (W4); burned
 * fields and refugees' carts (W5); the tourney's lists and pavilions (W6); rebuilding (W8); a chain gang's stones (W11). The shut gate and
 * two loyalties' flags are the gate's (defences.ts), the memorial and the crier's steps learning.ts's. Elders, crowds, guards, knights and
 * gangs are the place's own people.
 */
import * as THREE from "three";
import { C, houseColour, Scenery, type Building, type Locale } from "./scenery";

type Statecraft = NonNullable<Locale["statecraft"]>;

export class IsoStatecraft extends Scenery {
  draw(sc: Statecraft | undefined, plan: readonly Building[], night: boolean): void {
    if (!this.begin(sc ? [sc, night] : null, plan) || !sc) return;
    const hall = this.doorAt("hall", "manor", "keep", "palace");
    if (sc.whispers?.death && hall) {
      this.box(hall.x, hall.y - 0.44, 0.95, 0.16, 0.05, 0x0e0e0e, 1.25);
      for (const dx of [-0.42, 0.42]) this.box(hall.x + dx, hall.y - 0.43, 0.14, 0.95, 0.05, 0x0e0e0e, 0.35);
    }

    const cu = this.spot("custom");
    if (sc.custom && cu) {
      this.box(cu.x + 0.1, cu.y, 0.7, 1.15, 0.4, 0x7a7a6a, 0, 0.15);
      this.box(cu.x + 0.1, cu.y + 0.21, 0.3, 0.05, 0.02, 0x4a4a40, 0.75, 0.15);
      this.notice(cu.x + 1.5, cu.y - 0.4, C.paper, sc.custom.defied);
    }

    // Riders come in: their horses at a rail by the road, their colours planted by them.
    const ri = this.spot("riders");
    if (ri) {
      const flags = [...(sc.envoys?.riding ?? []).map((e) => houseColour(e.colour)), ...(sc.retainers ? [houseColour(sc.retainers.colour)] : [])];
      const royal = sc.procession && !sc.procession.court;
      const n = Math.min(4, flags.length + (sc.retainers ? 2 : 0) + (royal ? 3 : 0));
      if (n > 0) this.horses(ri.x, ri.y, n, royal ? 0xe8e0d0 : 0x5a4a3a, royal ? "A horse of the royal party" : "A rider's horse");
      flags.slice(0, 3).forEach((c, k) => this.flag(ri.x - 2.4 + k * 0.7, ri.y + 1, c, 2.6, 1.3));
      if (royal) this.flag(ri.x + 2.6, ri.y + 0.8, houseColour(sc.procession!.colour), 3.2, 1.8);
    }
    if (sc.envoys?.received && hall) {
      this.patch(hall.x, hall.y + 1.6, 0.9, 2.2, 0x9a1a2a, 0.03);
      this.flag(hall.x - 0.9, hall.y + 0.7, houseColour(sc.envoys.received.colour), 2.4, 1.1);
      this.flag(hall.x + 0.8, hall.y + 0.7, 0xc8a020, 2.4, 1.1);
    }

    const sp = this.spot("speech");
    if (sc.speech && sp) {
      this.crate(sp.x - 0.5, sp.y - 1.4, 0, 0.6);
      this.crate(sp.x + 0.2, sp.y - 1.5, 0, 0.6);
      this.flag(sp.x + 1, sp.y - 1.4, houseColour(sc.speech.colour), 2.6, 1.4);
    }
    for (const h of sc.colours) {
      const d = this.doorOf(h.lot);
      if (d) this.box(d.x + 0.5, d.y - 0.44, 0.32, 0.6, 0.03, houseColour(h.colour), 0.95);
    }
    for (const lot of sc.burned) {
      const b = this.byId.get(lot);
      if (!b) continue;
      const x = b.x + b.w + 0.35;
      const y = b.y + b.h / 2;
      this.patch(x, y, 0.8, 1.6, C.soot, 0.022);
      for (const [dy, r] of [[-0.6, 0.3], [0, -0.2], [0.6, 0.35]] as const) this.box(x, y + dy, 0.11, 1.1, 0.11, 0x2a2420).rotation.z = r;
      this.smoke(x, y, 3, 1.2);
    }

    const ro = this.spot("royal");
    if (sc.procession?.court && ro) {
      const c = houseColour(sc.procession.colour);
      const y = ro.y - 1.1;
      this.box(ro.x, y, 3.2, 0.3, 1.4, 0x7a5a3a);
      this.patch(ro.x, ro.y + 0.3, 1, 1.6, c, 0.03);
      this.box(ro.x, y, 0.7, 0.5, 0.55, C.gold, 0.3);
      this.box(ro.x, y - 0.25, 0.7, 1.3, 0.12, C.gold, 0.3);
      for (const dx of [-1.4, 1.4]) for (const dy of [-0.55, 0.55]) this.post(ro.x + dx, y + dy, 2.4, C.gold, 0.04);
      this.box(ro.x, y, 3.1, 0.07, 1.4, c, 2.4);
      this.box(ro.x, y + 0.68, 3.1, 0.28, 0.04, C.gold, 2.15);
      for (const dx of [-2.3, 2.3]) this.flag(ro.x + dx, y, c, 3, 1.5);
    }

    const mo = this.spot("moot");
    if (sc.moot && mo) {
      this.cyl(mo.x, mo.y, 0.45, 2.6, 0x5a4030, 0, 0.3, 9);
      this.ball(mo.x, mo.y, 1.6, 0x3f6a2e, 3.7);
      this.ball(mo.x + 1.1, mo.y + 0.4, 1, 0x4a7a36, 3.2);
      this.ball(mo.x - 1.1, mo.y - 0.3, 1.1, 0x35602a, 3.3);
      for (let k = 0; k < 9; k++) this.put(new THREE.DodecahedronGeometry(0.2), C.stone, mo.x + Math.cos(k * 0.7) * 2.7, mo.y + Math.sin(k * 0.7) * 2.7, 0.1);
    }

    if (sc.siege) this.siege(sc.siege, night);
    const cp = this.spot("siege");
    if (sc.camp && cp) {
      const c = houseColour(sc.camp.colour);
      // The army's camp (N110): a row of tents for its men, the captain's in its colours, a pot on the fire.
      if (!sc.siege) {
        const n = Math.min(8, Math.max(3, Math.ceil(sc.camp.men / 12)));
        for (let k = 0; k < n; k++) this.tent(cp.x - 4.2 + (k % 4) * 2.7, cp.y - 2.4 + Math.floor(k / 4) * 4.6, k === 1 ? c : 0x9a8a68);
        this.fire(cp.x, cp.y, 1.2);
        if (this.alight) this.smoke(cp.x, cp.y, 3, 0.9);
        if (night) this.fire(cp.x + 3.4, cp.y + 0.4);
      }
      this.flag(cp.x - 1.4, cp.y - 3.4, c, 3.6, 2);
    }
    const bt = this.spot("battle");
    if (sc.fought && bt) {
      // Trodden mud, broken shafts and split shields where the lines stood.
      for (let k = 0; k < 14; k++) {
        const r = 0.35 + ((k * 29) % 10) / 16;
        this.cyl(bt.x - 4.6 + ((k * 61) % 92) / 10, bt.y - 3 + ((k * 43) % 60) / 10, r, 0.012, k % 3 ? 0x6b5238 : 0x7a6044, 0.006, r, 9);
      }
      for (let k = 0; k < Math.min(16, 5 + sc.fought); k++) {
        const x = bt.x - 5 + ((k * 37) % 100) / 10;
        const y = bt.y - 3.4 + ((k * 53) % 68) / 10;
        if (k % 3 === 0) this.cyl(x, y, 0.3, 0.05, k % 2 ? 0x7a2f2f : 0x3f5478, 0.03, 0.3, 10);
        else this.box(x, y, 0.05, k % 3 === 1 ? 1 : 0.6, 0.05, C.wood, 0.1).rotation.z = k % 2 ? 0.7 : -1.35;
      }
    }

    const co = this.spot("company");
    if (sc.company && co) {
      const c = houseColour(sc.company.colour);
      const n = Math.min(4, Math.max(2, Math.ceil(sc.company.men / 8)));
      for (let k = 0; k < n; k++) this.tent(co.x - 2.4 + k * 1.6, co.y - 1.2, k === 1 ? c : 0x8a7a5a, 0.85);
      this.flag(co.x + 2.8, co.y + 0.4, c, 3.4, 1.9);
      this.fire(co.x, co.y + 1.1);
      if (sc.company.plunder) for (let k = 0; k < 4; k++) (k % 2 ? this.sack(co.x - 2 + k * 0.4, co.y + 1.3) : this.crate(co.x - 2 + k * 0.4, co.y + 1.3));
    }

    const bu = this.spot("burned");
    if (sc.scorched && bu) for (let k = 0; k < 3; k++) {
      const x = bu.x - 3.2 + k * 3.2;
      this.patch(x, bu.y, 2.9, 3, C.soot, 0.02);
      for (let r = 0; r < 8; r++) this.cone(x - 1.1 + (r % 4) * 0.7, bu.y - 0.8 + Math.floor(r / 4) * 1.4, 0.05, 0.25, 0x3a3028, 0, 4);
      if (k !== 1) this.smoke(x, bu.y, 2, 0.6);
    }
    const ca = this.spot("gatecamp");
    if (sc.refugees && ca) for (let k = 0; k < Math.min(3, Math.ceil(sc.refugees / 5)); k++) this.handcart(ca.x - 2.4 + k * 2.4, ca.y + 1.7);

    const to = this.spot("tourney");
    if (to && (sc.tourney || sc.knights)) {
      // The lists: a long barrier the riders pass on either side of, and the ring they ride at.
      this.fence(to.x - 3.6, to.y + 0.1, to.x + 3.6, to.y + 0.1);
      this.post(to.x + 3.9, to.y + 1.2, 2, C.darkWood, 0.06);
      this.box(to.x + 3.5, to.y + 1.2, 0.9, 0.08, 0.08, C.darkWood, 1.9);
      this.put(new THREE.TorusGeometry(0.16, 0.03, 6, 12), C.gold, to.x + 3.15, to.y + 1.2, 1.7);
      if (sc.tourney) for (let k = 0; k < 3; k++) this.pavilion(to.x - 2.8 + k * 2.6, to.y - 1.6, k % 2 ? 0xf0e8d8 : houseColour(k), k % 2 ? houseColour(k) : 0xf0e8d8);
    }

    const rb = this.spot("ruins");
    if (sc.rebuild && rb) {
      const y = rb.y - 0.8;
      for (const dx of [-1.4, 1.4]) this.box(rb.x + dx, y, 0.2, 1.3, 1.4, C.rawWood);
      this.box(rb.x, y - 0.6, 2.8, 1.1, 0.2, C.rawWood);
      this.scaffold(rb.x, y, 2.8, 1.4, 1.6);
      for (let k = 0; k < 3; k++) this.box(rb.x + 2.4, y + 0.6, 1.1, 0.13, 0.5 - k * 0.12, C.paleWood, k * 0.13);
    }

    const ga = this.spot("gang");
    if (sc.gang && ga) {
      for (let k = 0; k < 7; k++) this.put(new THREE.DodecahedronGeometry(0.2 + (k % 3) * 0.08), C.stone, ga.x - 2.8 + k * 0.85, ga.y - 0.9 + (k % 2) * 0.2, 0.15);
      this.box(ga.x - 0.4, ga.y + 0.45, 5, 0.03, 0.05, C.iron);
      if (night) this.fire(ga.x + 2.8, ga.y - 0.9);
    }
  }

  /** The siege camp (W1): tents, a trebuchet, the mouths of the mines, the breach, the empty granary. */
  private siege(si: NonNullable<Statecraft["siege"]>, night: boolean): void {
    const s = this.spot("siege");
    if (s) {
      for (let k = 0; k < 6; k++) this.tent(s.x + 1 + (k % 3) * 1.9, s.y - 2.2 + Math.floor(k / 3) * 3.6, k === 1 ? 0x8a2a2a : 0x9a8a68);
      this.fire(s.x + 1.9, s.y - 0.2, 1.2);
      if (this.alight) this.smoke(s.x + 1.9, s.y - 0.2, 3, 0.9);
      if (night) this.fire(s.x + 4.5, s.y - 0.2);
      // A trebuchet: a braced frame, its long arm and the weight.
      const x = s.x - 2.6;
      const y = s.y + 1.4;
      for (const dy of [-0.5, 0.5]) for (const r of [0.35, -0.35]) this.box(x, y + dy, 0.13, 2, 0.13, C.darkWood).rotation.z = r;
      this.box(x, y, 2, 0.14, 1.2, C.wood, 0);
      this.box(x, y, 0.12, 3.6, 0.12, C.paleWood, 0.6).rotation.z = 0.75;
      this.box(x + 1.05, y, 0.6, 0.6, 0.7, C.iron, 0.8);
      for (let k = 0; k < 4; k++) this.ball(x - 0.9 + k * 0.35, y + 1.2, 0.17, C.stone, 0.15);
      // The mines dug toward the wall.
      for (let k = 0; k < Math.min(4, Math.ceil(si.mines * 4)); k++) {
        this.cyl(s.x - 4.6, s.y - 2.8 + k * 1.3, 0.42, 0.04, 0x14100c, 0.01, 0.42, 10);
        this.cone(s.x - 3.9, s.y - 2.8 + k * 1.3, 0.35, 0.35, C.earth, 0, 7);
      }
    }
    const ring = this.ctx.core.frame.stage!.ring.filter((r) => r.side === "e").sort((a, b) => Math.abs(b.y1 - b.y0) - Math.abs(a.y1 - a.y0))[0];
    if (si.breach && ring) for (let k = 0; k < 9; k++) this.put(new THREE.DodecahedronGeometry(0.24 + (k % 3) * 0.08), 0x8a8478, ring.x0 + 0.5 + ((k * 37) % 10) * 0.17, (ring.y0 + ring.y1) / 2 + ((k * 53) % 10) * 0.24 - 0.7, 0.15);
    const g = this.spot("granary");
    if (si.starving && g) {
      this.cyl(g.x, g.y - 0.3, 0.95, 1.2, 0x9a8258, 0.2, 0.95, 12);
      this.cone(g.x, g.y - 0.3, 1.2, 0.8, C.thatch, 1.4, 12);
      this.box(g.x, g.y + 0.62, 0.55, 0.8, 0.08, 0x14100c, 0.25);
      this.box(g.x + 0.55, g.y + 0.75, 0.5, 0.8, 0.05, C.wood, 0.05, -0.9);
    }
  }
}
