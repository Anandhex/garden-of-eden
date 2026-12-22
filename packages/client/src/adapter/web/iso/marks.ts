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
  /** What moves in a fire (N108): tongues of flame, smoke going up, the light it throws. */
  private flames: Array<{ mesh: THREE.Object3D; up: number; seed: number; kind: "flame" | "smoke" | "light" }> = [];

  constructor(private readonly ctx: IsoCtx) {
    ctx.scene.add(this.group);
  }

  /** Each frame: the fires move. */
  update(now: number): void {
    const t = now / 1000;
    for (const f of this.flames) {
      if (f.kind === "flame") {
        const k = 0.8 + 0.25 * Math.sin(t * 9 + f.seed * 3) + 0.15 * Math.sin(t * 17 + f.seed);
        f.mesh.scale.set(1, k, 1);
        f.mesh.position.y = f.up + k * 0.3;
        f.mesh.rotation.z = 0.12 * Math.sin(t * 5 + f.seed);
      } else if (f.kind === "smoke") {
        const k = (t * 0.22 + f.seed) % 1;
        f.mesh.position.y = f.up + k * 5;
        f.mesh.scale.setScalar(0.6 + k * 1.6);
        ((f.mesh as THREE.Mesh).material as THREE.MeshLambertMaterial).opacity = 0.55 * (1 - k);
      } else (f.mesh as THREE.PointLight).intensity = 13 + 3 * Math.sin(t * 11) + 2 * Math.sin(t * 23);
    }
  }

  draw(marks: Mark[]): void {
    this.group.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    this.group.clear();
    this.flames = [];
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
        case "burning": {
          // On fire: flames through the roof and at the windows, smoke rolling off it, the street lit up.
          ground(0x2a1408, 0.5);
          const tall = Math.min(3.4, 1.8 + m.h * 0.35);
          const n = Math.min(14, 5 + m.w * 2);
          for (let k = 0; k < n; k++) {
            const px = x + ((k * 0.618) % 1) * m.w;
            const pz = z + m.h * (0.25 + 0.75 * ((k * 0.382) % 1));
            const up = tall * (k % 3 === 0 ? 0.35 : 0.85);
            const size = 0.7 + ((k * 37) % 7) / 10;
            for (const [r, hgt, color, glow] of [[0.34, 1.5, 0xff6a14, 0xd03c00], [0.17, 0.9, 0xffd060, 0xffa020]] as const) {
              const f = add(new THREE.ConeGeometry(r * size, hgt * size, 6), new THREE.MeshLambertMaterial({ color, emissive: glow, transparent: true, opacity: 0.9 }), px, up, pz, false);
              this.flames.push({ mesh: f, up, seed: k * 1.7, kind: "flame" });
            }
          }
          for (let k = 0; k < 7; k++) {
            const s = add(new THREE.SphereGeometry(0.5 + k * 0.12, 8, 6), new THREE.MeshLambertMaterial({ color: 0x3a3634, transparent: true, opacity: 0.55, depthWrite: false }), x + m.w / 2, tall, z + m.h / 2, false);
            this.flames.push({ mesh: s, up: tall, seed: k / 7, kind: "smoke" });
          }
          const light = new THREE.PointLight(0xff7a2a, 14, 16, 1.6);
          light.position.set(x + m.w / 2, tall, z + m.h + 0.8);
          this.group.add(light);
          this.flames.push({ mesh: light, up: tall, seed: 0, kind: "light" });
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
        case "boarded": {
          // Shut up: planks nailed over the front, a sheet on them.
          const front = z + m.h + 0.03;
          for (const [r, up] of [[0.35, 0.8], [-0.3, 0.75], [0.05, 1.15]] as const) add(new THREE.BoxGeometry(Math.min(1.5, m.w), 0.15, 0.05), mat(0x7a6244), x + m.w / 2, up, front).rotation.z = r;
          add(new THREE.BoxGeometry(0.3, 0.38, 0.02), mat(0xe8dfc8), x + m.w / 2 + 0.3, 0.95, front + 0.05);
          break;
        }
        case "memorial":
          // A stone set up for what happened here, flowers at its foot.
          add(new THREE.BoxGeometry(0.9, 0.16, 0.6), mat(0x6e6a62), x + m.w / 2, 0.08, z + m.h / 2);
          add(new THREE.BoxGeometry(0.5, 1.05, 0.24), mat(0x9a968c), x + m.w / 2, 0.68, z + m.h / 2);
          for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(0.06, 6, 4), mat([0xc8506a, 0xe8c860, 0xe8e0d8][k % 3]!), x + m.w / 2 - 0.3 + k * 0.2, 0.2, z + m.h / 2 + 0.25, false);
          break;
        case "guards":
          // A watch post: a striped barrier, a brazier, spears stood ready.
          for (const dx of [-0.45, 0.45]) add(new THREE.BoxGeometry(0.1, 0.9, 0.1), mat(0x4e3a28), x + m.w / 2 + dx, 0.45, z + m.h / 2);
          for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.22, 0.12, 0.08), mat(k % 2 ? 0xeeeadc : 0x9a2a2a), x + m.w / 2 - 0.44 + k * 0.22, 0.8, z + m.h / 2);
          for (const dx of [0.62, 0.72]) add(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 5), mat(0xa9824f), x + m.w / 2 + dx, 0.85, z + m.h / 2).rotation.z = 0.1;
          add(new THREE.CylinderGeometry(0.22, 0.14, 0.24, 8), mat(0x3b3b40), x + m.w / 2 - 0.75, 0.55, z + m.h / 2 + 0.2);
          add(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 5), mat(0x3b3b40), x + m.w / 2 - 0.75, 0.25, z + m.h / 2 + 0.2);
          add(new THREE.ConeGeometry(0.16, 0.4, 6), new THREE.MeshBasicMaterial({ color: 0xff7a1a }), x + m.w / 2 - 0.75, 0.85, z + m.h / 2 + 0.2, false);
          break;
        default:
          ground(0xc0b090, 0.25);
      }
      this.group = parent;
    }
  }
}
