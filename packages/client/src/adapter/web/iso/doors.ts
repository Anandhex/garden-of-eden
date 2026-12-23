/**
 * Doors that open (N123): when someone is on a doorstep, coming out or going in, the leaf swings back from the dark of the doorway and
 * shuts again after them. Drawing only: who is in or out is the server's.
 */
import * as THREE from "three";
import type { IsoCtx } from "./ctx";

/** A door in a building's wall (scene units): the middle of its foot, and the way it faces (0 is south, a quarter turn east). */
export interface DoorAt {
  id: number;
  x: number;
  y: number;
  z: number;
  turn: number;
}

const W = 0.62;
const H = 1.02;
/** How near (tiles) someone is when a door opens for them. */
const NEAR = 0.95;
const SWING_MS = 260;

interface Leaf {
  root: THREE.Group;
  hinge: THREE.Group;
  open: number;
}

export class IsoDoors {
  private readonly leaves = new Map<number, Leaf>();
  private readonly dark = new THREE.MeshBasicMaterial({ color: 0x120d0a });
  private readonly wood = new THREE.MeshLambertMaterial({ color: 0x6b4527 });
  private readonly iron = new THREE.MeshLambertMaterial({ color: 0x33302e });

  constructor(private readonly ctx: IsoCtx) {}

  /** The buildings were drawn anew. */
  clear(): void {
    for (const id of [...this.leaves.keys()]) this.drop(id);
  }

  private drop(id: number): void {
    const l = this.leaves.get(id);
    if (!l) return;
    this.ctx.scene.remove(l.root);
    l.root.traverse((c) => (c as THREE.Mesh).geometry?.dispose());
    this.leaves.delete(id);
  }

  private make(d: DoorAt): Leaf {
    const root = new THREE.Group();
    root.position.set(d.x, d.y, d.z);
    root.rotation.y = d.turn;
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0), this.dark);
    const hinge = new THREE.Group();
    hinge.position.set(-W / 2, 0, 0.02);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.05).translate(W / 2, H / 2, 0), this.wood);
    leaf.castShadow = true;
    hinge.add(leaf);
    for (const y of [0.22, 0.8]) hinge.add(new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 0.05, 0.07).translate(W * 0.4, y, 0), this.iron));
    root.add(hole, hinge);
    this.ctx.scene.add(root);
    const l = { root, hinge, open: 0 };
    this.leaves.set(d.id, l);
    return l;
  }

  /** `coming`: those on their way in or out (fading, or walking), in scene units. */
  update(doors: readonly DoorAt[], coming: ReadonlyArray<{ x: number; z: number }>, delta: number): void {
    for (const d of doors) {
      const wanted = coming.some((p) => Math.hypot(p.x - (d.x + Math.sin(d.turn) * 0.3), p.z - (d.z + Math.cos(d.turn) * 0.3)) < NEAR);
      let l = this.leaves.get(d.id);
      if (!l && !wanted) continue;
      l ??= this.make(d);
      l.open = Math.max(0, Math.min(1, l.open + ((wanted ? 1 : -0.6) * delta) / SWING_MS));
      // Outwards, against the wall.
      l.hinge.rotation.y = -l.open * 1.9;
      if (l.open === 0) this.drop(d.id);
    }
  }
}
