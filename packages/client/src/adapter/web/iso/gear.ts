/**
 * What people have with them in the 2.5D view, in small shapes: the thing in the hand (a spear, a basket, a torch, juggling balls), the
 * horse under a rider, the cart, coach or hand cart a party on the road brings. What someone holds is built on their figure (it turns
 * with it); the horse and the cart stand on the ground and follow them.
 */
import * as THREE from "three";
import { setUv, sheetMaterial, spriteGeometry, type Atlas } from "./atlas";
import { screenSide, type Dir } from "./camera";
import type { IsoCtx } from "./ctx";

/** Where the hand is on the figure, in tiles from the feet. */
const HAND = { x: 0.33, y: 0.45 };

/** The thing someone holds, or null for one that isn't known. */
export function heldThing(kind: string, colour: number): THREE.Group | null {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z = 0, turn = 0, shine = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, emissive: shine, side: THREE.DoubleSide }));
    m.position.set(HAND.x + x, HAND.y + y, z);
    m.rotation.z = turn;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const pole = (len: number, y: number, color = 0x9a7446, r = 0.022, turn = 0, x = 0) => add(new THREE.CylinderGeometry(r, r, len, 5), color, x, y, 0, turn);
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z = 0, turn = 0, shine = 0) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, turn, shine);
  /** The light it throws: a halo about it and a pool on the ground, fading to nothing at the edge (added to what is behind, so black is none). */
  const glow = (y: number, color: number) => {
    for (const [r, much, flat] of [[0.45, 0.5, false], [1.5, 0.5, true]] as const) {
      const geo = new THREE.CircleGeometry(r, 28);
      if (flat) geo.rotateX(-Math.PI / 2);
      const c = new THREE.Color(color).multiplyScalar(much);
      const cols = new Float32Array(geo.attributes.position!.count * 3);
      cols.set([c.r, c.g, c.b], 0);
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
      m.position.set(HAND.x, flat ? 0.04 : HAND.y + y, flat ? 0 : 0.08);
      g.add(m);
    }
  };
  const steel = 0xa8acb4;
  switch (kind) {
    case "spear":
      pole(1.6, 0.35);
      add(new THREE.ConeGeometry(0.05, 0.2, 5), steel, 0, 1.24);
      break;
    case "lance":
      pole(2.3, 0.6, 0xc8a878, 0.03, -0.25, 0.1);
      add(new THREE.PlaneGeometry(0.4, 0.2), colour, 0.58, 1.55);
      break;
    case "banner":
      pole(2, 0.55);
      add(new THREE.PlaneGeometry(0.55, 0.62), colour, 0.29, 1.2, 0.01);
      box(0.56, 0.05, 0.02, 0xf0d080, 0.29, 0.92, 0.015);
      break;
    case "staff":
    case "magestaff":
      pole(1.35, 0.22, 0x7a5a36, 0.028);
      break;
    case "sword":
    case "dagger": {
      const len = kind === "sword" ? 0.72 : 0.32;
      box(0.05, len, 0.02, steel, 0.06, 0.1 + len / 2, 0.02, -0.15);
      box(0.2, 0.035, 0.05, 0xb8943a, 0.02, 0.09, 0.02, -0.15);
      box(0.04, 0.14, 0.04, 0x4a3020, 0, 0.01, 0.02, -0.15);
      break;
    }
    case "whip":
      pole(0.9, 0.35, 0x7a5a36, 0.015, -0.5, 0.18);
      break;
    case "hoe":
    case "pick":
      pole(1.15, 0.2, 0x8a6a42, 0.025, -0.12);
      box(kind === "pick" ? 0.5 : 0.24, 0.07, 0.06, 0x7a7e86, kind === "pick" ? 0.07 : 0.14, 0.76, 0, -0.12);
      break;
    case "scythe":
      pole(1.3, 0.2, 0x8a6a42, 0.022, -0.2);
      box(0.62, 0.05, 0.03, steel, -0.2, -0.42, 0.03, 0.12);
      box(0.12, 0.035, 0.05, 0x6a4a2c, 0.06, 0.3, 0.02);
      break;
    case "rake":
      pole(1.25, 0.15, 0x9a7446, 0.02, -0.15);
      box(0.4, 0.04, 0.04, 0x7a5a36, -0.09, -0.46, 0.02);
      for (let k = 0; k < 5; k++) box(0.02, 0.09, 0.02, 0x7a5a36, -0.25 + k * 0.08, -0.51, 0.02);
      break;
    case "hammer":
      pole(0.42, 0.12, 0x8a6a42);
      box(0.2, 0.12, 0.1, 0x7a7e86, 0, 0.34);
      break;
    case "club":
      add(new THREE.CylinderGeometry(0.06, 0.03, 0.6, 7), 0x6a4a2c, 0.03, 0.24, 0, -0.2);
      break;
    case "torch":
      pole(0.6, 0.15, 0x6a4a2c, 0.028);
      add(new THREE.ConeGeometry(0.09, 0.28, 6), 0xff8a2a, 0, 0.56, 0, 0, 0xe05000);
      glow(0.56, 0xff8a3a);
      break;
    case "lantern":
      add(new THREE.TorusGeometry(0.06, 0.012, 5, 10), 0x4a4a50, 0, 0.02);
      box(0.14, 0.2, 0.14, 0xffc860, 0, -0.12, 0, 0, 0xd07818);
      box(0.17, 0.03, 0.17, 0x4a4a50, 0, -0.01);
      box(0.17, 0.03, 0.17, 0x4a4a50, 0, -0.23);
      glow(-0.12, 0xffb850);
      break;
    case "cloth":
      box(0.42, 0.3, 0.02, 0xb8a4c8, -0.2, 0.02, 0.05, 0.06);
      box(0.42, 0.04, 0.03, 0x8a6aa0, -0.2, 0.16, 0.05, 0.06);
      break;
    case "saw":
      box(0.5, 0.13, 0.02, steel, 0.12, 0.02, 0.03, -0.15);
      box(0.12, 0.15, 0.05, 0x8a6a42, -0.14, 0.06, 0.03, -0.15);
      break;
    case "pot":
      add(new THREE.SphereGeometry(0.13, 9, 7), 0xb0663a, -0.1, 0.08, 0.08);
      add(new THREE.CylinderGeometry(0.08, 0.06, 0.07, 9), 0x9a5630, -0.1, 0.21, 0.08);
      break;
    case "broom":
      pole(1.1, 0.12, 0x9a7446, 0.02, -0.12);
      add(new THREE.ConeGeometry(0.11, 0.28, 7), 0xc8a860, -0.08, -0.42, 0, -0.12);
      break;
    case "candle":
      box(0.045, 0.2, 0.045, 0xf6f0de, 0, 0.1);
      add(new THREE.SphereGeometry(0.045, 6, 5), 0xffd870, 0, 0.25, 0, 0, 0xffa020);
      break;
    case "cross":
      box(0.05, 0.42, 0.04, 0xe0b848, 0, 0.18);
      box(0.24, 0.05, 0.04, 0xe0b848, 0, 0.26);
      break;
    case "bell":
      box(0.05, 0.14, 0.05, 0x7a5a36, 0, 0.18);
      add(new THREE.CylinderGeometry(0.05, 0.12, 0.17, 8), 0xe0b040, 0, 0.03);
      break;
    case "bow": {
      add(new THREE.TorusGeometry(0.42, 0.022, 5, 12, 2.4), 0x7a5230, -0.22, 0.28, 0, -1.2);
      box(0.012, 0.78, 0.012, 0xe8e0cc, -0.07, 0.28);
      break;
    }
    case "ledger":
    case "book":
      box(0.24, 0.28, 0.05, kind === "book" ? 0x7a2a2a : 0x5a3a22, -0.12, 0.08, 0.03);
      box(0.2, 0.24, 0.055, 0xf0e8d0, -0.1, 0.08, 0.035);
      break;
    case "scroll":
      box(0.24, 0.3, 0.015, 0xf4ecd4, -0.12, 0.1, 0.04);
      for (const y of [-0.05, 0.25]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), 0xd8c89a, -0.12, y, 0.045, Math.PI / 2);
      break;
    case "bowl":
      add(new THREE.CylinderGeometry(0.12, 0.07, 0.08, 9), 0x9a7650, -0.08, 0.04, 0.06);
      break;
    case "bread":
      add(new THREE.SphereGeometry(0.1, 8, 6).scale(1.3, 0.75, 0.8), 0xb87a3a, -0.06, 0.08, 0.05);
      add(new THREE.SphereGeometry(0.06, 7, 5).scale(1.2, 0.5, 0.7), 0xe8c890, -0.12, 0.1, 0.09);
      break;
    case "mug":
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 8), 0xb08050, 0, 0.08, 0.03);
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 8), 0xf6f0de, 0, 0.16, 0.03);
      break;
    case "bucket":
      add(new THREE.CylinderGeometry(0.12, 0.09, 0.2, 9), 0x8a6238, 0, -0.18);
      add(new THREE.TorusGeometry(0.1, 0.012, 4, 10, Math.PI), 0x6a6a72, 0, -0.08);
      break;
    case "baby":
      // Swaddled, held against the chest.
      add(new THREE.CapsuleGeometry(0.08, 0.16, 4, 8).rotateZ(1.25), 0xe9e0cc, -0.14, 0.1, 0.06);
      add(new THREE.SphereGeometry(0.06, 8, 6), 0xe8cdb2, -0.02, 0.15, 0.08);
      break;
    case "basket":
      add(new THREE.CylinderGeometry(0.17, 0.12, 0.17, 9), 0xb89454, 0, -0.08, 0.02);
      add(new THREE.TorusGeometry(0.14, 0.018, 4, 10, Math.PI), 0x8a6a3a, 0, 0, 0.02);
      for (const [x, c] of [[-0.06, 0xc83a2a], [0.06, 0xe0c060]] as const) add(new THREE.SphereGeometry(0.06, 6, 5), c, x, 0.02, 0.03);
      break;
    case "sack":
      add(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1.2, 0.8), 0xc0a274, -0.12, 0.38, -0.1);
      box(0.08, 0.1, 0.08, 0xa88a5c, -0.02, 0.6, -0.06);
      break;
    case "chest":
      box(0.5, 0.28, 0.3, 0x7a5028, -0.3, 0.05, 0.16);
      box(0.52, 0.05, 0.32, 0x4a3018, -0.3, 0.14, 0.16);
      break;
    case "plank":
      box(1.5, 0.07, 0.16, 0xc9a878, -0.2, 0.5, -0.06, 0.08);
      break;
    case "purse":
      add(new THREE.SphereGeometry(0.09, 7, 6), 0x9a6a3a, 0, 0.02, 0.03);
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 8).rotateX(Math.PI / 2), 0xf0c850, 0.06, 0.12, 0.05);
      break;
    case "bottle":
      add(new THREE.CylinderGeometry(0.06, 0.07, 0.16, 8), 0x4a8a5a, 0, 0.1, 0.03);
      add(new THREE.CylinderGeometry(0.025, 0.03, 0.1, 6), 0x4a8a5a, 0, 0.23, 0.03);
      break;
    case "fish":
      add(new THREE.SphereGeometry(0.08, 7, 5).scale(1, 2.2, 0.5), 0xa8bcc8, 0, -0.08, 0.02);
      add(new THREE.ConeGeometry(0.08, 0.1, 3), 0x8aa0b0, 0, -0.28, 0.02);
      break;
    case "net":
      add(new THREE.PlaneGeometry(0.5, 0.5, 5, 5), 0xc8b88a, -0.05, 0.02, 0.03).material = new THREE.MeshLambertMaterial({ color: 0xc8b88a, wireframe: true });
      break;
    case "tray":
      box(0.52, 0.04, 0.26, 0x9a7446, -0.33, 0.06, 0.2);
      for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(0.05, 6, 5), [0xd8a050, 0xc83a2a, 0xe0c878, 0x7a9a3a][k]!, -0.5 + k * 0.11, 0.12, 0.2);
      break;
    case "lute":
      add(new THREE.SphereGeometry(0.16, 9, 7).scale(1, 1.2, 0.45), 0xc08a4a, -0.24, 0.1, 0.1, 0.7);
      box(0.05, 0.42, 0.04, 0x5a3a22, -0.03, 0.29, 0.1, -0.85);
      break;
    case "balls":
      g.userData.juggle = [0xe84a4a, 0xf0d050, 0x4a8ae8].map((c) => add(new THREE.SphereGeometry(0.06, 7, 6), c, -0.3, 0.7, 0.12));
      break;
    default:
      return null;
  }
  return g;
}

