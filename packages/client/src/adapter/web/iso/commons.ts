/**
 * Neighbours, streets and daily life (N104) in the 2.5D view, in simple shapes from the frame's `locale.commons`: houses of a street that
 * turned rich (a gilded pennant at the door) or poor (a patched grey lean-to), a foreign quarter (strange banners), a trade street (the
 * tanners' vats by the river) (B4); the ruin along the road beyond the town (broken walls, with squatters' smoke, a beast banner, an
 * outlaws' flag or settlers' tents) and a cart of old stones (B8); a sign in the square of what the place is known for (B9); the rich, and
 * later the commons, in the court's colour and cut (E15); a farmer handing a sack of grain to the one he owes (E20); neighbours greeting
 * (green pennant) or jeering (red) at the fair (V1); boundary stones, and two lines with staves at the stream (V2); a crowd chasing a ball,
 * or two lines on a rope (V3); the gate shut (a bar across it) and a refugee camp of tents outside, or refugees with bundles let in (V4);
 * bales piling at the border and the ban notice on a post, a smuggler with a sack (V5); guests with bundles arriving at a house (D4);
 * jugglers with balls in the air, hawkers with trays, a procession with a banner, a brawl outside the tavern, a lost child alone (D6);
 * servants carrying water to a rich house (D7); pockmarked survivors, a child abed with a fever (M3); a table outside the tavern with what
 * is eaten this week, bowls empty when times are lean (M4). Redrawn only when it or the place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Commons = NonNullable<NonNullable<Frame["map"]["locale"]>["commons"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];
const WOOD = 0x6a5040;
const STONE = 0x8a847a;
const CANVAS = 0xd8cdb0;
const SACK = 0xa08a5a;
const hex = (s: string | undefined, fallback: number): number => (s && /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : fallback);
/** The sign's colour by what the place is known for. */
const KNOWN: Record<string, number> = { trade: 0xc8a040, legend: 0x7a2a5a, thieves: 0x202020, shrine: 0xe8e0d0 };

export class IsoCommons {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(co: Commons | undefined, buildings: readonly Building[], night: boolean): void {
    const key = JSON.stringify([co ?? null, buildings.length, this.ctx.origin, night]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!co || buildings.length === 0) return;
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number, glow = 0) => {
      const m = new THREE.Mesh(g, mat(color, glow));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    const box = (x: number, y: number, w: number, h: number, d: number, color: number, up = 0) => put(new THREE.BoxGeometry(w, h, d), color, x, y, up + h / 2);
    const post = (x: number, y: number, h: number, color = WOOD) => box(x, y, 0.1, h, 0.1, color);
    const flag = (x: number, y: number, color: number, h = 1.8) => {
      post(x, y, h);
      box(x + 0.25, y, 0.5, 0.32, 0.03, color, h - 0.4);
    };
    const figure = (x: number, y: number, coat: number, h = 0.9, head = 0xd8b898) => {
      put(new THREE.CylinderGeometry(0.11, 0.16, h, 6), coat, x, y, h / 2);
      put(new THREE.SphereGeometry(0.11, 6, 5), head, x, y, h + 0.1);
    };
    const child = (x: number, y: number, coat: number) => figure(x, y, coat, 0.55);
    const bundle = (x: number, y: number) => box(x - 0.15, y, 0.22, 0.22, 0.22, SACK, 0.6);
    const tent = (x: number, y: number, color = CANVAS) => put(new THREE.ConeGeometry(0.6, 1, 4), color, x, y, 0.5);
    const cart = (x: number, y: number, load: number) => {
      box(x, y, 1.2, 0.3, 0.7, WOOD, 0.3);
      for (const dy of [-0.4, 0.4]) {
        const w = put(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10), 0x3a2a1a, x, y + dy, 0.28);
        w.rotation.x = Math.PI / 2;
      }
      box(x, y, 0.9, 0.3, 0.5, load, 0.6);
    };

    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const at = (...kinds: string[]) => {
      const b = buildings.find((x) => kinds.includes(x.kind ?? ""));
      return b ? door(b) : null;
    };
    const inn = at("inn", "tavern") ?? { x: mid.x + 2, y: mid.y + 2 };
    const market = at("market", "stall") ?? { x: mid.x + 1.5, y: mid.y + 0.5 };
    const hall = at("hall", "guildhall", "manor", "castle", "palace") ?? { x: mid.x - 2, y: mid.y - 2 };
    const gate = at("gate") ?? { x: mid.x, y: y1 + 1 };
    const fashion = co.fashion ? hex(co.fashion.colour, FOLK[0]!) : null;

