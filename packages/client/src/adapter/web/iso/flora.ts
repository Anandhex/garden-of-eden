/**
 * Every plant in the 2.5D view (N129): one instanced mesh whose sprites each show their own part of one big picture, so a wood of twenty kinds
 * with its flowers is one draw (and one more for its shadow). Pictures come from `flora/paint.ts` as they are first needed.
 */
import * as THREE from "three";
import type { FloraPicture } from "../flora/paint";
import type { IsoCtx } from "./ctx";
import { swaying } from "./wind";

export interface Plant {
  key: string;
  pic: FloraPicture;
  /** Scene position of the foot. */
  x: number;
  y: number;
  z: number;
  /** Drawn the other way round. */
  flip: boolean;
  scale: number;
}

const SIZE = 2048;
/** Clear pixels round each picture, so none shows its neighbour's edge. */
const GAP = 1;

export class IsoFlora {
  private readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D;
  private readonly map: THREE.CanvasTexture;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private places = new Map<string, [number, number]>();
  private pen = { x: 0, y: 0, row: 0 };
  private mesh: THREE.InstancedMesh | null = null;
  private part: THREE.InstancedBufferAttribute | null = null;
  private cap = 0;
  private items: Plant[] = [];
  private shownYaw = Number.NaN;

  constructor(private readonly ctx: IsoCtx) {
    this.canvas.width = this.canvas.height = SIZE;
    this.g = this.canvas.getContext("2d")!;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.magFilter = this.map.minFilter = THREE.NearestFilter;
    this.map.generateMipmaps = false;
    this.material = swaying(parted(new THREE.MeshLambertMaterial({ map: this.map, alphaTest: 0.5, side: THREE.DoubleSide })));
    this.depth = parted(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.map, alphaTest: 0.5, side: THREE.DoubleSide }));
  }

  /** Where a picture is on the big one, painting it there the first time; null when there is no room left. */
  private place(p: Plant): [number, number] | null {
    const have = this.places.get(p.key);
    if (have) return have;
    const { w, h, px } = p.pic;
    if (this.pen.x + w + GAP > SIZE) this.pen = { x: 0, y: this.pen.y + this.pen.row + GAP, row: 0 };
    if (this.pen.y + h + GAP > SIZE) return null;
    const at: [number, number] = [this.pen.x, this.pen.y];
    const img = this.g.createImageData(w, h);
    img.data.set(px);
    this.g.putImageData(img, at[0], at[1]);
    this.pen.x += w + GAP;
    this.pen.row = Math.max(this.pen.row, h);
    this.places.set(p.key, at);
    this.map.needsUpdate = true;
    return at;
  }

  /** Replace what grows. */
  set(items: Plant[]): void {
    this.items = items;
    this.shownYaw = Number.NaN;
    if (items.length > this.cap || !this.mesh) this.make(Math.max(256, Math.ceil(items.length * 1.4)));
    // Full (a year walked through): begin again with what is here now.
    if (items.some((p) => !this.place(p))) {
      this.g.clearRect(0, 0, SIZE, SIZE);
      this.places.clear();
      this.pen = { x: 0, y: 0, row: 0 };
      this.map.needsUpdate = true;
    }
    items.forEach((p, i) => {
      const at = this.place(p) ?? [0, 0];
      const u0 = at[0] / SIZE;
      const u1 = (at[0] + p.pic.w) / SIZE;
      this.part!.setXYZW(i, p.flip ? u1 : u0, 1 - (at[1] + p.pic.h) / SIZE, p.flip ? u0 - u1 : u1 - u0, p.pic.h / SIZE);
    });
    this.part!.needsUpdate = true;
    this.mesh!.count = items.length;
  }

  private make(cap: number): void {
    if (this.mesh) {
      this.ctx.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    this.cap = cap;
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    // Lit as the ground is, whichever way it faces.
    const n = g.getAttribute("normal");
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6);
    this.part = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute("part", this.part);
    this.mesh = new THREE.InstancedMesh(g, this.material, cap);
    this.mesh.customDepthMaterial = this.depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.ctx.scene.add(this.mesh);
  }

  /** Turn every plant to the camera. */
  update(): void {
    if (this.ctx.yaw === this.shownYaw || !this.mesh) return;
    this.shownYaw = this.ctx.yaw;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.ctx.yaw);
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    this.items.forEach((p, i) => {
      // The foot is a pixel up from the picture's edge (its outline).
      this.mesh!.setMatrixAt(i, m.compose(at.set(p.x, p.y - p.scale / 16, p.z), q, size.set((p.pic.w / 16) * p.scale, (p.pic.h / 16) * p.scale, 1)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Each instance shows its own part of the picture (`part`: corner and size). */
function parted<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 part;").replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = part.xy + uv * part.zw;\n#endif");
  };
  m.customProgramCacheKey = () => "flora-parted";
  return m;
}
