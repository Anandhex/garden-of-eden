/**
 * What the scenes laid out in a place are built with (the modules defences.ts to needs.ts): where a scene has its ground (`spot`, from the
 * server's stage, so nothing stands on a street, a building or another scene), and the props they share, in simple geometry: stalls, tents,
 * carts, fires, fences, trees, boards, flags. Scenes set the stage only: people are never drawn here, the place's own tracked townsfolk
 * come and stand in them (the server's cast). Everything stands on the land: `settle` puts it back on the ground when new land comes in.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import { beast, type BeastKind, type BeastOpts, type Who } from "./beasts";
import type { IsoCtx } from "./ctx";
import { LEAVES, leavesAt, yearAt } from "./season";

export type Locale = NonNullable<Frame["map"]["locale"]>;
export type Building = NonNullable<Frame["plan"]>[number];
/** A scene's ground: its middle (the tile people's places are counted from, at its centre) and its size in tiles. */
export interface Ground {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const C = {
  wood: 0x7a5a3a,
  darkWood: 0x4e3a28,
  paleWood: 0xa9824f,
  rawWood: 0xc9a878,
  stone: 0x9a948a,
  darkStone: 0x6e6a62,
  paleStone: 0xc2bcb0,
  plaster: 0xd8ccb0,
  roof: 0x7a3b2a,
  thatch: 0xb08c48,
  iron: 0x4a4a52,
  gold: 0xd8b040,
  sack: 0xb89a6a,
  canvas: 0xd8cdb0,
  hay: 0xc8a850,
  paper: 0xeee4c8,
  soot: 0x1e1a18,
  leaf: 0x4a7a36,
  pine: 0x2f5434,
  earth: 0x6a5238,
  water: 0x3f7294,
  linen: 0xeeeadc,
  black: 0x18181c,
} as const;
/** The houses' and guilds' colours, picked by number. */
export const HOUSE = [0xb8202a, 0x1a3a8a, 0x1a6a2a, 0xc8a020, 0x7a2a8a, 0x2a7a7a];
export const houseColour = (i: number): number => HOUSE[((i % HOUSE.length) + HOUSE.length) % HOUSE.length]!;

/** A gable roof's shape: `w` along the ridge, `d` across, `h` high, its foot at the origin. */
function gable(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.5, 0).scale(w, h / 1.5, d / Math.sqrt(3));
}

export abstract class Scenery {
  protected readonly group = new THREE.Group();
  private key = "";
  private mats = new Map<string, THREE.MeshLambertMaterial>();
  protected plan: readonly Building[] = [];
  protected byId = new Map<number, Building>();

