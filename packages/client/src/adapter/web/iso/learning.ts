/**
 * Knowledge and the wider world (N103) in the 2.5D view, from the frame's `locale.learning`: an open schoolroom with benches and a slate
 * (K1); a library of chained books and copyists' desks, blackened when the books burned (K2); a new plough, a loom, a kiln, a crossbow on
 * the bench (K3); a bar across the locked workshop (K4); the memorial stone with candles (K6); a patron's statue on its plinth, a painted
 * wall (K7); the healer's herb beds (K8); the table where the craze is played (K9); bundles at the gate on the black day (K10); a ball, geese
 * (F8); the master's benches, a masterpiece on a stand (E8); boats on the water and at the quay, a ferry on its rope (R5); a rider's horse
 * at the gate (R6); the mapmaker's stall (R8); the notice board with every paper on it (R9) and the market steps the crier stands by.
 * Masters, pupils, readers, children, apprentices and the crier are the place's own people.
 */
import * as THREE from "three";
import { type Glide, glide } from "./beasts";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Learning = NonNullable<Locale["learning"]>;
/** N105: the pier's deck and piles (0 sound .. 3 gone), from the place's needs. */
type Pier = NonNullable<NonNullable<Locale["needs"]>["pier"]>;

/** What other systems put up at the same places: names on the board, the crier's steps, the memorial stone, bathers at the water. */
export interface Shared {
  /** Wanted names (N87, G8) and jobs for those who asked for help (N81) on the board. */
  wanted: number;
  jobs: number;
  crier: boolean;
  memorial: boolean;
  bathers: boolean;
}

/** A boat on the water: working slowly to and fro over the fish (or riding at its rope), and lifting with the swell. */
const drift = (seed: number, r: number): Glide => (now) => {
  const t = now / 1000 + seed * 7;
  return { dx: Math.sin(t / 11) * r, dy: Math.sin(t / 17 + seed) * r * 0.45, up: Math.sin(t * 1.4) * 0.025 };
};

