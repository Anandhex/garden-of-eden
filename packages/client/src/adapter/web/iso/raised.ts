/**
 * What a place puts up for an occasion and takes down after it (N122), from the frame's `locale.raised`: the market's stalls, a feast's poles,
 * bunting and tables, a fair's tents, a tournament's lists, a platform, a barricade at the gate, wedding tables at a door. Each is drawn as
 * far as its crew have got with it: timber lying ready, then posts and frames, then the thing itself, and the same backwards when it comes
 * down. The people at it are the place's own (server game/occasions/).
 */
import * as THREE from "three";
import { C, Scenery, type Building, type Locale } from "./scenery";

type Raised = NonNullable<Locale["raised"]>[number];
const BUNTING = [0xc0392b, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xe8e0cc];
const CLOTH = [0xc0392b, 0x2e6b9e, 0xc8a020, 0x3a7a4a, 0x8a3a7a];

/** What stands: as the server says, or (from one that doesn't) everything on its own day. */
export function raisedIn(l: Locale | undefined): Raised[] {
  if (!l) return [];
  if (l.raised) return l.raised;
  const f = l.life?.feast;
  return [
    ...(l.built?.market?.today ? [{ kind: "stalls" as const, spot: "stalls", up: 1 }] : []),
    ...(f && f.how !== "none" ? [{ kind: "feast" as const, what: f.how === "poor" ? `${f.kind}:poor` : f.kind, spot: "feast", up: 1 }] : []),
  ];
}

export class IsoRaised extends Scenery {
  draw(l: Locale | undefined, plan: readonly Building[]): void {
    const all = raisedIn(l);
    const fair = !!l?.built?.market?.fair;
    const stock = Math.round((l?.trade?.stalls ?? 0.5) * 6) / 6;
    if (!this.begin(all.length > 0 ? [all, fair, stock] : null, plan)) return;
    for (const r of all) {
      const at = r.building !== undefined ? this.doorOf(r.building) : r.spot ? this.spot(r.spot) : null;
      if (!at) continue;
      if (r.up < 1) this.timber(at.x + (r.kind === "lists" ? 5 : r.kind === "trestles" ? 1.8 : 3.4), at.y + (r.kind === "trestles" ? 0.6 : 1.7), r.up);
      const { x, y } = at;
      if (r.kind === "stalls") {
        this.row(4, r.up, (k, up) => this.market(x + (k - 1.5) * 1.8, y - 1.3, k, up, stock));
        if (fair && r.up === 1) for (const s of [-1, 1]) this.flag(x + s * 3.6, y - 1.6, CLOTH[s > 0 ? 0 : 1]!, 2.8);
      } else if (r.kind === "feast") this.feast(x, y, (r.what ?? "").split(":")[0]!, (r.what ?? "").endsWith("poor"), r.up);
      else if (r.kind === "tents") this.row(5, r.up, (k, up) => this.fairTent(x + (k % 3) * 2.6 - 2.6 + (k > 2 ? 1.3 : 0), y - 1.3 + (k > 2 ? 2.3 : 0), k, up));
      else if (r.kind === "lists") this.lists(x, y, r.up);
      else if (r.kind === "platform") this.platform(x, y - 1.1, r.up);
      else if (r.kind === "barricade") this.barricade(x, y, r.up);
      else
        this.row(2, r.up, (k, up) => {
          const tx = x - 1.4 + k * 2.8;
          if (up < 1) return this.trestle(tx, y + 1);
          this.table(tx, y + 1, 1.6, 0.6);
          this.box(tx, y + 1, 1.5, 0.02, 0.55, C.linen, 0.62);
          this.bench(tx, y + 1.6, 1.5);
          this.barrel(tx + 1, y + 0.7);
        });
    }
  }

  /** Things put up one after another: those done, and the one they are at as a bare frame. */
  private row(n: number, up: number, one: (k: number, up: number) => void): void {
    const done = Math.floor(up * n + 1e-6);
    for (let k = 0; k < done; k++) one(k, 1);
    if (done < n) one(done, 0.5);
  }

  /** What is still to go up (or has come down), lying by. */
  private timber(x: number, y: number, up: number): void {
    const n = Math.max(1, Math.round((1 - up) * 6));
    for (let k = 0; k < n; k++) this.box(x + (k % 3) * 0.16 - 0.16, y, 0.12, 0.08, 1.7, k % 2 ? C.rawWood : C.paleWood, Math.floor(k / 3) * 0.09, 0.05 * (k - 2));
    this.sack(x + 0.7, y + 0.3, 0, C.canvas);
  }

  private posts(x: number, y: number, w: number, d: number, h: number): void {
    for (const dx of [-0.5, 0.5]) for (const dy of [-0.5, 0.5]) this.post(x + dx * w, y + dy * d, h, C.darkWood, 0.04);
  }

  private trestle(x: number, y: number): void {
    for (const dx of [-0.5, 0.5]) for (const lean of [-0.35, 0.35]) this.box(x + dx, y, 0.07, 0.6, 0.07, C.darkWood).rotation.x = lean;
  }

  private market(x: number, y: number, k: number, up: number, stock: number): void {
    if (up >= 1) return this.stall(x, y, CLOTH[k % CLOTH.length]!, k % 2 ? 0xc87a3a : 0xb03a2a, 1.35, stock);
    this.posts(x, y, 1.35, 0.84, 1.6);
    this.box(x, y, 1.35, 0.06, 0.55, C.paleWood, 0.62);
  }

