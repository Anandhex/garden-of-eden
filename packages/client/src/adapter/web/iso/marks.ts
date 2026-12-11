/**
 * Marks on a place's map (N31) in the 2.5D view (G7), all drawing: soot on the ground of a burned house or a ruin,
 * scaffold poles round one being built, a stone for each grave, an empty trestle, a banner on its pole in its
 * colour, a box drawn round the rest. The words are the frame's (shown on hover).
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import { hexColor } from "./atlas";
import type { IsoCtx } from "./ctx";

type Mark = NonNullable<Frame["marks"]>[number];

const mat = (color: number, opacity = 1) => new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

export class IsoMarks {
  private group = new THREE.Group();

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  draw(marks: Mark[]): void {
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    const o = this.ctx.origin;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    for (const m of marks) {
      const lift = new THREE.Group();
      lift.position.y = this.ctx.height.at(m.x + m.w / 2, m.y + m.h / 2);
      const parent = this.group;
      this.group = lift;
      parent.add(lift);
      const x = m.x - o.x;
      const z = m.y - o.y;
      const ground = (color: number, opacity: number) => add(new THREE.PlaneGeometry(m.w, m.h).rotateX(-Math.PI / 2), mat(color, opacity), x + m.w / 2, 0.008, z + m.h / 2, false);
      switch (m.kind) {
        case "burned":
        case "ruin": {
          ground(0x1a1410, m.kind === "ruin" ? 0.8 : 0.6);
          // Charred stumps of the walls.
          for (let k = 0; k < m.w; k++) add(new THREE.BoxGeometry(0.18, 0.5 + ((k * 37) % 5) / 10, 0.18), mat(0x2a201a), x + k + 0.5, 0.3, z + m.h - 0.3);
          break;
        }
        case "scaffold":
          for (const [px, pz] of [
            [0, 0],
            [m.w, 0],
            [0, m.h],
            [m.w, m.h],
          ] as const)
            add(new THREE.BoxGeometry(0.08, 2.2, 0.08), mat(0x9a7a4a), x + px, 1.1, z + pz);
          add(new THREE.BoxGeometry(m.w, 0.06, 0.08), mat(0x9a7a4a), x + m.w / 2, 1.2, z + m.h);
          add(new THREE.BoxGeometry(m.w, 0.06, 0.08), mat(0x9a7a4a), x + m.w / 2, 1.2, z);
          break;
        case "grave": {
          // A tomb for the high-born (N93 B11), a stone for the rest; fresh flowers on a new grave, mourners standing at it its first week.
          const tomb = m.label?.startsWith("the tomb of");
          if (tomb) add(new THREE.BoxGeometry(0.8, 0.5, 0.7), mat(0xb0aa98), x + 0.5, 0.25, z + 0.5);
          else add(new THREE.BoxGeometry(0.4, 0.55, 0.14), mat(m.label?.startsWith("an old grave") ? 0x6f6a5c : 0x8f8a7e), x + 0.5, 0.275, z + 0.4);
          ground(0x4a5a32, 0.6).scale.set(0.6 / m.w, 1, 0.5 / m.h);
          if (m.colour) {
            for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.06, 6, 4), mat(0xc8506a), x + 0.3 + k * 0.2, 0.06, z + 0.75, false);
            if (m.colour === "#2a2a30") for (let k = 0; k < 2; k++) add(new THREE.CylinderGeometry(0.12, 0.16, 0.95, 6), mat(0x1c1c22), x + 0.1 + k * 0.8, 0.48, z + 1.2);
          }
          break;
        }
        case "war_grave":
          // A long low mound over the pit, with plain wooden markers along it.
          add(new THREE.BoxGeometry(m.w - 0.2, 0.18, 0.6), mat(0x5a4632), x + m.w / 2, 0.09, z + 0.55);
          for (let k = 0; k < m.w * 2; k++) add(new THREE.BoxGeometry(0.06, 0.4, 0.06), mat(0x9a8466), x + (k + 0.5) / 2, 0.38, z + 0.35);
          break;
        case "stall_empty":
          add(new THREE.BoxGeometry(m.w - 0.2, 0.08, 0.4), mat(0x7a5a3a), x + m.w / 2, 0.7, z + 0.6);
          break;
        case "banner": {
          add(new THREE.BoxGeometry(0.06, 2, 0.06), mat(0x5a4a3a), x + 0.5, 1, z + 0.5);
          const flag = add(new THREE.PlaneGeometry(0.45, 0.6), new THREE.MeshLambertMaterial({ color: hexColor(m.colour ?? "#b5763f"), side: THREE.DoubleSide }), x + 0.75, 1.6, z + 0.5);
          flag.rotation.y = this.ctx.yaw;
          break;
        }
        case "notice":
          // A threat nailed up (N56): a pale sheet on a post.
          add(new THREE.BoxGeometry(0.06, 1.2, 0.06), mat(0x5a4a3a), x + 0.5, 0.6, z + 0.5);
          add(new THREE.BoxGeometry(0.35, 0.45, 0.03), mat(0xe8dfc8), x + 0.5, 1.0, z + 0.54);
          break;
        case "sabotaged":
          // Sabotage (N56): scorched, fouled ground by what was struck.
          ground(0x2a201a, 0.6);
          break;
        case "gibbet":
          // After a rising put down (N56): a gibbet in the square.
          add(new THREE.BoxGeometry(0.12, 2.6, 0.12), mat(0x4a3a2a), x + 0.3, 1.3, z + 0.5);
          add(new THREE.BoxGeometry(0.9, 0.1, 0.1), mat(0x4a3a2a), x + 0.7, 2.55, z + 0.5);
          break;
        default:
          ground(0xc0b090, 0.25);
      }
      this.group = parent;
    }
  }
}