export class IsoLearning extends Scenery {
  draw(le: Learning | undefined, also: Shared, plan: readonly Building[], night: boolean, pier?: Pier): void {
    const any = le || also.wanted || also.jobs || also.crier || also.memorial || also.bathers;
    if (!this.begin(any ? [le ?? null, also, night, pier ?? null] : null, plan)) return;
    this.board(le?.notices ?? 0, also);
    const cr = this.spot("crier");
    if ((also.crier || le?.crier) && cr) {
      // The market cross on its steps, behind whoever cries the news.
      for (let k = 0; k < 3; k++) this.box(cr.x, cr.y - 1, 1.5 - k * 0.4, 0.16, 0.95 - k * 0.24, C.stone, k * 0.16);
      this.box(cr.x, cr.y - 1, 0.16, 1.7, 0.16, C.paleStone, 0.48);
      this.box(cr.x, cr.y - 1, 0.62, 0.15, 0.15, C.paleStone, 1.7);
    }
    const ms = this.spot("memorial");
    if ((also.memorial || le?.remembering) && ms) {
      this.box(ms.x, ms.y, 1.1, 0.18, 0.7, C.darkStone);
      this.box(ms.x, ms.y, 0.62, 1.25, 0.28, 0x8a8a84, 0.18);
      this.put(new THREE.CylinderGeometry(0.31, 0.31, 0.28, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), 0x8a8a84, ms.x, ms.y, 1.43);
      if (le?.remembering) for (let k = 0; k < 8; k++) {
        const x = ms.x + Math.cos((k / 8) * Math.PI * 2) * 0.75;
        const y = ms.y + Math.sin((k / 8) * Math.PI * 2) * 0.55;
        this.cyl(x, y, 0.035, 0.18, 0xf0e8d0, 0, 0.03, 5);
        this.ball(x, y, 0.045, 0xffd060, 0.23, 0xffa020);
      }
    }
    if (le?.boats || also.bathers) this.water(le?.boats, night, pier);
    if (!le) return;

    const sc = this.spot("school");
    if (le.school && sc) {
      this.patch(sc.x, sc.y, 4.8, 3.6, 0xa8946e);
      this.box(sc.x, sc.y - 1.75, 4.8, 1.1, 0.16, C.plaster);
      this.box(sc.x - 2.35, sc.y, 0.16, 0.7, 3.5, C.plaster);
      this.box(sc.x - 0.6, sc.y - 1.64, 1.3, 0.65, 0.05, 0x2a3230, 0.35);
      for (let k = 0; k < 4; k++) this.box(sc.x - 1 + k * 0.27, sc.y - 1.6, 0.16, 0.03, 0.02, C.linen, 0.62 + (k % 2) * 0.12);
      this.table(sc.x - 1.3, sc.y - 0.5, 0.5, 0.9);
      for (const dx of [0.45, 1.45]) this.box(sc.x + dx - 0.95, sc.y, 0.26, 0.38, 2.6, C.paleWood);
    }
    const li = this.spot("library");
    if (le.library && li) {
      const wood = le.library.burned ? 0x241e1a : C.darkWood;
      this.patch(li.x, li.y, 4.8, 3.4, le.library.burned ? 0x3a322a : 0x9a8460);
      for (let k = 0; k < Math.min(4, Math.max(1, Math.ceil(le.library.books / 8))); k++) {
        const x = li.x - 1.65 + k * 1.1;
        this.box(x, li.y - 1.4, 1, 1.6, 0.14, wood);
        for (let r = 0; r < 3; r++) {
          this.box(x, li.y - 1.22, 1, 0.05, 0.34, wood, 0.2 + r * 0.48);
          for (let b = 0; b < 5; b++) this.box(x - 0.36 + b * 0.18, li.y - 1.2, 0.13, 0.28 + ((b * 7 + r) % 3) * 0.04, 0.22, le.library.burned ? 0x161412 : [0x7a2a2a, 0x2a4a6a, 0x4a5a2a, 0x8a6a2a, 0x5a2a5a][(b + r + k) % 5]!, 0.25 + r * 0.48);
        }
      }
      for (let k = 0; k < Math.min(4, le.library.copyists); k++) {
        this.table(li.x - 2 + k, li.y + 0.35, 0.75, 0.45);
        this.box(li.x - 2 + k, li.y + 0.35, 0.36, 0.03, 0.26, C.paper, 0.63);
      }
    }

    // ---- K3 new ways ----
    const pl = this.spot("plough");
    if (le.ways.includes("plough") && pl) {
      const x = pl.x + 3;
      const y = pl.y - 1;
      this.box(x, y, 1.5, 0.12, 0.12, C.wood, 0.42);
      for (const dy of [-0.2, 0.2]) this.wheel(x + 0.6, y + dy, 0.3);
      this.box(x - 0.4, y, 0.6, 0.42, 0.06, C.iron, 0.02).rotation.z = 0.3;
      for (const dy of [-0.15, 0.15]) this.box(x - 0.95, y + dy, 0.7, 0.06, 0.06, C.wood, 0.6).rotation.z = -0.5;
    }
    const lo = this.spot("loom");
    if (le.ways.includes("loom") && lo) {
      for (const dx of [-0.55, 0.55]) for (const dy of [-0.3, 0.3]) this.post(lo.x + dx, lo.y + dy, 1.3, C.darkWood, 0.045);
      this.box(lo.x, lo.y - 0.3, 1.2, 0.09, 0.09, C.wood, 1.25);
      this.box(lo.x, lo.y + 0.3, 1.2, 0.09, 0.09, C.wood, 0.5);
      this.box(lo.x, lo.y, 0.95, 0.03, 0.95, 0xb84a3a, 0.87).rotation.x = 0.85;
    }
    const ki = this.spot("kiln");
    if (le.ways.includes("kiln") && ki) {
      this.cyl(ki.x, ki.y, 0.75, 1.2, 0x9a5a3a, 0, 0.42, 10);
      this.box(ki.x, ki.y + 0.66, 0.36, 0.36, 0.12, 0xff8a30, 0.1).material = this.mat(0xff8a30, 0xd04000);
      this.smoke(ki.x, ki.y, 3, 1.5);
      for (let k = 0; k < 3; k++) this.cyl(ki.x + 0.95, ki.y - 0.3 + k * 0.35, 0.12, 0.2, 0xb86a48, 0, 0.09);
    }

    const hall = this.doorAt("guildhall", "hall");
    if (le.locked && hall) {
      this.box(hall.x, hall.y - 0.42, 1, 0.12, 0.08, 0x3a3a3a, 0.55);
      this.box(hall.x, hall.y - 0.38, 0.2, 0.24, 0.08, 0xb09a5a, 0.42);
    }
    if (le.masterpiece?.passed && hall) {
      this.box(hall.x - 1.2, hall.y + 0.5, 0.45, 0.8, 0.45, C.paleStone);
      this.cyl(hall.x - 1.2, hall.y + 0.5, 0.06, 0.2, C.gold, 0.8, 0.03);
      this.cyl(hall.x - 1.2, hall.y + 0.5, 0.06, 0.24, C.gold, 1, 0.2);
    }

    // ---- K7 what patrons paid for ----
    const statue = le.works.find((w) => w.kind === "statue");
    const ss = this.spot("statue");
    if (statue && ss) this.statue(ss.x, ss.y);
    const temple = this.doorAt("temple", "church", "chapel");
    const wall = le.works.findIndex((w) => w.kind === "wall");
    if (wall >= 0 && temple) {
      this.box(temple.x + 1.3, temple.y - 0.44, 1.3, 0.75, 0.03, 0xe8d8b0, 0.5);
      for (let k = 0; k < 3; k++) this.box(temple.x + 0.9 + k * 0.4, temple.y - 0.42, 0.26, 0.5, 0.03, [0xa83a2a, 0x2a5a9a, 0xc8a040][(k + wall) % 3]!, 0.6);
    }

    const herbs = this.spot("orchard3");
    if (le.healer && (le.healer.method === "herbs" || le.healer.skill >= 3) && herbs) for (let k = 0; k < 3; k++) {
      this.box(herbs.x - 1.2 + k * 1.2, herbs.y, 0.95, 0.16, 2, C.earth);
      for (let j = 0; j < 5; j++) this.ball(herbs.x - 1.2 + k * 1.2 + ((j % 2) - 0.5) * 0.35, herbs.y - 0.75 + j * 0.37, 0.14, [0x5a8a3a, 0x7a9a4a, 0x8a6ab0][k]!, 0.24);
    }

    const cz = this.spot("craze");
    if (le.craze && le.craze.kind !== "dance" && cz) {
      this.table(cz.x, cz.y, 0.8, 0.6);
      for (const [dx, dy] of [[-0.15, 0], [0.12, 0.1], [0.2, -0.12]] as const) this.box(cz.x + dx, cz.y + dy, 0.08, 0.08, 0.08, C.linen, 0.62, dx * 9);
    }

    const wa = this.spot("waiting");
    if (le.black && le.black.stayed > 0 && wa) {
      for (let k = 0; k < 3; k++) (k % 2 ? this.crate(wa.x - 1 + k * 0.6, wa.y - 0.2) : this.sack(wa.x - 1 + k * 0.6, wa.y - 0.2));
      this.flag(wa.x - 1.7, wa.y, C.black, 2.2, 1.1);
    }

    if (le.kids && !night) {
      const st = this.spot("street");
      if (le.kids.play > 0 && st) this.ball(st.x, st.y + 0.3, 0.13, 0xa04a2a, 0.13);
      const ge = this.spot("geese");
      if (le.kids.geese > 0 && ge) for (let k = 0; k < 6; k++) {
        const x = ge.x - 0.4 + (k % 3) * 0.62;
        const y = ge.y - 0.7 + Math.floor(k / 3) * 0.7 + (k % 2) * 0.2;
        this.put(new THREE.SphereGeometry(0.15, 7, 6).scale(1.5, 1, 1), 0xf4f2ea, x, y, 0.2);
        this.cyl(x + 0.17, y, 0.035, 0.26, 0xf4f2ea, 0.24, 0.03, 5);
        this.ball(x + 0.19, y, 0.06, 0xf4f2ea, 0.52);
        this.cone(x + 0.28, y, 0.03, 0.09, 0xe08a30, 0.48, 4).rotation.z = -Math.PI / 2;
      }
    }

    const wb = this.spot("workbench");
    if (wb) for (let k = 0; k < Math.min(3, le.bench); k++) {
      const x = wb.x - 1 + k * 1;
      this.table(x, wb.y + 0.15, 0.85, 0.5);
      if (k === 0 && le.ways.includes("crossbow")) {
        this.box(x, wb.y + 0.15, 0.08, 0.06, 0.55, C.wood, 0.62);
        this.box(x, wb.y, 0.55, 0.05, 0.05, C.iron, 0.66);
      } else this.box(x + 0.1, wb.y + 0.1, 0.24, 0.1, 0.12, k % 2 ? C.iron : 0xb07a4a, 0.62);
    }

    const vi = this.spot("visitors");
    if (le.rider && !night && vi) this.horses(vi.x - 0.8, vi.y + 0.4, 1, 0x7a5030, "The letter rider's horse");

    const mm = this.spot("mapmaker");
    if (le.mapmaker && mm) {
      this.table(mm.x, mm.y - 0.1, 1.7, 0.75);
      this.box(mm.x, mm.y - 0.1, 1.2, 0.02, 0.6, 0xe0cfa4, 0.62);
      for (let k = 0; k < Math.min(9, Math.ceil(le.mapmaker.places / 4)); k++) this.box(mm.x - 0.45 + (k % 5) * 0.22, mm.y - 0.28 + Math.floor(k / 5) * 0.3, 0.07, 0.02, 0.07, k % 3 ? 0x7a3a2a : 0x3a6a8a, 0.64);
      for (let k = 0; k < 3; k++) this.put(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 7).rotateX(Math.PI / 2), C.paper, mm.x + 0.7 + k * 0.03, mm.y - 0.1, 0.67 + k * 0.08);
    }
  }

  /** The place's one notice board: its notices, the wanted names, the jobs. */
  private board(notices: number, also: Shared): void {
    const s = this.spot("board");
    const papers = [...Array<number>(Math.min(6, notices)).fill(C.paper), ...Array<number>(Math.min(5, also.wanted)).fill(0xe0b890), ...Array<number>(Math.min(3, also.jobs)).fill(0xc8d8b0)];
    if (!s || papers.length === 0) return;
    const y = s.y - 0.4;
    for (const dx of [-1.1, 1.1]) this.post(s.x + dx, y, 2, C.darkWood, 0.07);
    this.box(s.x, y, 2.3, 1.15, 0.08, C.wood, 0.7);
    this.roof(s.x, y, 2.7, 0.6, 0.3, C.thatch, 1.95);
    papers.slice(0, 12).forEach((c, k) => {
      const x = s.x - 0.88 + (k % 6) * 0.35;
      const up = 1.35 - Math.floor(k / 6) * 0.52;
      this.box(x, y + 0.06, 0.27, 0.4, 0.02, c, up).rotation.z = ((k * 7) % 5) * 0.03 - 0.06;
      if (c === 0xe0b890) this.box(x, y + 0.075, 0.13, 0.15, 0.02, 0x5a3a2a, up + 0.17);
    });
  }

  /** A figure cut in stone on a plinth: robes, a head, a raised arm with a staff. */
  private statue(x: number, y: number): void {
    const s = 0xb4aea2;
    this.box(x, y, 1.1, 0.2, 1.1, C.darkStone);
    this.box(x, y, 0.8, 0.75, 0.8, C.stone, 0.2);
    this.cyl(x, y, 0.3, 0.95, s, 0.95, 0.19, 9);
    this.box(x, y, 0.55, 0.16, 0.28, s, 1.72);
    this.ball(x, y, 0.15, s, 2.06);
    this.box(x + 0.32, y + 0.1, 0.1, 0.5, 0.1, s, 1.72).rotation.z = -0.5;
    this.cyl(x + 0.46, y + 0.1, 0.03, 1.7, s, 0.95, 0.03, 6);
  }

  /** The water out past the place (R5): its shore to the west, the quay, the boats, the ferry on its rope. */
  private water(boats: Learning["boats"], night: boolean, pier: Pier | undefined): void {
    const s = this.spot("water");
    if (!s) return;
    const x = s.x + 0.6;
    this.patch(x, s.y, 10.4, 8.6, 0x8a7a54, 0.015);
    this.patch(x + 0.4, s.y, 9.4, 7.9, C.water, 0.03);
    for (let k = 0; k < 9; k++) this.box(x - 3.6 + ((k * 37) % 20) * 0.4, s.y - 3.4 + ((k * 53) % 17) * 0.42, 0.7, 0.01, 0.05, 0x7aa8c0, 0.035);
    for (let k = 0; k < 7; k++) this.cone(x - 4.7 + (k % 2) * 0.2, s.y + 2 + k * 0.28, 0.05, 0.75, 0x6a8a3a, 0, 4);
    if (!boats) return;
    const wx = x - 3.6;
    const wy = s.y;
    if (boats.quay) {
      // The deck runs out from the shore in eight planks' lengths: a worn deck has a gap, a broken one its middle gone (N105).
      const deck = pier?.deck ?? 0;
      const gaps = new Set(deck === 1 ? [5] : deck === 2 ? [2, 5, 6] : deck === 3 ? [3, 4, 5] : []);
      for (let k = 0; k < 8; k++) if (!gaps.has(k)) this.box(wx - 0.6 + k * 0.42, wy - 0.4, 0.4, 0.1, 1, deck >= 2 && k % 3 === 0 ? 0x4a3a2c : C.paleWood, 0.3);
      if (deck === 3) this.box(wx + 1, wy - 0.4, 0.8, 0.08, 0.9, 0x4a3a2c, 0.02).rotation.z = 0.5;
      const piles = pier?.piles ?? 0;
      for (let k = 0; k < 4; k++) for (const dy of [-0.95, 0.15]) if (!(piles >= 2 && k === 2)) this.post(wx - 0.5 + k * 1, wy + dy, 0.7, piles >= 1 && k % 2 === 1 ? 0x3e3024 : C.darkWood, 0.07);
      this.barrel(wx - 0.3, wy - 0.6, 0.4);
    }
    // Boats holed and drawn up on the shore (N105); trading boats that can't land riding at anchor.
    for (let k = 0; k < Math.min(3, boats.laid ?? 0); k++) this.boat(wx - 1.1, wy - 2.6 - k * 0.8, 1.2, 0x5a4a3a, null).forEach((m) => (m.rotation.x = 0.6));
    for (let k = 0; k < Math.min(2, boats.idle ?? 0); k++) this.boat(wx + 6, wy + 1 + k * 1.6, 2, 0x6a4a2a, null);
    for (let k = 0; k < Math.min(6, boats.fishing); k++) {
      if (night) this.boat(wx + 0.3 + (k % 3) * 1.3, wy - 1.7 - Math.floor(k / 3) * 0.8, 1.15, 0x6a4c30, null);
      else for (const m of this.boat(wx + 3.2 + (k % 3) * 2, wy - 3 + Math.floor(k / 3) * 1.7 + (k % 2) * 0.6, 1.25, 0x6a4c30, 0xe8dcc0)) glide(m, drift(k, 0.75), this.ctx);
    }
    for (let k = 0; k < Math.min(2, boats.trade); k++) {
      for (const m of this.boat(wx + 1.4 + k * 2.6, wy + 0.9 + k * 0.5, 2, 0x7a5232, k % 2 ? 0xb84a3a : 0xe8dcc0)) glide(m, drift(k + 9, 0.05), this.ctx);
      this.crate(wx + 0.9 + k * 2.6, wy + 0.9 + k * 0.5, 0.25, 0.32);
    }
    if (boats.ferry) {
      this.box(wx + 2.4, wy + 3.1, 1.7, 0.14, 1, C.paleWood, 0.08);
      for (const dy of [-0.48, 0.48]) this.box(wx + 2.4, wy + 3.1 + dy, 1.7, 0.3, 0.06, C.wood, 0.2);
      for (const dx of [-3.8, 5]) this.post(wx + 2.4 + dx, wy + 3.1, 1.2);
      this.box(wx + 3, wy + 3.1, 8.8, 0.03, 0.03, 0xc8b488, 1.1);
    }
    if (boats.sunk) {
      this.box(wx + 4.6, wy + 1.8, 0.9, 0.12, 0.4, 0x3a2a1a, 0.02).rotation.z = 0.6;
      this.post(wx + 4.9, wy + 1.8, 0.9, 0x3a2a1a).rotation.z = 0.5;
    }
  }

  private boat(x: number, y: number, len: number, color: number, sail: number | null): THREE.Mesh[] {
    const hull = this.put(new THREE.CylinderGeometry(len * 0.22, len * 0.14, 0.32, 12).scale(2.3, 1, 1), color, x, y, 0.16);
    const deck = this.put(new THREE.CylinderGeometry(len * 0.17, len * 0.17, 0.03, 12).scale(2.3, 1, 1), 0x3e2c1e, x, y, 0.31);
    const all = [hull, deck];
    if (sail !== null) {
      const mast = this.cyl(x, y, 0.035, len * 1.15, C.darkWood, 0.2, 0.025, 5);
      const g = new THREE.PlaneGeometry(len * 0.6, len * 0.7).translate(len * 0.05, 0, 0);
      const m = this.put(g, sail, x, y, len * 0.85);
      m.material = new THREE.MeshLambertMaterial({ color: sail, side: THREE.DoubleSide });
      m.rotation.y = 0.5;
      all.push(mast, m);
    }
    return all;
  }
}