  private fairTent(x: number, y: number, k: number, up: number): void {
    if (up < 1) {
      this.cyl(x, y, 0.05, 1.9, C.darkWood);
      this.cyl(x, y, 0.8, 0.12, C.canvas, 0, 0.7, 10);
    } else if (k % 2 === 0) this.pavilion(x, y, k % 4 ? C.linen : CLOTH[k % CLOTH.length]!, CLOTH[(k + 1) % CLOTH.length]!);
    else this.stall(x, y, CLOTH[k % CLOTH.length]!, 0xc87a3a, 1.5);
  }

  /** The barrier down the middle, stands for those who look on, and a pavilion at each end. */
  private lists(x: number, y: number, up: number): void {
    const len = 9 * Math.min(1, up * 2);
    this.fence(x - 4.5, y, x - 4.5 + len, y);
    if (up < 0.5) return;
    for (let k = 0; k < 3; k++) {
      this.box(x, y - 2.6 + k * 0.45, 5, 0.12, 0.42, C.rawWood, 0.95 - k * 0.32);
      if (up < 1) continue;
      this.box(x, y - 2.6 + k * 0.45, 5, 0.9 - k * 0.32, 0.06, C.darkWood);
    }
    if (up < 0.75) return;
    this.posts(x, y - 2.5, 5, 0.9, 2.3);
    if (up < 1) return;
    this.box(x, y - 2.5, 5.2, 0.06, 1.1, CLOTH[0]!, 2.3);
    for (const s of [-1, 1]) this.pavilion(x + s * 4.9, y + 1.7, s > 0 ? CLOTH[1]! : CLOTH[2]!, C.linen);
  }

  private platform(x: number, y: number, up: number): void {
    this.posts(x, y, 3, 1.2, up < 1 ? 0.5 : 0.26);
    if (up >= 0.5) this.box(x - 1.55 * (1 - up), y, 3.1 * up, 0.08, 1.3, C.rawWood, 0.2);
    if (up >= 1) for (const s of [-1, 1]) this.flag(x + s * 1.6, y - 0.6, BUNTING[s > 0 ? 0 : 2]!, 2.4);
  }

  /** Carts, barrels and sharpened stakes across the way in. */
  private barricade(x: number, y: number, up: number): void {
    this.row(5, up, (k, done) => {
      const at = x + (k - 2) * 0.95;
      if (done < 1) return this.crate(at, y);
      if (k === 2) return this.cart(at, y, C.sack, "over");
      this.barrel(at - 0.2, y);
      this.crate(at + 0.25, y + 0.1);
      this.sack(at, y, 0.5);
      for (const dx of [-0.3, 0.3]) this.cone(at + dx, y + 0.75, 0.06, 1.2, C.paleWood, 0.1, 5).rotation.x = 0.7;
    });
  }

  private feast(x: number, y: number, kind: string, poor: boolean, up: number): void {
    const flags = poor ? 6 : 13;
    const len = 8.6;
    // Poles first, then the bunting, then the table, the maypole or the fire.
    for (const dy of [-2.6, 2.6]) {
      for (const dx of [-len / 2, len / 2]) this.cyl(x + dx, y + dy, 0.08, 2.9, C.darkWood, 0, 0.06, 6);
      for (let i = 0; i < Math.round(flags * Math.min(1, up * 2 - 0.5)); i++) {
        const t = (i + 0.5) / flags;
        const m = this.put(new THREE.ConeGeometry(0.17, 0.34, 3), BUNTING[i % BUNTING.length]!, x - len / 2 + t * len, y + dy, 2.7 - Math.sin(t * Math.PI) * 0.5);
        m.rotation.x = Math.PI;
      }
    }
    if (up < 0.75) return;
    if (kind === "midsummer") {
      this.cyl(x, y, 0.13, 4.4, 0xd9c9a3, 0, 0.09, 8);
      this.put(new THREE.TorusGeometry(0.5, 0.1, 6, 14).rotateX(Math.PI / 2), C.leaf, x, y, 4.1);
      this.ball(x, y, 0.2, 0xe8c040, 4.5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const from = new THREE.Vector3(Math.cos(a) * 0.45, 4.05, Math.sin(a) * 0.45);
        const to = new THREE.Vector3(Math.cos(a) * 1.5, 1, Math.sin(a) * 1.5);
        const g = new THREE.CylinderGeometry(0.03, 0.03, from.distanceTo(to), 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
        this.put(g, BUNTING[i % BUNTING.length]!, x, y, 0);
      }
    } else if (kind === "harvest") {
      this.table(x, y, 2.4, 0.8);
      if (up >= 1) for (let i = 0; i < 4; i++) this.ball(x - 0.9 + i * 0.6, y, 0.15, [0xc8702a, 0xb03a2a, 0xd8b040, 0x8a9a3a][i]!, 0.75);
      for (const dx of [-3.6, -3, 3, 3.6]) {
        this.cone(x + dx, y - 1.4, 0.34, 0.95, 0xd8b860, 0.12, 8).rotation.x = Math.PI;
        this.cyl(x + dx, y - 1.4, 0.13, 0.5, 0xc8a040, 0, 0.1);
      }
    } else {
      this.cone(x, y, 0.85, 1.2, C.darkWood, 0, 8);
      if (up < 1) return;
      this.cone(x, y, 0.6, 1.7, 0xff7a1a, 0.4, 8, 0xd04000);
      this.cone(x, y, 0.32, 1.1, 0xffd060, 0.5, 8, 0xffa020);
    }
  }
}
