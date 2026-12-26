/**
 * Where people eat and drink (N127) in the 2.5D view, before the doors of the homes that keep a table (the frame's `locale.table`) and of
 * the inns: a sign on a bracket for what it is (a jug, a pie, a bunch of grapes, a plate), a bush on a pole at an alehouse, a pot over a
 * fire at a cookshop, casks at a tavern, cloths and a lamp at an eating house, and tables and benches at the wall, more of them where the
 * place loves its food. A shut one has a board across its door and nothing out. Those who sit there are the place's own people.
 */
import { C, Scenery, type Building, type Locale } from "./scenery";

type Table = NonNullable<Locale["table"]>;
type Kind = Table["houses"][number]["kind"] | "inn";

const SIGN: Record<Kind, number> = { inn: 0x8a2a2a, alehouse: 0x3a6a34, cookshop: 0xc07a2a, tavern: 0x5a2a5a, eating_house: 0x24486a, coffee_house: 0x5b3a22 };
const VINE = 0x6a2a6a;
const CRUST = 0xc89a50;
const CLOTH = 0xe8e2d4;
const LAMP = 0xffd890;

export class IsoTable extends Scenery {
  draw(t: Table | undefined, plan: readonly Building[], night: boolean): void {
    const inns = plan.filter((b) => b.kind === "inn");
    if (!this.begin(t || inns.length > 0 ? [t ?? null, inns.map((b) => b.id), night] : null, plan)) return;
    for (const b of inns) this.front(b, "inn", t?.love ?? 0, night);
    for (const h of t?.houses ?? []) {
      const b = this.byId.get(h.lot);
      if (!b) continue;
      if (h.shut) this.boarded(b);
      else this.front(b, h.kind, t!.love, night);
    }
  }

  /** The way out of a building's door and the way along its wall, and how far the wall runs to either side of the door. */
  private wall(b: Building): { x: number; y: number; out: [number, number]; along: [number, number]; more: number; less: number } {
    const d = this.door(b);
    const gaps: Array<[number, [number, number]]> = [[b.y + b.h - d.y, [0, 1]], [d.y - b.y, [0, -1]], [b.x + b.w - d.x, [1, 0]], [d.x - b.x, [-1, 0]]];
    const [gap, out] = gaps.sort((p, q) => p[0] - q[0])[0]!;
    const along: [number, number] = out[1] !== 0 ? [1, 0] : [0, 1];
    const [more, less] = out[1] !== 0 ? [b.x + b.w - d.x, d.x - b.x] : [b.y + b.h - d.y, d.y - b.y];
    // The wall's face, not the door tile's middle.
    return { x: d.x + out[0] * gap, y: d.y + out[1] * gap, out, along, more, less };
  }

