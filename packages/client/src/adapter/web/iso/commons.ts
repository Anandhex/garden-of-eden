/**
 * Neighbours, streets and daily life (N104) in the 2.5D view, from the frame's `locale.commons`: streets that turned rich (a gilded
 * pennant by the door) or poor (a lean-to of scraps), a foreign quarter (its own cloths), a trade street (the tanners' and dyers' vats)
 * (B4); the ruin beyond the town, with squatters' smoke, a beast's bones, outlaws' flag or settlers' tents, and a cart of its stones (B8);
 * a sign in the square of what the place is known for (B9); neighbours' stall and flag at the fair (V1); boundary stones (V2); the goals or
 * the rope of a game between villages (V3); a camp of tents outside the shut gate (V4); goods piling at the border under the ban (V5); kin's
 * cart by the gate (D4); the performers' mat (D6), a table knocked over in a brawl; and what is on the inn's table this week (M4). The gate
 * itself is defences.ts's; jugglers, hawkers, players and those at the fair are the place's own people.
 */
import { C, Scenery, type Building, type Locale } from "./scenery";

type Commons = NonNullable<Locale["commons"]>;
/** The sign's colour by what the place is known for. */
const KNOWN: Record<string, number> = { trade: 0xc8a040, legend: 0x8a2a5a, thieves: 0x202020, shrine: 0xe8e0d0 };

