/**
 * Land and animals (N102) in the 2.5D view, from the frame's `locale.husbandry`: cattle in the fields, dead ones and a fire of burning
 * carcasses for a murrain, rats at the stores, a blighted field (X1); an ox at the plough for each household that keeps one, horses in a
 * railed paddock, a dog at the gate of its home, a cat on the step (X2); a clearing with stumps and new fields, scrub and young birches on
 * abandoned ones, a flood over the low field (X3); fallow strips with grazing sheep, none when the land is forced (X4); snow lying in
 * white patches in a cold decade's late spring (X6); tracks round the traps, eyes in the dark for a bold band (X7); the mine head with a
 * cart and spoil, a boom's tents, or its mouth boarded up (X8); wolves at the village edge in the snow (X9); a snowy hill to sled on (X10);
 * a lantern at the inn by night (X11); young trees in rows growing into an orchard, vines on stakes, a hedge, black stumps where one
 * burned (X12). The gates shut at dusk are defences.ts's; the bathers' water is learning.ts's; the people are the place's own.
 */
import * as THREE from "three";
import { roam } from "./beasts";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Husbandry = NonNullable<Locale["husbandry"]>;
const HIDE = [0x8a5a34, 0xe0d8c8, 0x3a2e26, 0xa87048];
const HORSE = [0x6a4428, 0x2e2620, 0x9a7650, 0xb8b0a0];
const SNOW = 0xf0f2f6;

export class IsoHusbandry extends Scenery {
  draw(hu: Husbandry | undefined, plan: readonly Building[], night: boolean, winter: boolean): void {
    if (!this.begin(hu ? [hu, night, winter] : null, plan) || !hu) return;
    // ---- X1 cattle, a murrain's dead, rats, blight ----
    const he = this.spot("herd");
    // Every beast drawn is one the place keeps: its id and its owner come with it.
    const beasts = hu.beasts ?? [];
    const of = (kind: string) => beasts.filter((b) => b.kind === kind && !b.dead);
    const dead = beasts.filter((b) => b.dead);
    if (he) {
      of("cow").slice(0, 8).forEach((b, k) => this.beast(he.x - 2.8 + (k % 4) * 1.8 + (k > 3 ? 0.6 : 0), he.y - 1.4 + Math.floor(k / 4) * 1.4, "ox", b.young ? 0.95 : 1.4, HIDE[b.coat ?? 0]!, { who: b, east: k % 3 !== 0, ...(night ? {} : { roams: roam(k + 1, 0.9) }) }));
      // The dead lie by the pit until they are burned: lit at dusk, ashes by day, and only ashes once the last are gone.
      dead.forEach((b, k) => this.beast(he.x - 2.8 + k * 1.6, he.y + 2, "ox", b.young ? 1 : 1.5, HIDE[b.coat ?? 0]!, { dead: true, who: b, east: k % 2 === 0 }));
      if (hu.pest?.kind === "murrain" && hu.pest.dead > 0) {
        const lit = hu.pest.burning && night;
        this.fire(he.x + 3.2, he.y + 1.8, 1.8, lit);
        if (lit) this.smoke(he.x + 3.2, he.y + 1.8, 4, 1.3);
      }
    }
    const go = this.spot("goods");
    if (hu.pest?.kind === "rats" && go) for (let k = 0; k < 7; k++) this.vermin(go.x - 1.3 + ((k * 37) % 10) * 0.28, go.y - 0.3 + ((k * 23) % 7) * 0.2, k, 0x3a3430);
    const cr = this.spot("crop");
    if (cr && (hu.flooded || hu.pest?.kind === "blight" || hu.pest?.kind === "locusts")) {
      const bad = hu.pest?.kind === "locusts" ? 0x9a9048 : hu.pest?.kind === "blight" ? 0x5a4a2a : 0x8a9a4a;
      this.patch(cr.x, cr.y, 6.6, 3.6, C.earth);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 11; k++) if ((k * 7 + r * 3) % 5 || hu.flooded) this.cone(cr.x - 3 + k * 0.6, cr.y - 1.4 + r * 0.7, 0.09, 0.4, bad, 0, 4);
      if (hu.flooded) this.patch(cr.x, cr.y + 0.3, 6.6, 2.8, 0x5a7a92, 0.16);
      if (hu.pest?.kind === "locusts") for (let k = 0; k < 24; k++) this.ball(cr.x - 2.8 + ((k * 37) % 20) * 0.28, cr.y - 1.4 + ((k * 53) % 10) * 0.3, 0.045, 0x7a7a2a, 0.6 + (k % 5) * 0.28);
    }

