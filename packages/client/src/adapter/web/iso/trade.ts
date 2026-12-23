/**
 * A place's market (N94) in the 2.5D view: its mill (a stone tower with four sails, or a wheel on a leat), crates and sacks stacked by the
 * market as full as its stalls are, carts by the gate coming in or going out (one on its side after a raid), planks nailed across the
 * fronts of shops that closed, and a market broken up by a bread riot.
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Trade = NonNullable<Locale["trade"]>;

export class IsoTrade extends Scenery {
  /** `mill`: the place has a mill though the market's facts give none (a work it built, a way it learned). */
  draw(t: Trade | undefined, mill: boolean, plan: readonly Building[]): void {
    if (!this.begin(t || mill ? [t ? { m: t.mill, s: Math.round(t.stalls * 4), c: t.carts, b: t.boarded, r: !!t.riot } : null, mill] : null, plan)) return;
    const m = this.spot("mill");
    const kind = t?.mill ?? (mill ? { kind: "wind", lord: false } : null);
    if (m && kind) this.mill(m.x, m.y, kind.kind, !!kind.lord);
    if (!t) return;

    // Stacked goods by the market, as many as the stalls are full; kicked over in a riot.
    const g = this.spot("goods");
    if (g) {
      const n = Math.round(t.stalls * 8);
      for (let k = 0; k < n; k++) {
        const x = g.x - 0.75 + (k % 4) * 0.52;
        const y = g.y - 0.95 + (k % 8 >= 4 ? 0.5 : 0);
        if (t.riot) (k % 2 ? this.sack(g.x - 1.6 + ((k * 37) % 10) * 0.35, g.y - 1 + ((k * 53) % 7) * 0.3) : (this.crate(g.x - 1.6 + ((k * 41) % 10) * 0.35, g.y - 1 + ((k * 29) % 7) * 0.3, 0, 0.45)));
        else if (k % 3 === 2) this.sack(x, y);
        else this.crate(x, y);
      }
    }
    const s = this.spot("stalls");
    if (t.riot && s) {
      this.box(s.x + 1.2, s.y + 1.4, 1.4, 0.55, 0.6, C.wood, 0, 0.4).rotation.z = 0.9;
      for (let k = 0; k < 7; k++) this.box(s.x - 1.5 + ((k * 47) % 12) * 0.3, s.y + 0.9 + ((k * 31) % 6) * 0.25, 0.5, 0.04, 0.12, C.paleWood, 0, k);
    }

    // Carts by the gate, one behind another; a wreck on its side.
    const c = this.spot("carts");
    const up = t.carts.filter((x) => !x.wrecked);
    if (c) up.slice(0, 3).forEach((x, k) => {
      const y = c.y - 2 + k * 2;
      this.cart(c.x - 0.4, y, x.kind === "relief" || x.good === "grain" ? 0xd8c690 : x.good === "iron" ? 0x5a5a62 : 0x9c8462);
      this.beast(c.x - 1.9, y, "horse", 1.35, 0x5a3a22, { east: x.dir === "in", who: { tip: `The carter's horse, drawing a load of ${x.good ?? "goods"}` } });
    });
    const w = this.spot("wreck");
    if (w) t.carts.filter((x) => x.wrecked).slice(0, 1).forEach(() => this.cart(w.x, w.y - 1.2, null, "over"));

    // Boarded shop fronts: planks crossed over the door.
    for (const id of t.boarded) {
      const d = this.doorOf(id);
      if (d) for (const r of [0.6, -0.6]) this.box(d.x, d.y - 0.42, 1.2, 0.14, 0.05, 0x6e5a40, 0.7).rotation.z = r;
    }
  }

  private mill(x: number, y: number, kind: string, lord: boolean): void {
    if (kind === "wind") {
      this.cyl(x, y, 1.25, 3.6, lord ? 0xc8bda8 : 0xa8946e, 0, 0.9, 10);
      this.cone(x, y, 1.1, 1.1, 0x5a3d2a, 3.6, 10);
      this.box(x, y + 1.17, 0.55, 1, 0.12, 0x3a2a1c);
      const sails = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2 + 0.3;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.5, 0.09), this.mat(C.darkWood));
        spar.position.y = 1.25;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.9, 0.03), this.mat(0xe8e0cc));
        cloth.position.set(0.28, 1.5, 0);
        spar.castShadow = cloth.castShadow = true;
        arm.add(spar, cloth);
        sails.add(arm);
      }
      const at = { gx: x, gy: y, up: 3.4 };
      sails.position.set(x - this.ctx.origin.x, this.ctx.height.at(x, y) + at.up, y - this.ctx.origin.y + 1.15);
      sails.userData = at;
      this.group.add(sails);
      return;
    }
    this.house(x - 0.6, y, 2.3, 2, 1.8, lord ? 0xc8bda8 : 0x9a8a6e, 0x6a4a34);
    this.patch(x + 1.3, y, 0.8, 3.8, C.water, 0.025);
    for (const dx of [0.8, 1.8]) this.box(x + dx, y, 0.14, 0.2, 3.8, C.stone, -0.04);
    this.put(new THREE.TorusGeometry(0.95, 0.1, 6, 16).rotateY(Math.PI / 2), C.darkWood, x + 1.3, y, 0.85);
    for (let k = 0; k < 4; k++) this.put(new THREE.BoxGeometry(0.4, 0.08, 1.9).rotateX((k * Math.PI) / 4), C.wood, x + 1.3, y, 0.85);
  }
}