export class IsoCommons extends Scenery {
  draw(co: Commons | undefined, plan: readonly Building[], night: boolean): void {
    if (!this.begin(co ? [co, night] : null, plan) || !co) return;
    for (const q of co.quarters) for (const id of q.homes.slice(0, 8)) {
      const d = this.doorOf(id);
      if (!d) continue;
      if (q.kind === "rich") {
        this.box(d.x + 0.55, d.y - 0.43, 0.3, 0.7, 0.03, 0x8a1a3a, 0.75);
        this.box(d.x + 0.55, d.y - 0.42, 0.36, 0.07, 0.05, C.gold, 1.42);
      } else if (q.kind === "poor") {
        this.box(d.x + 0.9, d.y - 0.1, 0.8, 0.55, 0.55, 0x6a6458);
        this.box(d.x + 0.9, d.y - 0.1, 0.95, 0.06, 0.75, 0x857a60, 0.6).rotation.x = 0.25;
      } else if (q.kind === "foreign") {
        this.box(d.x + 0.55, d.y - 0.43, 0.34, 0.75, 0.03, [0x2a8a7a, 0xa04a8a, 0xd8a020][id % 3]!, 0.7);
        this.box(d.x + 0.55, d.y - 0.42, 0.34, 0.12, 0.03, 0xf0e8d0, 0.95);
      } else {
        this.cyl(d.x + 0.95, d.y + 0.2, 0.36, 0.42, C.darkWood, 0, 0.4, 12);
        this.cyl(d.x + 0.95, d.y + 0.2, 0.34, 0.02, q.trade === "tanner" ? 0x5a3a20 : 0x3a5a9a, 0.4, 0.34, 12);
      }
    }

    const ru = this.spot("ruin");
    if (co.ruin && ru) {
      const n = Math.max(2, Math.min(8, Math.ceil(co.ruin.stones / 4)));
      const at = [[-1.8, -1.6], [-0.7, -1.8], [0.5, -1.8], [1.7, -1.5], [2, -0.3], [-2, -0.4], [1.9, 0.9], [-2, 0.8]] as const;
      this.patch(ru.x, ru.y - 0.3, 3.8, 2.8, 0x7a7460);
      at.slice(0, n).forEach(([dx, dy], k) => this.box(ru.x + dx, ru.y + dy, Math.abs(dx) >= 1.9 ? 0.35 : 1.15, 0.7 + ((k * 37) % 5) * 0.32, Math.abs(dx) >= 1.9 ? 1.15 : 0.35, 0x928c80));
      for (let k = 0; k < 5; k++) this.box(ru.x - 1.4 + k * 0.7, ru.y + 1.4 + (k % 2) * 0.4, 0.3, 0.2, 0.25, 0x928c80, 0, k);
      if (co.ruin.state === "squatters") {
        this.fire(ru.x, ru.y - 0.3);
        if (this.alight) this.smoke(ru.x, ru.y - 0.3, 4, 0.8);
      } else if (co.ruin.state === "beasts") for (let k = 0; k < 5; k++) this.box(ru.x - 0.6 + k * 0.3, ru.y - 0.4 + (k % 2) * 0.4, 0.4, 0.05, 0.06, 0xe8e0cc, 0.02, k * 1.1);
      else if (co.ruin.state === "bandits") this.flag(ru.x + 1.4, ru.y - 1.2, C.black, 3, 1.6);
      else if (co.ruin.state === "settlers") for (const dx of [-1.1, 0.9]) this.tent(ru.x + dx, ru.y + 0.2, C.canvas, 0.75);
      if (co.carted) this.cart(ru.x + 0.6, ru.y + 2.5, 0x928c80);
    }

    const kn = this.spot("known");
    if (co.known && kn) {
      this.post(kn.x, kn.y, 2.1, C.darkWood, 0.07);
      this.box(kn.x + 0.35, kn.y, 0.9, 0.08, 0.08, C.darkWood, 2);
      this.box(kn.x + 0.42, kn.y, 0.7, 0.6, 0.06, C.wood, 1.35);
      this.box(kn.x + 0.42, kn.y, 0.44, 0.38, 0.09, KNOWN[co.known.kind] ?? 0xb08a50, 1.46);
    }

    const fa = this.spot("fair");
    if (co.fair && fa) {
      this.stall(fa.x - 0.5, fa.y - 0.7, co.fair.friendly ? 0x3a8a3a : 0xa02a2a, 0xc8a040);
      this.flag(fa.x + 1.2, fa.y - 0.8, co.fair.friendly ? 0x3a8a3a : 0xa02a2a, 2.6, 1.3);
    }
    const bo = this.spot("boundary");
    if (co.quarrel && bo) for (let k = 0; k < 4; k++) {
      this.box(bo.x, bo.y - 2.7 + k * 1.8, 0.36, 0.75, 0.3, 0xb8b2a6, 0, k * 0.2);
      this.box(bo.x, bo.y - 2.54 + k * 1.8, 0.2, 0.06, 0.02, 0x9a2a2a, 0.45);
    }
    const ga = this.spot("game");
    if (co.game && ga) {
      if (co.game.kind === "football") {
        this.ball(ga.x, ga.y, 0.18, 0xd8c8a8, 0.18);
        for (const dx of [-3.7, 3.7]) for (const dy of [-0.8, 0.8]) this.post(ga.x + dx, ga.y + dy, 1.5, C.paleWood, 0.05);
      } else {
        this.box(ga.x, ga.y + 0.15, 7, 0.06, 0.06, 0xc8a870, 0.62);
        this.box(ga.x, ga.y + 0.15, 0.06, 0.3, 0.12, 0xb8322a, 0.4);
        this.patch(ga.x, ga.y + 0.15, 0.12, 1.6, 0xe8e0d0, 0.025);
      }
    }

    const ca = this.spot("gatecamp");
    if (co.camp && ca) {
      const n = Math.min(8, Math.max(2, Math.ceil(co.camp / 3)));
      for (let k = 0; k < n; k++) this.tent(ca.x - 3 + (k % 4) * 2, ca.y - 1.5 + Math.floor(k / 4) * 2.1, k % 3 ? C.canvas : 0xb0a080, 0.72);
      this.fire(ca.x, ca.y + 0.1, night ? 1.2 : 0.8);
    }
    const pi = this.spot("pile");
    if (co.pile && pi) {
      const n = Math.min(14, Math.max(2, Math.ceil(co.pile.units / 3)));
      for (let k = 0; k < n; k++) {
        const layer = k < 8 ? 0 : 1;
        const j = layer ? k - 8 : k;
        this.box(pi.x - 1.1 + (j % 4) * 0.68 + layer * 0.3, pi.y - 0.6 + Math.floor(j / 4) * 0.68 + layer * 0.3, 0.6, 0.46, 0.6, k % 3 ? 0xc8b080 : 0xa8946a, layer * 0.46);
      }
      this.notice(pi.x - 1.5, pi.y + 1.2, 0xe8c8b0);
    }
    const vi = this.spot("visitors");
    if (co.guests > 0 && vi) this.handcart(vi.x + 0.2, vi.y - 0.8);

    const st = this.spot("street");
    if (co.street && co.street.performers > 0 && !night && st) {
      this.patch(st.x + 0.4, st.y, 2.4, 1.3, 0x9a3a3a, 0.025);
      for (const dy of [-0.5, 0.5]) this.patch(st.x + 0.4, st.y + dy, 2.4, 0.14, 0xe8c860, 0.03);
      this.cyl(st.x + 1.8, st.y + 0.6, 0.14, 0.12, C.darkWood, 0, 0.17);
    }

    const ta = this.spot("table");
    if (ta && (co.diet || co.brawl)) {
      if (co.brawl) {
        this.box(ta.x + 0.9, ta.y + 0.3, 1.1, 0.07, 0.6, C.paleWood, 0.3).rotation.x = 1.2;
        for (let k = 0; k < 4; k++) this.cyl(ta.x + 0.3 + k * 0.35, ta.y + 0.7 - (k % 2) * 0.3, 0.07, 0.09, 0xb08050).rotation.z = 1.5;
      }
      if (co.diet) {
        const x = ta.x - (co.brawl ? 0.6 : 0);
        const lean = co.diet.lean >= 0.3;
        this.table(x, ta.y - 0.1, 1.5, 0.75);
        for (let k = 0; k < 3; k++) {
          this.cyl(x - 0.48 + k * 0.48, ta.y - 0.1, 0.12, 0.07, 0x9a7650, 0.62, 0.17);
          if (!lean || k === 0) this.ball(x - 0.48 + k * 0.48, ta.y - 0.1, 0.11, k !== 1 ? 0xc89a50 : co.diet.fast ? 0xb0c0c8 : lean ? 0x9a8a50 : 0x9a3a2a, 0.72);
        }
      }
    }
  }
}