/** How each tool is worked: struck down, swept from side to side, or pushed to and fro (a net is hauled in, slowly). */
const WORKED: Record<string, "strike" | "sweep" | "push"> = { hoe: "strike", pick: "strike", hammer: "strike", scythe: "sweep", rake: "sweep", broom: "sweep", saw: "push", net: "push" };

/**
 * Someone standing at their work with a tool works it: raised and brought down, swung, or drawn to and fro, each in their own time.
 * `seed` is their own; the answer is how far they bend to it (0 upright, 1 at the stroke). Not at work: the tool is held still.
 */
export function workTool(g: THREE.Group, kind: string | undefined, atWork: boolean, now: number, seed: number): number {
  const way = atWork && kind ? WORKED[kind] : undefined;
  let turn = 0;
  let push = 0;
  let bend = 0;
  if (way) {
    const beat = (way === "strike" ? 1250 : way === "sweep" ? 1700 : kind === "net" ? 2100 : 800) * (0.88 + (seed % 25) / 100);
    const k = ((now + (seed % 9973)) % beat) / beat;
    if (way === "strike") {
      // Up slowly, down fast, and a moment's rest at the bottom.
      const up = k < 0.5 ? Math.sin((k / 0.5) * (Math.PI / 2)) : k < 0.64 ? 1 - (k - 0.5) / 0.14 : 0;
      const down = k < 0.5 ? 1 - k / 0.5 : k < 0.64 ? (k - 0.5) / 0.14 : 1;
      turn = 0.45 * up - 1.05 * down;
      bend = down;
    } else if (way === "sweep") {
      turn = Math.sin(k * Math.PI * 2) * 0.4;
      bend = 0.45 + 0.25 * Math.cos(k * Math.PI * 2);
    } else {
      push = Math.sin(k * Math.PI * 2) * 0.12;
      bend = 0.5;
    }
  }
  // About the hand, on whichever side it is.
  const side = g.scale.x < 0 ? -1 : 1;
  const a = turn * side;
  const [hx, hy] = [HAND.x * side, HAND.y];
  g.rotation.z = a;
  g.position.x = hx - (hx * Math.cos(a) - hy * Math.sin(a)) + push * side;
  g.position.y = hy - (hx * Math.sin(a) + hy * Math.cos(a));
  return bend;
}