  constructor(protected readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  /** Start a redraw: true (with a clean slate) when what is drawn (`what`), the place or its stage changed and there is a stage to draw on. */
  protected begin(what: unknown, plan: readonly Building[]): boolean {
    const f = this.ctx.core.frame;
    const key = JSON.stringify([what ?? null, plan.length, f.stage ? f.stageKey : -1, this.ctx.origin, f.ambience.season, Math.round((f.ambience.turn ?? 0.5) * 4), this.alight, f.map?.locale?.mounts ?? null]);
    if (key === this.key) return false;
    this.key = key;
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    this.mats.clear();
    this.plan = plan;
    this.byId = new Map(plan.map((b) => [b.id, b]));
    return !!what && !!f.stage && plan.length > 0;
  }

  /** Are camp fires burning now (dark, cold, or a meal to cook: the server says)? */
  protected get alight(): boolean {
    return this.ctx.core.frame.ambience.fires !== false;
  }

  /** The beasts someone brought to a scene (`locale.mounts`): who each one is. */
  protected mounts(scene: keyof NonNullable<Locale["mounts"]>): readonly Who[] {
    return this.ctx.core.frame.map?.locale?.mounts?.[scene] ?? [];
  }

  /** What of this scene the pointer can pick out (its beasts: `userData.who`). */
  get pickable(): THREE.Object3D[] {
    return this.group.children.filter((m) => m.userData.who);
  }

  /** The land came in or changed: put everything back on it. */
  settle(): void {
    for (const m of this.group.children) {
      const u = m.userData as { gx?: number; gy?: number; up?: number; drape?: boolean };
      if (u.gx === undefined || u.gy === undefined) continue;
      if (u.drape) this.drape(m as THREE.Mesh, u.gx, u.gy, u.up ?? 0);
      else m.position.y = this.ctx.height.at(u.gx, u.gy) + (u.up ?? 0);
    }
  }

  // ---------- where ----------

  /** A scene's ground on the stage, or null where the place has none for it. */
  protected spot(id: string): Ground | null {
    const s = this.ctx.core.frame.stage?.spots[id];
    return s ? { x: s.x + (s.w >> 1) + 0.5, y: s.y + (s.h >> 1) + 0.5, w: s.w, h: s.h } : null;
  }

  /** A building's door (its tile's middle), or the middle of its front. */
  protected door(b: Building): { x: number; y: number } {
    return b.door ? { x: b.door.x + 0.5, y: b.door.y + 0.5 } : { x: b.x + b.w / 2, y: b.y + b.h - 0.5 };
  }

  protected doorOf(id: number | undefined): { x: number; y: number } | null {
    const b = id === undefined ? undefined : this.byId.get(id);
    return b ? this.door(b) : null;
  }

  protected doorAt(...kinds: string[]): { x: number; y: number } | null {
    for (const k of kinds) {
      const b = this.plan.find((x) => x.kind === k);
      if (b) return this.door(b);
    }
    return null;
  }

  // ---------- shapes ----------

  protected mat(color: number, glow = 0): THREE.MeshLambertMaterial {
    const k = `${color}|${glow}`;
    let m = this.mats.get(k);
    if (!m) this.mats.set(k, (m = new THREE.MeshLambertMaterial({ color, emissive: glow })));
    return m;
  }

  /** A shape at tile (x, y), its own middle `up` over the ground there. */
  protected put(g: THREE.BufferGeometry, color: number, x: number, y: number, up: number, glow = 0): THREE.Mesh {
    const m = new THREE.Mesh(g, this.mat(color, glow));
    m.position.set(x - this.ctx.origin.x, this.ctx.height.at(x, y) + up, y - this.ctx.origin.y);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData = { gx: x, gy: y, up };
    this.group.add(m);
    return m;
  }

  /** A box standing `up` over the ground, `w` across, `h` high, `d` deep. */
  protected box(x: number, y: number, w: number, h: number, d: number, color: number, up = 0, turn = 0): THREE.Mesh {
    const m = this.put(new THREE.BoxGeometry(w, h, d), color, x, y, up + h / 2);
    m.rotation.y = turn;
    return m;
  }

  protected cyl(x: number, y: number, r: number, h: number, color: number, up = 0, top = r, sides = 9): THREE.Mesh {
    return this.put(new THREE.CylinderGeometry(top, r, h, sides), color, x, y, up + h / 2);
  }

  /** A bare bough of a tree `h` high, out towards `turn`. */
  private limb(x: number, y: number, h: number, turn: number): void {
    this.put(new THREE.CylinderGeometry(0.008 * h, 0.022 * h, h * 0.45, 5).translate(0, h * 0.225, 0).rotateZ(0.55).rotateY(turn), 0x55443a, x, y, h * 0.42);
  }

  protected cone(x: number, y: number, r: number, h: number, color: number, up = 0, sides = 7, glow = 0): THREE.Mesh {
    return this.put(new THREE.ConeGeometry(r, h, sides), color, x, y, up + h / 2, glow);
  }

  protected ball(x: number, y: number, r: number, color: number, up: number, glow = 0): THREE.Mesh {
    return this.put(new THREE.IcosahedronGeometry(r, 1), color, x, y, up, glow);
  }

  protected wheel(x: number, y: number, r: number, color: number = C.darkWood, up = r): THREE.Mesh {
    return this.put(new THREE.CylinderGeometry(r, r, 0.08, 12).rotateX(Math.PI / 2), color, x, y, up);
  }

  protected post(x: number, y: number, h: number, color: number = C.darkWood, r = 0.06): THREE.Mesh {
    return this.box(x, y, r * 2, h, r * 2, color);
  }

  /** A gable roof over (x, y), its eaves `up` high. */
  protected roof(x: number, y: number, w: number, d: number, h: number, color: number, up: number): THREE.Mesh {
    return this.put(gable(w, h, d), color, x, y, up);
  }

  /** A patch of ground of another colour, lying on the land. */
  protected patch(x: number, y: number, w: number, h: number, color: number, up = 0.02): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))).rotateX(-Math.PI / 2);
    const m = this.put(g, color, x, y, 0);
    m.castShadow = false;
    m.userData.up = up;
    m.userData.drape = true;
    this.drape(m, x, y, up);
    return m;
  }

  private drape(m: THREE.Mesh, x: number, y: number, up: number): void {
    const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    m.position.y = 0;
    for (let i = 0; i < p.count; i++) p.setY(i, this.ctx.height.at(x + p.getX(i), y + p.getZ(i)) + up);
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
  }

  /** Turn a flat thing (a flag's cloth, a sheet) to the camera as it turns. */
  protected faceCamera(m: THREE.Mesh): THREE.Mesh {
    m.rotation.y = this.ctx.yaw;
    m.onBeforeRender = () => {
      if (m.rotation.y === this.ctx.yaw) return;
      m.rotation.y = this.ctx.yaw;
      m.updateMatrixWorld();
    };
    return m;
  }

  // ---------- props ----------

  /** A flag on a pole, its cloth turned to the camera. */
  protected flag(x: number, y: number, color: number, h = 2, size = 1): void {
    this.cyl(x, y, 0.035, h, C.darkWood, 0, 0.03, 5);
    const g = new THREE.PlaneGeometry(0.55 * size, 0.4 * size).translate(0.29 * size, 0, 0);
    const m = this.put(g, color, x, y, h - 0.22 * size);
    m.material = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    this.faceCamera(m);
  }

  /** A fire on the ground: burning while there is a reason for one (`alight`, or `lit` when the scene knows better), else its ashes. */
  protected fire(x: number, y: number, size = 1, lit = this.alight): void {
    this.put(new THREE.CylinderGeometry(0.34 * size, 0.38 * size, 0.03, 9), lit ? C.soot : 0x6a6560, x, y, 0.015).castShadow = false;
    for (const r of [0.5, -0.5]) this.box(x, y, 0.6 * size, 0.1 * size, 0.1 * size, lit ? C.darkWood : C.soot, 0, r);
    if (!lit) return;
    this.cone(x, y, 0.2 * size, 0.55 * size, 0xff7a1a, 0.06, 6, 0xd04000);
    this.cone(x, y, 0.1 * size, 0.32 * size, 0xffd060, 0.08, 6, 0xffa020);
  }

  protected smoke(x: number, y: number, n = 3, from = 1): void {
    for (let k = 0; k < n; k++) {
      const m = this.ball(x + k * 0.14, y - k * 0.1, 0.2 + k * 0.1, 0x6a6460, from + k * 0.5);
      m.castShadow = false;
    }
  }

  /** An iron basket of fire on a stand. */
  protected brazier(x: number, y: number): void {
    this.cyl(x, y, 0.05, 0.6, C.iron, 0, 0.05, 5);
    this.cyl(x, y, 0.16, 0.24, C.iron, 0.55, 0.26);
    this.cone(x, y, 0.17, 0.42, 0xff7a1a, 0.76, 6, 0xd04000);
  }

  protected tree(x: number, y: number, h: number, crown: number = C.leaf): void {
    this.cyl(x, y, 0.05 + h * 0.035, h * 0.5, 0x5a4030, 0, 0.04 + h * 0.025, 6);
    // Its crown is the season's (N114): turned in autumn, none in winter.
    const own = Math.abs(Math.sin(x * 12.99 + y * 78.23));
    const leaves = leavesAt(yearAt(this.ctx.core.frame.ambience), own, (own * 7.3) % 1);
    if (leaves === "bare") {
      for (let k = 0; k < 5; k++) this.limb(x, y, h, k * 1.26 + own * 6);
      return;
    }
    crown = LEAVES[leaves] ?? crown;
    this.ball(x, y, 0.14 + h * 0.24, crown, h * 0.66);
    this.ball(x + h * 0.12, y + h * 0.06, 0.1 + h * 0.16, crown, h * 0.54);
  }

  protected pine(x: number, y: number, h = 2.4): void {
    this.cyl(x, y, 0.1, h * 0.35, 0x5a4030, 0, 0.08, 5);
    this.cone(x, y, h * 0.27, h * 0.5, C.pine, h * 0.25);
    this.cone(x, y, h * 0.19, h * 0.42, C.pine, h * 0.55);
  }

  protected stump(x: number, y: number, burned = false): void {
    this.cyl(x, y, 0.2, 0.24, burned ? C.soot : 0x6a4c34, 0, 0.17);
    this.cyl(x, y, 0.15, 0.02, burned ? 0x2a2420 : 0xc8a070, 0.24);
  }

  /** A ridge tent, its opening to the south. */
  protected tent(x: number, y: number, color: number = C.canvas, r = 0.9): void {
    this.put(gable(r * 1.7, r * 1.15, r * 1.5).rotateY(Math.PI / 2), color, x, y, 0);
    this.put(gable(0.03, r * 0.72, r * 0.6).rotateY(Math.PI / 2), 0x241c16, x, y + r * 0.86, 0);
  }

  /** A round tent with a pointed top, in two colours (a tourney's, a lord's). */
  protected pavilion(x: number, y: number, color: number, trim: number): void {
    this.cyl(x, y, 0.8, 1, color, 0, 0.75, 10);
    this.cone(x, y, 0.95, 0.8, trim, 1, 10);
    this.box(x, y + 0.77, 0.4, 0.75, 0.06, 0x241c16);
    this.flag(x, y, trim, 2.3, 0.7);
  }

  protected crate(x: number, y: number, up = 0, s = 0.5): void {
    this.box(x, y, s, s * 0.85, s, 0x8b6a43, up);
    this.box(x, y, s * 1.04, 0.06, s * 1.04, C.darkWood, up + s * 0.38);
  }

  protected sack(x: number, y: number, up = 0, color: number = C.sack): void {
    this.cyl(x, y, 0.2, 0.34, color, up, 0.13, 7);
    this.ball(x, y, 0.08, color, up + 0.38);
  }

  protected barrel(x: number, y: number, up = 0): void {
    this.cyl(x, y, 0.22, 0.5, C.wood, up, 0.22, 10);
    for (const h of [0.08, 0.38]) this.cyl(x, y, 0.235, 0.05, C.iron, up + h, 0.235, 10);
  }

  /** A cart with its shafts to the west: loaded in a colour, or empty; `down` with a wheel gone, `over` on its side. */
  protected cart(x: number, y: number, load: number | null, how: "up" | "down" | "over" = "up"): void {
    if (how === "over") {
      this.box(x, y, 1.5, 0.12, 0.9, C.darkWood, 0.35).rotation.x = 1.25;
      this.wheel(x - 0.45, y + 0.35, 0.33, C.darkWood, 0.55);
      this.put(new THREE.CylinderGeometry(0.33, 0.33, 0.08, 12), C.darkWood, x + 1, y + 0.6, 0.05);
      for (const [dx, dy] of [[-0.3, 0.9], [0.35, 1.1], [0.8, -0.5]] as const) this.sack(x + dx, y + dy);
      return;
    }
    const bed = this.box(x, y, 1.5, 0.1, 0.85, C.wood, 0.42);
    if (how === "down") bed.rotation.x = 0.28;
    for (const dy of [-0.42, 0.42]) this.box(x, y + dy, 1.5, 0.22, 0.06, C.darkWood, 0.5);
    this.wheel(x + 0.1, y - 0.5, 0.36);
    if (how === "up") this.wheel(x + 0.1, y + 0.5, 0.36);
    else this.put(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12), C.darkWood, x + 0.5, y + 1, 0.05);
    for (const dy of [-0.3, 0.3]) this.box(x - 1.1, y + dy, 0.8, 0.06, 0.06, C.darkWood, 0.4);
    if (load !== null) {
      this.box(x + 0.15, y, 1.1, 0.34, 0.68, load, 0.52);
      this.box(x - 0.1, y, 0.5, 0.24, 0.5, load, 0.86);
    }
  }

  /** A household's things on a small cart: a rolled bed, a chest, a stool upside down. */
  protected handcart(x: number, y: number): void {
    this.box(x, y, 0.95, 0.08, 0.6, C.wood, 0.34);
    for (const dy of [-0.36, 0.36]) this.wheel(x, y + dy, 0.27);
    this.box(x + 0.15, y, 0.45, 0.3, 0.45, 0x7a5028, 0.42);
    this.put(new THREE.CylinderGeometry(0.15, 0.15, 0.55, 8).rotateX(Math.PI / 2), 0xb8a888, x - 0.25, y, 0.57);
    for (const dy of [-0.2, 0.2]) this.box(x - 0.8, y + dy, 0.7, 0.05, 0.05, C.darkWood, 0.36);
  }

  /** A market stall: a counter of goods under an awning on four posts. */
  protected stall(x: number, y: number, cloth: number, goods = 0xb05a30, w = 1.5, stock = 0.5): void {
    this.box(x, y, w, 0.62, 0.55, C.wood);
    this.box(x, y, w + 0.08, 0.06, 0.65, C.paleWood, 0.62);
    // As much on the counter as there is to sell (N123).
    const n = Math.max(1, Math.min(6, Math.round(stock * 6)));
    for (let k = 0; k < n; k++) this.ball(x - w / 3 + ((k % 3) * w) / 3, y + (n > 3 ? (k < 3 ? 0.12 : -0.14) : 0), 0.13, k % 2 ? 0x6a8a3a : goods, 0.76);
    for (const [dx, dy, h] of [[-1, -1, 1.75], [1, -1, 1.75], [-1, 1, 1.5], [1, 1, 1.5]] as const) this.post(x + (dx * w) / 2, y + dy * 0.42, h, C.darkWood, 0.035);
    for (let k = 0; k < 5; k++) this.box(x - w / 2 + (w * (k + 0.5)) / 5, y, w / 5 + 0.03, 0.05, 1.15, k % 2 ? C.linen : cloth, 1.58).rotation.x = 0.27;
  }

  protected table(x: number, y: number, w = 1.2, d = 0.6): void {
    this.box(x, y, w, 0.07, d, C.paleWood, 0.55);
    for (const dx of [-1, 1]) this.box(x + dx * (w / 2 - 0.1), y, 0.08, 0.55, d - 0.12, C.darkWood);
  }

  protected bench(x: number, y: number, w = 1.2, d = 0.28): void {
    this.box(x, y, w, 0.07, d, C.paleWood, 0.3);
    for (const dx of [-1, 1]) this.box(x + dx * (w / 2 - 0.1), y, 0.08, 0.3, d - 0.05, C.darkWood);
  }

  /** A post-and-rail fence from one point to another. */
  protected fence(x0: number, y0: number, x1: number, y1: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / 1.3));
    const turn = -Math.atan2(y1 - y0, x1 - x0);
    for (let k = 0; k <= n; k++) this.post(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, 0.8, C.darkWood, 0.05);
    for (let k = 0; k < n; k++) for (const up of [0.32, 0.62]) this.box(x0 + ((x1 - x0) * (k + 0.5)) / n, y0 + ((y1 - y0) * (k + 0.5)) / n, len / n, 0.06, 0.05, C.wood, up, turn);
  }

  /** A notice on a post. */
  protected notice(x: number, y: number, color: number = C.paper, torn = false): void {
    this.post(x, y, 1.3);
    const s = this.box(x, y + 0.08, 0.5, 0.55, 0.03, color, torn ? 0.02 : 0.75);
    if (torn) s.rotation.set(-1.4, 0, 0.5);
  }

  /** A small house: walls, a gable roof, a door to the south. */
  protected house(x: number, y: number, w: number, d: number, h: number, wall: number, roof: number): void {
    this.box(x, y, w, h, d, wall);
    this.roof(x, y, w + 0.3, d + 0.5, Math.min(1.4, d * 0.55), roof, h);
    this.box(x, y + d / 2 + 0.02, 0.5, Math.min(1, h * 0.65), 0.05, 0x3a2a1c);
  }

  /** Scaffold poles and planks round a block `w` by `d`, `h` high. */
  protected scaffold(x: number, y: number, w: number, d: number, h: number): void {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) this.post(x + (dx * (w + 0.4)) / 2, y + (dy * (d + 0.4)) / 2, h + 0.4, C.paleWood, 0.045);
    for (let up = 0.9; up < h + 0.3; up += 0.9) {
      this.box(x, y + (d + 0.4) / 2, w + 0.6, 0.06, 0.3, C.rawWood, up);
      this.box(x - (w + 0.4) / 2, y, 0.3, 0.06, d + 0.4, C.rawWood, up);
    }
  }

  /** A rail with saddled horses tied to it. */
  protected horses(x: number, y: number, n: number, tint = 0x5a4a3a, whose: readonly Who[] = []): void {
    if (n <= 0) return;
    this.fence(x - n * 0.65, y - 0.5, x + n * 0.65, y - 0.5);
    for (let k = 0; k < n; k++) {
      const who = whose[k];
      this.beast(x - ((n - 1) * 1.3) / 2 + k * 1.3, y + 0.1, "horse", 1.35, tint, who ? { who } : {});
    }
  }

  protected beast(x: number, y: number, kind: BeastKind, len: number, tint: number, opts: BeastOpts = {}): THREE.Mesh {
    const m = beast(this.ctx, this.group, x, y, kind, len, tint, opts);
    Object.assign(m.userData, { gx: x, gy: y, up: 0 });
    return m;
  }
}