    // ---- X2 household beasts ----
    const pl = this.spot("plough");
    const oxen = of("ox");
    if (pl && oxen.length > 0) {
      this.patch(pl.x, pl.y, 7.6, 2.4, 0x7a5a38);
      for (let r = 0; r < 4; r++) this.box(pl.x, pl.y - 0.9 + r * 0.6, 7.4, 0.07, 0.16, 0x5e4228);
      oxen.slice(0, 2).forEach((b, k) => {
        const x = pl.x - 1.6 + k * 4;
        this.beast(x, pl.y, "ox", 1.5, 0x8a5a34, { who: b });
        this.box(x - 1.1, pl.y, 1, 0.08, 0.08, C.wood, 0.35).rotation.z = 0.2;
        this.cone(x - 1.6, pl.y, 0.12, 0.4, C.iron, 0, 4).rotation.x = Math.PI;
      });
    }
    const pa = this.spot("paddock");
    const horses = of("horse");
    if (horses.length > 0 && pa) {
      const [x, y] = [2.6, 2];
      this.fence(pa.x - x, pa.y - y, pa.x + x, pa.y - y);
      this.fence(pa.x + x, pa.y - y, pa.x + x, pa.y + y);
      this.fence(pa.x - x, pa.y - y, pa.x - x, pa.y + y);
      this.fence(pa.x - x, pa.y + y, pa.x + x, pa.y + y);
      horses.slice(0, 6).forEach((b, k) => this.beast(pa.x - 1.6 + (k % 3) * 1.5, pa.y - 0.7 + Math.floor(k / 3) * 1.5, "horse", b.young ? 0.95 : 1.4, HORSE[k % HORSE.length]!, { who: b, east: k % 2 === 0, ...(night ? {} : { roams: roam(k + 21, 0.6, 0.6, 5) }) }));
    }
    for (const b of of("dog")) {
      const lot = b.lot;
      const d = this.doorOf(lot);
      if (d) this.beast(d.x + 0.9, d.y + 0.8, "wolf", 0.6, 0xa8845c, { who: b, tintAll: true, roams: roam(lot + 41, night ? 0.3 : 1.3, 1.1, night ? 14 : 4) });
    }
    for (const b of of("cat")) {
      const d = this.doorOf(b.lot);
      if (!d) continue;
      this.put(new THREE.SphereGeometry(0.11, 7, 6).scale(1.5, 1, 0.9), 0x9a7040, d.x - 0.7, d.y + 0.65, 0.11).userData.who = b;
      this.ball(d.x - 0.53, d.y + 0.65, 0.08, 0x9a7040, 0.23).userData.who = b;
      for (const dy of [-0.04, 0.04]) this.cone(d.x - 0.53, d.y + 0.65 + dy, 0.025, 0.06, 0x9a7040, 0.29, 4);
    }

    // ---- X3 the clearing, scrub on given-up fields ----
    const cl = this.spot("clearing");
    if (cl && (hu.stumps || hu.newFields > 0)) {
      for (let k = 0; k < Math.min(4, hu.newFields); k++) this.patch(cl.x - 1.6 + (k % 2) * 3.4, cl.y + 0.6 + Math.floor(k / 2) * 1.9, 3, 1.6, 0x8a6a42);
      for (let k = 0; k < (hu.stumps ? 9 : 4); k++) this.stump(cl.x - 3.2 + ((k * 37) % 10) * 0.7, cl.y - 1.9 + ((k * 17) % 4) * 0.5);
      for (let k = 0; k < 5; k++) this.pine(cl.x - 3.4 + k * 1.7, cl.y - 3.3, 2.4 + (k % 2) * 0.4);
      for (let k = 0; k < 3; k++) this.put(new THREE.CylinderGeometry(0.15, 0.15, 1.7, 8).rotateZ(Math.PI / 2), 0x6a4c34, cl.x + 2.4, cl.y - 1.4 + k * 0.32, 0.15);
    }
    const sc = this.spot("scrub");
    if (hu.scrub > 0 && sc) {
      this.patch(sc.x, sc.y, 4.6, 3.6, 0x76803e);
      for (let k = 0; k < Math.ceil(hu.scrub * 9); k++) {
        const x = sc.x - 1.8 + (k % 4) * 1.2 + (k > 3 ? 0.4 : 0);
        const y = sc.y - 1.2 + Math.floor(k / 4) * 1.2;
        if (k % 2) this.tree(x, y, 0.9 + hu.scrub * 1.3, 0x7a9a4a);
        else this.ball(x, y, 0.3, 0x56682e, 0.18);
      }
    }