/** Juggled balls, each a third of the way round after the last. */
export function juggle(g: THREE.Group, now: number): void {
  const balls = g.userData.juggle as THREE.Mesh[] | undefined;
  balls?.forEach((b, k) => {
    const t = (now / 900 + k / 3) % 1;
    b.position.x = -0.26 + 0.52 * (t < 0.5 ? t * 2 : 2 - t * 2);
    b.position.y = 0.62 + Math.sin(((t * 2) % 1) * Math.PI) * 0.75;
  });
}

export function disposeGroup(g: THREE.Object3D): void {
  g.traverse((c) => {
    const m = c as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose();
  });
}

const VEC: Record<Dir, readonly [number, number]> = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };

/** A horse from the creatures' sheet that follows someone: under a rider, or before a cart. */
class Horse {
  readonly mesh: THREE.Mesh;
  private shown = "";
  constructor(
    private readonly atlas: Atlas,
    tint: number,
  ) {
    const f = atlas.frame("creature/horse/e0");
    const map = f ? sheetMaterial(atlas, f.sheet).map : null;
    this.mesh = new THREE.Mesh(f ? spriteGeometry(atlas, "creature/horse/e0").clone() : new THREE.BoxGeometry(1.2, 0.6, 0.4).translate(0, 0.6, 0), new THREE.MeshLambertMaterial({ map, color: f ? tint : 0x6a4428, alphaTest: 0.5, side: THREE.DoubleSide }));
    if (f) this.mesh.scale.setScalar(1.45 / (this.width() || 1));
    this.mesh.castShadow = true;
  }
  private width(): number {
    this.mesh.geometry.computeBoundingBox();
    const b = this.mesh.geometry.boundingBox!;
    return b.max.x - b.min.x;
  }
  pose(yaw: number, facing: Dir, stride: number, walking: boolean): void {
    const name = `creature/horse/${screenSide(yaw, facing)}${walking ? Math.floor(stride / 0.35) % 2 : 0}`;
    this.mesh.rotation.y = yaw;
    if (name === this.shown) return;
    this.shown = name;
    const f = this.atlas.frame(name);
    if (f) setUv(this.mesh.geometry as THREE.PlaneGeometry, this.atlas.uv(f));
  }
}