    // ---- B4 streets turned rich, poor, foreign or to a trade ----
    for (const q of co.quarters) {
      for (const id of q.homes.slice(0, 8)) {
        const b = byId.get(id);
        if (!b) continue;
        const d = door(b);
        if (q.kind === "rich") flag(d.x + 0.4, d.y, 0xc8a040, 1.4);
        else if (q.kind === "poor") box(d.x + 0.5, d.y, 0.7, 0.6, 0.5, 0x6a6660);
        else if (q.kind === "foreign") flag(d.x + 0.4, d.y, [0x2a8a7a, 0xa04a8a, 0xd8a020][id % 3]!, 1.6);
        else {
          const v = put(new THREE.CylinderGeometry(0.35, 0.3, 0.45, 10), q.trade === "tanner" ? 0x5a3a20 : 0x4a6a8a, d.x + 0.6, d.y + 0.3, 0.22);
          v.userData.trade = q.trade ?? "";
        }
      }
    }

    // ---- B8 the ruin along the road, and a cart of old stones ----
    if (co.ruin) {
      const rx = x1 + 5;
      const ry = y0 + 1;
      const walls = Math.max(1, Math.min(5, Math.ceil(co.ruin.stones / 5)));
      for (let k = 0; k < walls; k++) box(rx + (k % 3) * 1.1, ry + Math.floor(k / 3) * 1.2, 0.9, 0.4 + ((k * 37) % 5) * 0.15, 0.25, STONE);
      if (co.ruin.state === "squatters") for (let k = 0; k < 4; k++) put(new THREE.SphereGeometry(0.18 + k * 0.06, 6, 5), 0x9a9a9a, rx + 0.5, ry + 0.5, 1 + k * 0.45);
      else if (co.ruin.state === "beasts") flag(rx + 1.2, ry - 0.5, 0x3a1a1a, 2.2);
      else if (co.ruin.state === "bandits") flag(rx + 1.2, ry - 0.5, 0x101010, 2.2);
      else if (co.ruin.state === "settlers") for (let k = 0; k < 3; k++) tent(rx - 1 + k * 1.3, ry + 2.2);
    }
    if (co.carted) cart(x1 + 2, mid.y, STONE);

    // ---- B9 the sign of what the place is known for ----
    if (co.known) {
      post(mid.x - 0.6, mid.y - 0.6, 2);
      box(mid.x - 0.6, mid.y - 0.6, 0.9, 0.5, 0.06, KNOWN[co.known.kind] ?? 0xb08a50, 1.4);
    }

    // ---- E15 the court's colour and cut on the rich (and later the commons) ----
    if (fashion !== null) {
      for (let k = 0; k < 3; k++) {
        figure(hall.x - 0.8 + k * 0.6, hall.y + 0.8, fashion);
        if (co.fashion!.cut === "tall hennin") put(new THREE.ConeGeometry(0.08, 0.5, 6), fashion, hall.x - 0.8 + k * 0.6, hall.y + 0.8, 1.3);
      }
      if (co.fashion!.commons) for (let k = 0; k < 3; k++) figure(market.x - 1 + k * 0.5, market.y + 1.4, fashion);
    }

    // ---- E20 a farmer paying with a sack of grain ----
    if (co.inKind) {
      figure(hall.x + 1.2, hall.y + 1.6, 0x6a5a3a);
      box(hall.x + 1.5, hall.y + 1.6, 0.3, 0.35, 0.3, SACK, 0.4);
      figure(hall.x + 1.9, hall.y + 1.6, 0x3a3a5a);
    }

    // ---- V1 neighbours at the fair: greeted (green) or jeered (red) ----
    if (co.fair) {
      const fx = market.x + 2.5;
      const fy = market.y - 1.5;
      flag(fx, fy, co.fair.friendly ? 0x3a8a3a : 0xa02a2a);
      for (let k = 0; k < 3; k++) {
        figure(fx - 1 + k * 0.4, fy + 0.6, FOLK[k]!);
        figure(fx - 1 + k * 0.4, fy + (co.fair.friendly ? 1.1 : 1.6), FOLK[k + 3]!);
      }
    }