    // ---- X4 fallow strips with sheep ----
    const fa = this.spot("fallow");
    if (hu.fallow && !hu.fallow.forced && fa) {
      const sheep = of("sheep");
      const strips = Math.min(4, Math.max(1, Math.round(hu.fallow.strips / 3)));
      for (let k = 0; k < strips; k++) {
        const x = fa.x - 3 + k * 2;
        this.patch(x, fa.y, 1.7, 4.6, k % 2 ? 0x7a9a4a : 0x88a656);
        for (let j = 0; j < 3; j++) {
          const b = sheep[k * 3 + j];
          if (b) this.beast(x - 0.3 + (j % 2) * 0.6, fa.y - 1.5 + j * 1.4, "sheep", b.young ? 0.6 : 0.85, 0xf0ece0, { who: b, east: (j + k) % 2 === 0, ...(night ? {} : { roams: roam(k * 3 + j + 61, 0.55, 0.25, 8) }) });
        }
      }
    }

    // ---- X6 snow lying late in a cold decade (the white cover shows in winter itself) ----
    if (hu.snow && !winter) for (const id of ["scrub", "enclosed", "moot", "hay", "orchard2", "clearing", "gang"]) {
      const s = this.spot(id);
      if (s) this.put(new THREE.IcosahedronGeometry(1, 1).scale(Math.min(1.8, s.w / 3), 0.08, Math.min(1.3, s.h / 3)), SNOW, s.x + 0.5, s.y - 0.4, 0.03);
    }