const COATS = [0xffffff, 0xd8c0a8, 0xa89080, 0xf0e8e0];

/** What follows someone on the ground: the horse under them, or the cart, coach or hand cart they bring. */
export class Train {
  private readonly horses: Horse[] = [];
  private readonly wagon: THREE.Group | null;
  private readonly root = new THREE.Group();
  private angle: number | null = null;
  constructor(
    private readonly ctx: IsoCtx,
    readonly mount: boolean,
    cart: string | null,
    id: number,
  ) {
    const n = mount ? 1 : cart === "coach" ? 2 : cart === "handcart" || cart === "bier" ? 0 : 1;
    for (let k = 0; k < n; k++) this.horses.push(new Horse(ctx.atlas, COATS[(id + k) % COATS.length]!));
    this.wagon = cart ? wagon(cart, id) : null;
    this.root.add(...this.horses.map((h) => h.mesh), ...(this.wagon ? [this.wagon] : []));
    ctx.scene.add(this.root);
  }

  /** Which horses these are, for the pointer. */
  name(whose: ReadonlyArray<{ id: string; tip: string }>): void {
    this.horses.forEach((h, k) => (h.mesh.userData.who = whose[k]));
  }

  /** The horses the pointer can pick out. */
  get pickable(): THREE.Object3D[] {
    return this.horses.map((h) => h.mesh).filter((m) => m.userData.who);
  }