    // ---- V2 boundary stones, and staves at the stream ----
    if (co.quarrel) {
      const bx = x0 - 3;
      for (let k = 0; k < 4; k++) box(bx, y0 + k * 1.5, 0.3, 0.5, 0.3, 0xb0aaa0);
      if (co.quarrel.how === "fought")
        for (let k = 0; k < 3; k++) {
          figure(bx - 0.7, y0 + 1 + k * 0.6, FOLK[k]!);
          figure(bx + 0.7, y0 + 1 + k * 0.6, FOLK[k + 2]!);
          box(bx - 0.45, y0 + 1 + k * 0.6, 0.05, 1.2, 0.05, WOOD, 0.3);
          box(bx + 0.45, y0 + 1 + k * 0.6, 0.05, 1.2, 0.05, WOOD, 0.3);
        }
    }

    // ---- V3 a crowd chasing a ball between the villages, or two lines on a rope ----
    if (co.game) {
      const gx = mid.x;
      const gy = y1 + 4;
      if (co.game.kind === "football") {
        put(new THREE.SphereGeometry(0.2, 8, 6), 0xe8e0d0, gx, gy, 0.2);
        for (let k = 0; k < 10; k++) figure(gx + Math.cos(k * 0.63) * (0.8 + (k % 3) * 0.4), gy + Math.sin(k * 0.63) * (0.6 + (k % 2) * 0.4), FOLK[k % FOLK.length]!);
      } else {
        box(gx, gy, 5, 0.06, 0.06, 0xb09060, 0.6);
        for (let k = 0; k < 4; k++) {
          figure(gx - 2.3 + k * 0.4, gy, FOLK[k]!);
          figure(gx + 1.1 + k * 0.4, gy, FOLK[k + 2]!);
        }
      }
    }

    // ---- V4 the gate: shut with a bar and a camp outside, or refugees let in with bundles ----
    if (!co.gate.open) box(gate.x, gate.y, 1.8, 0.15, 0.15, WOOD, 0.9);
    if (co.camp) {
      const tents = Math.min(12, Math.max(2, Math.ceil(co.camp / 3)));
      for (let k = 0; k < tents; k++) tent(gate.x - 3 + (k % 6) * 1.2, gate.y + 2.5 + Math.floor(k / 6) * 1.3, k % 3 === 0 ? 0xb0a080 : CANVAS);
      if (night) put(new THREE.SphereGeometry(0.2, 6, 5), 0xff8030, gate.x, gate.y + 3.2, 0.15, 0.8);
    }
    if (co.took)
      for (let k = 0; k < Math.min(5, co.took); k++) {
        figure(gate.x - 0.8 + k * 0.4, gate.y - 1, FOLK[k % FOLK.length]!);
        bundle(gate.x - 0.8 + k * 0.4, gate.y - 1);
      }

    // ---- V5 goods piling at the border, the ban notice, a smuggler ----
    if (co.pile) {
      const px = x0 - 2;
      const py = y1 + 1;
      const bales = Math.min(12, Math.max(1, Math.ceil(co.pile.units / 3)));
      for (let k = 0; k < bales; k++) box(px + (k % 4) * 0.55, py + Math.floor(k / 8) * 0.55, 0.5, 0.4, 0.5, SACK, Math.floor((k % 8) / 4) * 0.4);
      post(px - 0.8, py, 1.5);
      box(px - 0.8, py + 0.06, 0.4, 0.5, 0.02, 0xe8e0c8, 0.9);
      if (co.smuggled && night) {
        figure(px - 1.6, py + 1, 0x2a2a2a);
        box(px - 1.8, py + 1, 0.3, 0.35, 0.3, SACK, 0.6);
      }
    }

    // ---- D4 guests arriving with bundles ----
    const house = buildings.find((b) => b.kind === "house");
    if (co.guests > 0 && house) {
      const d = door(house);
      for (let k = 0; k < Math.min(3, co.guests); k++) {
        figure(d.x + 0.5 + k * 0.4, d.y + 0.6, FOLK[(k + 1) % FOLK.length]!);
        bundle(d.x + 0.5 + k * 0.4, d.y + 0.6);
      }
      cart(d.x + 2, d.y + 1, SACK);
    }

