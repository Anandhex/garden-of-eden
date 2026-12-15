/**
 * Land and animals (N102) in the 2.5D view, in simple shapes from the frame's `locale.husbandry`: cattle in the fields, dead ones on their
 * sides and a fire of burning carcasses for a murrain, rats at the granary, a brown blighted field (X1); an ox at the plough for each
 * household that keeps one, horses in a railed paddock, a dog at the gate of its home, a cat on the step (X2); stumps where the forest edge
 * was and a new field beyond them, scrub and young birches on abandoned fields, a flood's water over the low field (X3); fallow strips with
 * grazing sheep, none when the land is forced (X4); snow lying in white patches in a cold decade's late spring and early autumn (X6);
 * tracks in a ring round the traps, and eyes in the dark for a bold band (X7); the mine head with a cart and spoil, a boom's tents, or the
 * mouth boarded up when worked out (X8); wolves at the village edge in the snow (X9); crowds at the tavern door in the rain, at the water in
 * the heat, children sledding in the snow (X10); the gates shut at dusk, a lantern hurrying to the inn by night (X11); young trees in rows
 * growing taller each year into an orchard, vines on stakes, a hedge, black stumps where one was burned (X12). Redrawn only when it or the
 * place changes.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";

type Husbandry = NonNullable<NonNullable<Frame["map"]["locale"]>["husbandry"]>;
type Building = NonNullable<Frame["buildings"]>[number];

const mat = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
const FOLK = [0x6a5e50, 0x5a6a7a, 0x7a5a4a, 0x4a5a3a, 0x8a7a5a, 0x5a4a6a];
const HIDE = [0x6a4a2a, 0xd8d0c0, 0x2a2018, 0x8a5a3a];
const HORSE = [0x5a3a22, 0x2a2018, 0x8a6a4a, 0xb0a890];

export class IsoHusbandry {
  private group = new THREE.Group();
  private key = "";

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(hu: Husbandry | undefined, buildings: readonly Building[], night: boolean, winter: boolean): void {
    const key = JSON.stringify([hu ?? null, buildings.length, this.ctx.origin, night, winter]);
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    if (!hu || buildings.length === 0) return;
    const byId = new Map(buildings.map((b) => [b.id, b]));
    const o = this.ctx.origin;
    const put = (g: THREE.BufferGeometry, color: number, x: number, y: number, up: number, glow = 0) => {
      const m = new THREE.Mesh(g, mat(color, glow));
      m.position.set(x - o.x, this.ctx.height.at(x, y) + up, y - o.y);
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    const door = (b: Building) => (b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h + 0.2 });
    const figure = (x: number, y: number, coat: number, h = 0.9) => {
      put(new THREE.CylinderGeometry(0.11, 0.16, h, 6), coat, x, y, h / 2);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0xd8b898, x, y, h + 0.1);
    };
    const post = (x: number, y: number, h: number, color = 0x5a4030) => put(new THREE.BoxGeometry(0.12, h, 0.12), color, x, y, h / 2);
    // A four-legged beast as two boxes (body, head): cow, ox, horse, sheep, dog, wolf by size and colour.
    const beast = (x: number, y: number, len: number, high: number, color: number, lying = false) => {
      const body = put(new THREE.BoxGeometry(len, high * 0.55, high * 0.5), color, x, y, lying ? high * 0.28 : high * 0.7);
      if (lying) body.rotation.x = Math.PI / 2;
      put(new THREE.BoxGeometry(len * 0.3, high * 0.35, high * 0.35), color, x + len * 0.6, y, lying ? high * 0.25 : high * 0.95);
      if (!lying) for (const dx of [-len * 0.35, len * 0.35]) put(new THREE.BoxGeometry(0.07, high * 0.5, 0.07), color, x + dx, y, high * 0.25);
    };
    const tree = (x: number, y: number, h: number, crown = 0x3a6a2a) => {
      put(new THREE.CylinderGeometry(0.05 + h * 0.03, 0.07 + h * 0.04, h * 0.5, 5), 0x5a4030, x, y, h * 0.25);
      put(new THREE.SphereGeometry(0.2 + h * 0.25, 6, 5), crown, x, y, h * 0.6);
    };
    const stump = (x: number, y: number, burned = false) => put(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 6), burned ? 0x1e1a18 : 0x8a6a4a, x, y, 0.11);
    const patch = (x: number, y: number, w: number, h: number, color: number, up = 0.015) => put(new THREE.BoxGeometry(w, 0.03, h), color, x, y, up);
    const fire = (x: number, y: number) => {
      put(new THREE.SphereGeometry(0.22, 6, 5), 0xff6a20, x, y, 0.15, 0xff4000);
      for (let k = 0; k < 3; k++) put(new THREE.SphereGeometry(0.25 + k * 0.12, 6, 5), 0x4a4644, x + k * 0.15, y - k * 0.1, 1.2 + k * 0.6);
    };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of buildings) {
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    }
    const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const at = (kind: string) => {
      const b = buildings.find((x) => x.kind === kind);
      return b ? door(b) : null;
    };
    const granary = at("granary") ?? at("barn") ?? at("market") ?? { x: mid.x + 2, y: mid.y };
    const inn = at("inn") ?? at("tavern") ?? { x: mid.x + 1, y: mid.y + 1.5 };
    // The fields: south of the houses (as N101's burned fields), the forest edge to the west, the water to the east.
    const fx = x0 - 2;
    const fy = y1 + 4;

    // ---- X1 cattle in the field; a murrain's dead and the carcass fire; rats at the granary; a blighted field ----
    const dead = hu.pest?.kind === "murrain" ? Math.min(hu.pest.dead, 6) : 0;
    for (let k = 0; k < Math.min(8, hu.cattle); k++) beast(fx + 1 + (k % 4) * 1.4, fy + 3.5 + Math.floor(k / 4) * 1.1, 0.9, 0.8, HIDE[k % HIDE.length]!);
    for (let k = 0; k < dead; k++) beast(fx + 1.5 + k * 1.2, fy + 6, 0.9, 0.8, 0x5a4a3a, true);
    if (hu.pest?.burning) fire(fx + 8.5, fy + 6.2);
    if (hu.pest?.kind === "rats") for (let k = 0; k < 6; k++) put(new THREE.BoxGeometry(0.22, 0.09, 0.09), 0x3a3430, granary.x - 0.8 + k * 0.32, granary.y + 0.3 + (k % 2) * 0.25, 0.05);
    if (hu.pest?.kind === "blight" || hu.pest?.kind === "locusts") {
      patch(fx + 4, fy, 5, 2.4, hu.pest.kind === "locusts" ? 0x7a7a3a : 0x5a4a2a, 0.02);
      if (hu.pest.kind === "locusts") for (let k = 0; k < 14; k++) put(new THREE.SphereGeometry(0.05, 4, 3), 0x6a6a2a, fx + 2 + (k % 7) * 0.6, fy - 0.5 + Math.floor(k / 7) * 0.5, 1.6 + (k % 3) * 0.3);
    }

    // ---- X2 oxen at the plough, horses in a paddock, dogs at the gate, cats on the step ----
    hu.oxen.forEach((lot, k) => {
      const ox = fx + 7 + k * 2.6;
      const oy = fy + 1.2;
      beast(ox, oy, 1.1, 0.95, 0x6a4a2a);
      put(new THREE.BoxGeometry(0.9, 0.08, 0.08), 0x5a4030, ox - 0.9, oy, 0.5).rotation.z = 0.3;
      figure(ox - 1.6, oy, FOLK[(lot ?? k) % FOLK.length]!);
    });
    if (hu.horses > 0) {
      const px = x1 + 2;
      const py = mid.y - 3;
      for (let k = 0; k < 4; k++) post(px + k * 1.2, py, 0.8);
      for (let k = 0; k < 4; k++) post(px + k * 1.2, py + 3, 0.8);
      put(new THREE.BoxGeometry(3.6, 0.06, 0.06), 0x6a5040, px + 1.8, py, 0.7);
      put(new THREE.BoxGeometry(3.6, 0.06, 0.06), 0x6a5040, px + 1.8, py + 3, 0.7);
      for (let k = 0; k < hu.horses; k++) beast(px + 0.6 + (k % 3) * 1.2, py + 0.8 + Math.floor(k / 3) * 1.2, 1.1, 1.2, HORSE[k % HORSE.length]!);
    }
    for (const lot of hu.dogs) {
      const b = byId.get(lot);
      if (!b) continue;
      const d = door(b);
      beast(d.x + 0.5, d.y + 0.4, 0.45, 0.4, 0x6a5a40);
    }
    for (const lot of hu.cats) {
      const b = byId.get(lot);
      if (!b) continue;
      const d = door(b);
      put(new THREE.SphereGeometry(0.11, 6, 5), 0x8a6a40, d.x - 0.4, d.y + 0.15, 0.1);
      put(new THREE.SphereGeometry(0.07, 6, 5), 0x8a6a40, d.x - 0.32, d.y + 0.15, 0.24);
    }

    // ---- X3 stumps at the forest edge and new fields; scrub on abandoned fields; the flood ----
    const ex = x0 - 6;
    if (hu.stumps || hu.newFields > 0) {
      for (let k = 0; k < (hu.stumps ? 7 : 3); k++) stump(ex + (k % 3) * 0.9, mid.y - 3 + k * 0.8);
      for (let k = 0; k < Math.min(4, hu.newFields); k++) patch(ex - 1.5, mid.y - 3 + k * 1.8, 2.2, 1.5, 0x8a7a4a);
      for (let k = 0; k < 5; k++) tree(ex - 4.5, mid.y - 4 + k * 1.6, 2.2, 0x2a5a22);
    }
    if (hu.scrub > 0) {
      const n = Math.ceil(hu.scrub * 8);
      patch(x1 + 3, y1 + 4, 4, 3, 0x6a7a3a);
      for (let k = 0; k < n; k++) {
        if (k % 2 === 0) put(new THREE.SphereGeometry(0.25, 5, 4), 0x4a5a2a, x1 + 1.5 + (k % 4) * 1, y1 + 3 + Math.floor(k / 4) * 1, 0.2);
        else tree(x1 + 1.5 + (k % 4) * 1, y1 + 3 + Math.floor(k / 4) * 1, 0.6 + hu.scrub * 1.4, 0x5a7a3a);
      }
    }
    if (hu.flooded) patch(fx + 4, fy + 1.5, 7, 3, 0x4a6a8a, 0.04);

    // ---- X4 fallow strips with grazing sheep (none when the land is forced) ----
    if (hu.fallow && !hu.fallow.forced) {
      const strips = Math.min(4, Math.max(1, Math.round(hu.fallow.strips / 3)));
      for (let k = 0; k < strips; k++) {
        const sx = fx + 12 + k * 1.6;
        patch(sx, fy + 1, 1.3, 4, 0x7a9a4a);
        for (let j = 0; j < 2; j++) beast(sx - 0.2 + j * 0.4, fy + 0.2 + j * 1.6, 0.5, 0.45, 0xe8e4d8);
      }
    }

    // ---- X6 snow lying longer in a cold decade (the white cover shows in winter itself) ----
    if (hu.snow && !winter) for (let k = 0; k < 10; k++) patch(x0 - 3 + (k % 5) * ((x1 - x0 + 6) / 5), y0 - 2 + Math.floor(k / 5) * (y1 - y0 + 4), 2.2, 1.6, 0xf0f2f6, 0.03);

    // ---- X7 tracks circling the traps; a bold band's eyes at night ----
    if (hu.wary) {
      const cx = x0 - 3;
      const cy = y0 - 3;
      put(new THREE.TorusGeometry(0.35, 0.04, 4, 10), 0x7a7a82, cx, cy, 0.05).rotation.x = Math.PI / 2;
      for (let r = 0; r < hu.wary; r++) for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        put(new THREE.BoxGeometry(0.1, 0.02, 0.07), 0x3a3028, cx + Math.cos(a) * (1.4 + r * 0.5), cy + Math.sin(a) * (1.4 + r * 0.5), 0.02);
      }
    }
    if (hu.bold && night) for (let k = 0; k < 3; k++) put(new THREE.SphereGeometry(0.05, 4, 3), 0xffe060, x0 - 4 + k * 0.6, y1 + 1, 0.6, 0xffc020);

    // ---- X8 the mine head: busy, failing or boarded up; a boom's tents; bad air ----
    if (hu.mine) {
      const mx = x1 + 6;
      const my = y0 - 3;
      put(new THREE.BoxGeometry(1.8, 1.4, 1.2), 0x5a5048, mx, my, 0.7);
      put(new THREE.BoxGeometry(1.0, 1.0, 0.06), 0x14100c, mx, my + 0.62, 0.5);
      if (hu.mine.state === "out") for (const h of [0.3, 0.6, 0.9]) put(new THREE.BoxGeometry(1.2, 0.12, 0.05), 0x7a5a3a, mx, my + 0.66, h).rotation.z = 0.15;
      else {
        put(new THREE.ConeGeometry(0.9, 0.8, 6), 0x6a6058, mx + 2, my, 0.4);
        put(new THREE.BoxGeometry(0.7, 0.4, 0.5), 0x5a4030, mx + 0.6, my + 1.4, 0.3);
        if (hu.mine.state === "working") figure(mx - 0.8, my + 1.2, 0x4a4a4a);
      }
      if (hu.mine.boom) for (let k = 0; k < 6; k++) put(new THREE.ConeGeometry(0.6, 0.9, 6), [0xc8b898, 0xa89878, 0xd8c8a8][k % 3]!, mx - 2 + (k % 3) * 1.4, my + 2.5 + Math.floor(k / 3) * 1.4, 0.45);
      if (hu.mine.badAir) put(new THREE.SphereGeometry(0.5, 6, 5), 0x9aa07a, mx, my + 0.9, 1.6);
    }

    // ---- X9 wolves at the edge of the village in the snow ----
    if (hu.door) {
      const big = hu.door.kind === "bear";
      for (let k = 0; k < Math.min(6, hu.door.n); k++) beast(x0 - 2.5 - (k % 3) * 0.9, y0 + 1 + k * 0.8, big ? 1.2 : 0.75, big ? 1.0 : 0.55, big ? 0x3a2a1a : 0x6a6a6a);
      patch(x0 - 3.5, y0 + 2.5, 3.5, 5, 0xf0f2f6, 0.02);
    }

    // ---- X10 crowds by the weather: the tavern in the rain, the water in the heat, sledding in the snow ----
    if (hu.crowds) {
      for (let k = 0; k < hu.crowds.tavern; k++) figure(inn.x - 1 + (k % 4) * 0.45, inn.y + 0.5 + Math.floor(k / 4) * 0.45, FOLK[k % FOLK.length]!, 0.85);
      if (hu.crowds.river > 0) {
        const rx = x1 + 3;
        const ry = mid.y + 2;
        patch(rx + 1, ry, 2.5, 5, 0x4a7a9a, 0.03);
        for (let k = 0; k < hu.crowds.river; k++) figure(rx - 0.4 + (k % 2) * 0.5, ry - 2 + k * 0.6, FOLK[k % FOLK.length]!, 0.8);
      }
      if (hu.crowds.sled > 0) {
        const hx = x0 - 1;
        const hy = y0 - 4;
        put(new THREE.ConeGeometry(2.4, 1.2, 8), 0xf0f2f6, hx, hy, 0.6);
        for (let k = 0; k < hu.crowds.sled; k++) {
          const a = (k / hu.crowds.sled) * Math.PI * 2;
          const sx = hx + Math.cos(a) * 2.2;
          const sy = hy + Math.sin(a) * 2.2;
          put(new THREE.BoxGeometry(0.6, 0.08, 0.3), 0x7a5a3a, sx, sy, 0.1);
          figure(sx, sy, FOLK[k % FOLK.length]!, 0.55);
        }
      }
    }

    // ---- X11 the gates shut at dusk; a lantern hurrying to the inn at night (the roads otherwise empty) ----
    if (hu.night && night) {
      if (hu.night.gates) {
        const gx = x1 + 1;
        const gy = mid.y;
        for (const dy of [-0.9, 0.9]) post(gx, gy + dy, 2.0, 0x4a3a2a);
        put(new THREE.BoxGeometry(0.12, 1.7, 1.7), 0x5a4030, gx, gy, 0.85);
        put(new THREE.BoxGeometry(0.18, 0.18, 1.9), 0x3a2a1a, gx + 0.08, gy, 1.0);
      }
      if (hu.night.danger >= 0.3) {
        figure(inn.x + 2.5, inn.y + 1.5, 0x3a3a4a);
        put(new THREE.SphereGeometry(0.09, 6, 5), 0xffd070, inn.x + 2.7, inn.y + 1.5, 0.8, 0xffa020);
      }
    }

    // ---- X12 young trees growing into an orchard, vines on stakes, a hedge; black stumps where it burned ----
    hu.plantings.forEach((p, k) => {
      const b = byId.get(p.lot);
      const base = b ? { x: b.x + b.w + 0.8, y: b.y } : { x: x1 + 1 + k * 3, y: y0 - 6 };
      for (let j = 0; j < 6; j++) {
        const tx = base.x + (j % 3) * 0.9;
        const ty = base.y + Math.floor(j / 3) * 0.9;
        if (p.burned) stump(tx, ty, true);
        else if (p.kind === "orchard") tree(tx, ty, 0.5 + p.grown * 1.6, p.grown >= 1 ? 0x4a7a2a : 0x6a9a3a);
        else if (p.kind === "vineyard") {
          post(tx, ty, 0.5 + p.grown * 0.5);
          put(new THREE.SphereGeometry(0.1 + p.grown * 0.15, 5, 4), 0x4a6a2a, tx, ty, 0.4 + p.grown * 0.4);
        } else if (j < 3) put(new THREE.BoxGeometry(0.9, 0.3 + p.grown * 0.8, 0.4), 0x3a5a22, tx, base.y, (0.3 + p.grown * 0.8) / 2);
      }
    });
  }
}