  /** How high a rider sits. */
  get lift(): number {
    return this.mount ? 0.55 : 0;
  }

  /** Put it by its owner at (x, z), who faces `facing`. */
  update(x: number, z: number, facing: Dir, stride: number, walking: boolean, delta: number): void {
    const H = this.ctx.height;
    const yaw = this.ctx.yaw;
    if (this.mount) {
      const h = this.horses[0]!;
      h.pose(yaw, facing, stride, walking);
      // Just behind the rider as the camera sees it, so their legs show before its flank.
      h.mesh.position.set(x - Math.sin(yaw) * 0.04, H.scene(x, z), z - Math.cos(yaw) * 0.04);
      return;
    }
    // The cart swings round behind as its owner turns.
    const [vx, vz] = VEC[facing];
    const want = Math.atan2(vz, vx);
    if (this.angle === null) this.angle = want;
    const diff = Math.atan2(Math.sin(want - this.angle), Math.cos(want - this.angle));
    this.angle += diff * Math.min(1, delta / 350);
    const [ax, az] = [Math.cos(this.angle), Math.sin(this.angle)];
    const back = this.horses.length > 0 ? 2.5 : 1.1;
    this.horses.forEach((h, k) => {
      const off = this.horses.length > 1 ? (k - 0.5) * 0.5 : 0;
      const hx = x - ax * 1 - az * off;
      const hz = z - az * 1 + ax * off;
      h.pose(yaw, facing, stride, walking);
      h.mesh.position.set(hx, H.scene(hx, hz), hz);
    });
    const w = this.wagon!;
    const wx = x - ax * back;
    const wz = z - az * back;
    w.position.set(wx, H.scene(wx, wz), wz);
    w.rotation.y = -this.angle;
    for (const c of w.children) if (c.userData.wheel) c.rotation.z = -stride / 0.36;
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }

  destroy(): void {
    this.ctx.scene.remove(this.root);
    disposeGroup(this.root);
  }
}

/** A cart of its kind, its front to the east. */
function wagon(kind: string, id: number): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, color: number, x: number, y: number, z = 0) => add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z);
  const wheel = (x: number, z: number, r: number) => {
    const m = add(new THREE.CylinderGeometry(r, r, 0.08, 10).rotateX(Math.PI / 2), 0x4e3a28, x, r, z);
    m.userData.wheel = true;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, 0.05, 0.1), new THREE.MeshLambertMaterial({ color: 0x8a6a44 }));
    m.add(spoke);
  };
  if (kind === "coach") {
    box(1.5, 0.85, 0.95, 0x7a2a2a, 0, 0.45);
    box(1.6, 0.1, 1.05, 0x3a2a20, 0, 1.3);
    for (const z of [-0.48, 0.48]) box(0.5, 0.4, 0.02, 0x2a3a4a, 0, 0.8, z);
    box(0.4, 0.3, 0.8, 0x5a3a28, 0.9, 0.45);
    for (const x of [-0.55, 0.6]) for (const z of [-0.55, 0.55]) wheel(x, z, 0.34);
  } else if (kind === "bier") {
    // Two poles and boards, carried at the waist: a body in its shroud, and a sprig of green on it.
    for (const z of [-0.26, 0.26]) box(2.1, 0.05, 0.05, 0x5a4430, 0, 0.5, z);
    box(1.4, 0.04, 0.5, 0x8a6a44, 0, 0.55);
    add(new THREE.CapsuleGeometry(0.17, 0.95, 5, 9).rotateZ(Math.PI / 2).scale(1, 0.75, 1), 0xe9e2d0, 0, 0.72, 0);
    add(new THREE.SphereGeometry(0.14, 9, 7), 0xe9e2d0, 0.6, 0.72, 0);
    for (const x of [-0.35, 0.05]) box(0.05, 0.02, 0.38, 0xc8bca0, x, 0.84);
    box(0.3, 0.03, 0.1, 0x4a7a3a, 0.25, 0.86);
  } else if (kind === "handcart") {
    box(0.9, 0.08, 0.6, 0x8a6a44, 0, 0.32);
    for (const z of [-0.36, 0.36]) wheel(0, z, 0.27);
    box(0.45, 0.32, 0.42, 0x7a5028, 0.15, 0.4);
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.55, 8).rotateX(Math.PI / 2), 0xb8a888, -0.25, 0.55, 0);
    for (const z of [-0.2, 0.2]) box(0.7, 0.05, 0.05, 0x5a4430, 0.75, 0.36, z);
  } else {
    box(1.6, 0.1, 0.9, 0x8a6a44, 0, 0.42);
    for (const z of [-0.44, 0.44]) box(1.6, 0.24, 0.06, 0x5a4430, 0, 0.5, z);
    if (id % 2) {
      // A canvas hood over the load.
      add(new THREE.CylinderGeometry(0.46, 0.46, 1.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), 0xe0d6bc, 0, 0.7, 0);
    } else {
      box(0.5, 0.42, 0.5, 0x9a7a4a, -0.4, 0.52);
      box(0.5, 0.34, 0.6, 0xc8b080, 0.2, 0.52);
      add(new THREE.CylinderGeometry(0.17, 0.2, 0.4, 7), 0xb89a6a, 0.6, 0.72, 0.1);
    }
    for (const z of [-0.5, 0.5]) wheel(0, z, 0.36);
    for (const z of [-0.28, 0.28]) box(0.8, 0.06, 0.06, 0x5a4430, 1.15, 0.45, z);
  }
  return g;
}