    // ---- D6 street life ----
    if (co.street && !night) {
      for (let k = 0; k < co.street.performers; k++) {
        const jx = mid.x + 0.8 + k * 0.9;
        const jy = mid.y + 1.2;
        figure(jx, jy, [0xa02a2a, 0xc8a040, 0x2a6a2a][k % 3]!);
        for (let b = 0; b < 3; b++) put(new THREE.SphereGeometry(0.06, 6, 5), [0xe84a4a, 0xe8c84a, 0x4a8ae8][b]!, jx + (b - 1) * 0.15, jy, 1.3 + (b % 2) * 0.2);
      }
      for (let k = 0; k < Math.min(4, co.street.hawkers); k++) {
        figure(market.x - 1.5 + k * 0.8, market.y + 0.6, FOLK[k % FOLK.length]!);
        box(market.x - 1.5 + k * 0.8, market.y + 0.85, 0.4, 0.05, 0.25, WOOD, 0.6);
      }
      if (co.street.procession) {
        for (let k = 0; k < 6; k++) figure(mid.x - 3 + k * 0.6, mid.y - 1.8, k === 0 ? 0xe8e0d0 : FOLK[k % FOLK.length]!);
        flag(mid.x - 3.3, mid.y - 1.8, 0xc8a040, 2);
      }
    }
    if (co.brawl) {
      figure(inn.x + 0.6, inn.y + 0.6, 0x7a5a4a);
      figure(inn.x + 0.9, inn.y + 0.7, 0x5a6a7a);
      for (let k = 0; k < 4; k++) figure(inn.x + 0.75 + Math.cos(k * 1.6) * 1.1, inn.y + 0.65 + Math.sin(k * 1.6) * 0.8, FOLK[k]!);
    }
    if (co.lost) child(mid.x + 3, mid.y - 2.5, 0x8a7a5a);

    // ---- D7 servants carrying water to a rich house ----
    if (co.servants > 0) {
      const rich = co.quarters.find((q) => q.kind === "rich")?.homes.map((id) => byId.get(id)).find((b) => !!b) ?? buildings.find((b) => ["manor", "hall", "castle", "palace"].includes(b.kind ?? ""));
      const d = rich ? door(rich) : hall;
      for (let k = 0; k < Math.min(4, co.servants); k++) {
        figure(d.x - 0.6 - k * 0.6, d.y + 0.9, 0x5a5048);
        put(new THREE.CylinderGeometry(0.1, 0.08, 0.18, 8), WOOD, d.x - 0.45 - k * 0.6, d.y + 0.9, 0.35);
      }
    }

    // ---- M3 pockmarked survivors; a child abed with a fever ----
    for (let k = 0; k < Math.min(3, Math.ceil(co.scarred / 10)); k++) figure(market.x + 0.5 + k * 0.5, market.y - 1, FOLK[(k + 2) % FOLK.length]!, 0.9, 0xb08070);
    if (co.fevers > 0 && house) {
      const d = door(house);
      box(d.x - 1, d.y + 0.4, 0.9, 0.3, 0.5, 0xe8e0d0);
      const c = put(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), 0xc87a6a, d.x - 1, d.y + 0.4, 0.38);
      c.rotation.z = Math.PI / 2;
    }

    // ---- M4 what is on the table outside the tavern ----
    if (co.diet) {
      const tx = inn.x - 1.2;
      const ty = inn.y + 0.8;
      box(tx, ty, 1.4, 0.08, 0.7, WOOD, 0.6);
      for (const lx of [-0.6, 0.6]) post(tx + lx, ty, 0.6);
      const lean = co.diet.lean >= 0.3;
      const meat = !co.diet.fast && !lean;
      for (let k = 0; k < 3; k++) {
        put(new THREE.CylinderGeometry(0.14, 0.1, 0.08, 8), 0x8a7a6a, tx - 0.4 + k * 0.4, ty, 0.72);
        if (!lean || k === 0) put(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 8), k === 1 && meat ? 0x8a3a2a : co.diet.fast && k === 1 ? 0xb0b8c0 : 0x9a7a40, tx - 0.4 + k * 0.4, ty, 0.77);
      }
    }
  }
}