    // ---- X7 traps and tracks; eyes in the dark ----
    const tr = this.spot("traps");
    if (hu.wary && tr) {
      this.put(new THREE.TorusGeometry(0.34, 0.04, 5, 14).rotateX(Math.PI / 2), 0x8a8a92, tr.x, tr.y, 0.06);
      for (let k = 0; k < 10; k++) this.cone(tr.x + Math.cos(k * 0.628) * 0.34, tr.y + Math.sin(k * 0.628) * 0.34, 0.03, 0.12, 0x8a8a92, 0.06, 4);
      for (let r = 0; r < Math.min(2, hu.wary); r++) for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        this.box(tr.x + Math.cos(a) * (1.3 + r * 0.7), tr.y + Math.sin(a) * (1.3 + r * 0.7), 0.13, 0.02, 0.09, 0x3a3028, 0.005, -a);
      }
    }
    const wo = this.spot("wolves");
    if (hu.bold && night && wo) for (let k = 0; k < 3; k++) for (const dx of [0, 0.13]) this.ball(wo.x - 1 + k * 0.9 + dx, wo.y - 1 + (k % 2) * 1.4, 0.04, 0xffe060, 0.5, 0xffc020);

    // ---- X8 the mine head ----
    const mi = this.spot("mine");
    if (hu.mine && mi) {
      const y = mi.y - 1.8;
      this.put(new THREE.IcosahedronGeometry(2, 1).scale(1.4, 0.9, 0.8), 0x6e6a5a, mi.x - 0.6, y - 0.6, 0);
      for (const dx of [-0.65, 0.65]) this.post(mi.x - 0.6 + dx, y + 1.1, 1.5, C.darkWood, 0.1);
      this.box(mi.x - 0.6, y + 1.1, 1.7, 0.2, 0.25, C.darkWood, 1.5);
      this.box(mi.x - 0.6, y + 1, 1.15, 1.45, 0.1, 0x100c0a);
      if (hu.mine.state === "out") for (const [up, r] of [[0.25, 0.12], [0.65, -0.1], [1.05, 0.15]] as const) this.box(mi.x - 0.6, y + 1.2, 1.6, 0.16, 0.06, C.wood, up).rotation.z = r;
      else {
        this.cone(mi.x + 2.3, y + 1.3, 1, 0.8, 0x7a7064, 0, 9);
        this.box(mi.x - 0.6, y + 2.3, 0.08, 0.06, 2, C.iron);
        this.box(mi.x - 0.2, y + 2.3, 0.08, 0.06, 2, C.iron);
        this.box(mi.x - 0.4, y + 2.2, 0.7, 0.4, 0.8, 0x5a4030, 0.16);
        for (let k = 0; k < 3; k++) this.put(new THREE.DodecahedronGeometry(0.16), 0x8a6a4a, mi.x - 0.55 + k * 0.17, y + 2.1 + (k % 2) * 0.25, 0.62);
      }
      if (hu.mine.boom) for (let k = 0; k < 5; k++) this.tent(mi.x - 2.8 + (k % 3) * 2.3, mi.y + 1.2 + Math.floor(k / 3) * 1.8, [0xd0c0a0, 0xb0a080, 0xe0d0b0][k % 3]!, 0.75);
      if (hu.mine.badAir) this.smoke(mi.x - 0.6, y + 1.4, 3, 1.4);
    }

    // ---- X9 wolves (or a bear) at the edge in the snow ----
    if (hu.door && wo) {
      const big = hu.door.kind === "bear";
      this.patch(wo.x, wo.y, 3.8, 5.6, SNOW);
      for (let k = 0; k < Math.min(6, hu.door.n); k++) this.beast(wo.x - 0.8 + (k % 2) * 1.5, wo.y - 1.8 + k * 0.8, big ? "bear" : "wolf", big ? 1.5 : 0.95, 0x6a6a6a, { east: k % 2 === 0, who: { tip: `A hungry ${hu.door.kind} from the wild; it belongs to no one` } });
    }

    // ---- X10 the sledding hill ----
    const sl = this.spot("sled");
    if (hu.crowds && hu.crowds.sled > 0 && sl) {
      this.put(new THREE.IcosahedronGeometry(2.6, 2).scale(1, 0.32, 1), SNOW, sl.x, sl.y, -0.05);
      for (let k = 0; k < Math.min(4, hu.crowds.sled); k++) {
        const a = k * 1.7;
        this.box(sl.x + Math.cos(a) * 2.6, sl.y + Math.sin(a) * 2.6, 0.7, 0.05, 0.34, C.wood, 0.1, -a);
        for (const s of [-0.13, 0.13]) this.box(sl.x + Math.cos(a) * 2.6 - Math.sin(a) * s, sl.y + Math.sin(a) * 2.6 + Math.cos(a) * s, 0.75, 0.05, 0.04, C.darkWood, 0.03, -a);
      }
    }
    // ---- X11 dangerous nights: a lantern hung out at the inn ----
    const inn = this.doorAt("inn", "tavern");
    if (hu.night && night && hu.night.danger >= 0.3 && inn) {
      this.post(inn.x + 1.1, inn.y + 0.5, 1.6, C.darkWood, 0.04);
      this.box(inn.x + 1.1, inn.y + 0.5, 0.18, 0.24, 0.18, 0xffd070, 1.6).material = this.mat(0xffd070, 0xffa020);
    }

    // ---- X12 plantings ----
    hu.plantings.slice(0, 4).forEach((p, k) => {
      const s = this.spot(`orchard${k}`);
      if (!s) return;
      for (let j = 0; j < 8; j++) {
        const x = s.x - 1.5 + (j % 4);
        const y = s.y - 0.7 + Math.floor(j / 4) * 1.4;
        if (p.burned) this.stump(x, y, true);
        else if (p.kind === "orchard") {
          const h = 0.8 + p.grown * 1.4;
          this.tree(x, y, h, p.grown >= 1 ? 0x4a7a2a : 0x6f9c3e);
          if (p.grown >= 0.8) for (const [dx, dy] of [[0.2, 0.25], [-0.22, 0.2], [0.05, 0.35]] as const) this.ball(x + dx, y + dy, 0.06, 0xc83a2a, h * 0.62);
        } else if (p.kind === "vineyard") {
          this.post(x, y, 0.6 + p.grown * 0.5, C.darkWood, 0.035);
          this.ball(x, y, 0.14 + p.grown * 0.18, 0x4f7230, 0.4 + p.grown * 0.35);
          if (p.grown >= 0.8) this.ball(x + 0.1, y + 0.25, 0.08, 0x5a2a5a, 0.5);
        } else this.box(x, y, 1.02, 0.35 + p.grown * 0.7, 0.5, 0x3a6228);
      }
    });
  }

  private vermin(x: number, y: number, k: number, color: number): void {
    this.put(new THREE.SphereGeometry(0.07, 6, 5).scale(1.7, 0.9, 1), color, x, y, 0.06).rotation.y = k * 1.3;
  }
}