  private front(b: Building, kind: Kind, love: number, night: boolean): void {
    const w = this.wall(b);
    const at = (along: number, out: number): [number, number] => [w.x + w.along[0] * along + w.out[0] * out, w.y + w.along[1] * along + w.out[1] * out];
    /** A box by its size along the wall and out from it. */
    const slab = (a: number, o: number, len: number, h: number, deep: number, color: number, up = 0) => this.box(...at(a, o), w.along[0] ? len : deep, h, w.along[0] ? deep : len, color, up);
    // The longer side of the wall has the tables, the other the sign and the trade's own things.
    const side = w.more >= w.less ? 1 : -1;
    const room = Math.max(w.more, w.less);

    // ---- the sign: a board on a bracket out from the wall, where it is seen up and down the street ----
    const s = -side * 0.75;
    slab(s, 0.42, 0.06, 0.06, 0.9, C.darkWood, 2.15);
    slab(s, 0.55, 0.07, 0.55, 0.6, C.paleWood, 1.52);
    slab(s, 0.55, 0.1, 0.42, 0.46, SIGN[kind], 1.59);
    const [sx, sy] = at(s, 0.55);
    this.ball(sx, sy, 0.13, kind === "tavern" ? 0xb070b0 : kind === "cookshop" ? 0xf0d8a0 : C.gold, 1.8);
    if (night) this.ball(...at(s, 0.95), 0.09, LAMP, 2.02, 0xc08030);

    if (kind === "alehouse") {
      // The ale-stake: a pole out over the street with a bush on it, the old sign that there is ale.
      const p = at(-side * 1.35, 0.5);
      this.post(p[0], p[1], 2.5, C.darkWood, 0.045);
      this.ball(p[0], p[1], 0.3, 0x3f6a2c, 2.6);
      this.ball(p[0] + 0.14, p[1] + 0.06, 0.2, 0x55803a, 2.75);
      this.barrel(...at(-side * 1.35, 0.95));
    } else if (kind === "cookshop") {
      // A pot over a fire on the street, and pies on the hatch.
      const p = at(-side * 1.5, 1);
      // The fire is for the cooking: it is out by night.
      if (!night) this.fire(p[0], p[1], 0.7);
      for (const k of [-0.42, 0.42]) this.post(...at(-side * 1.5 + k, 1), 1, C.iron, 0.03);
      slab(-side * 1.5, 1, 0.9, 0.05, 0.05, C.iron, 1);
      this.cyl(p[0], p[1], 0.22, 0.26, C.black, 0.5, 0.26);
      if (!night) this.smoke(p[0], p[1], 2, 1.2);
    } else if (kind === "tavern") {
      for (const [k, up] of [[0, 0], [0.5, 0], [0.25, 0.5]] as const) this.barrel(...at(-side * (1.25 + k), 0.4), up);
      for (let k = 0; k < 4; k++) this.ball(...at(-side * 0.35 + side * k * 0.24, 0.12), 0.09, VINE, 2.05 - (k % 2) * 0.12);
    } else if (kind === "inn") {
      // A trough for the horses.
      slab(-side * 1.6, 0.6, 1.1, 0.34, 0.45, C.darkWood);
      slab(-side * 1.6, 0.6, 0.95, 0.04, 0.32, C.water, 0.31);
    }

    // ---- the tables along the wall ----
    const n = Math.max(1, Math.min(1 + love + (kind === "eating_house" || kind === "coffee_house" ? 1 : 0), Math.floor((room - 0.6) / 1.7)));
    for (let k = 0; k < n; k++) {
      const a = side * (1.55 + k * 1.75);
      this.set(a, kind, slab, at, night && k === 0);
    }
  }

  /** A table with its two benches, and what is on it. */
  private set(a: number, kind: Kind, slab: (a: number, o: number, len: number, h: number, deep: number, color: number, up?: number) => unknown, at: (a: number, o: number) => [number, number], lamp: boolean): void {
    const o = 0.95;
    slab(a, o, 1.35, 0.07, 0.55, C.paleWood, 0.52);
    for (const e of [-0.52, 0.52]) slab(a + e, o, 0.08, 0.52, 0.42, C.darkWood);
    for (const b of [-0.5, 0.5]) {
      slab(a, o + b, 1.25, 0.06, 0.24, C.wood, 0.3);
      for (const e of [-0.48, 0.48]) slab(a + e, o + b, 0.07, 0.3, 0.2, C.darkWood);
    }
    if (kind === "eating_house" || kind === "coffee_house") slab(a, o, 1.42, 0.02, 0.62, CLOTH, 0.59);
    for (const [e, x] of [[-0.4, -0.12], [0.05, 0.12], [0.42, -0.1]] as const) {
      const p = at(a + e, o + x);
      if (kind === "alehouse" || kind === "tavern") {
        this.cyl(p[0], p[1], 0.065, 0.15, 0xb08050, 0.59);
        this.cyl(p[0], p[1], 0.06, 0.02, kind === "tavern" ? 0x7a2030 : 0xf0e8d0, 0.74);
      } else {
        this.cyl(p[0], p[1], 0.1, 0.05, 0x9a7650, 0.6, 0.14);
        this.ball(p[0], p[1], 0.085, e === 0.05 ? 0x9a3a2a : CRUST, 0.67);
      }
    }
    if (lamp) this.ball(...at(a, o), 0.08, LAMP, 0.72, 0xc08030);
  }

  /** A board across a shut door. */
  private boarded(b: Building): void {
    const w = this.wall(b);
    for (const [up, turn] of [[0.7, 0.18], [1.15, -0.18]] as const) {
      const m = this.box(w.x + w.out[0] * 0.08, w.y + w.out[1] * 0.08, w.along[0] ? 1.1 : 0.05, 0.14, w.along[0] ? 0.05 : 1.1, C.rawWood, up);
      if (w.along[0]) m.rotation.z = turn;
      else m.rotation.x = turn;
    }
  }
}
