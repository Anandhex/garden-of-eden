/**
 * What each kind of land does to the ground of the 2.5D view (N131): its grass and soil lean to the land's own colours (LAND_LOOKS), softly
 * across a border; and the grounds that are neither grass nor path (snow, broken rock, ash, heath, dry grass, red earth) lie over it as a
 * cover that thins out pixel by pixel at its edges, so no art is needed for where two of them meet.
 */
import * as THREE from "three";
import { landLook } from "@garden-of-eden/shared/view";
import { tileHash } from "./atlas";

/** Each cover's colour and how much of the ground it hides, 0 to 1. */
const COVERS: Record<string, { c: THREE.Color; a: number }> = {
  "terrain/snow": { c: new THREE.Color("#f0f5fc").multiplyScalar(1.3), a: 1 },
  "terrain/scree": { c: new THREE.Color("#a09a92"), a: 0.96 },
  "terrain/ash": { c: new THREE.Color("#3f3b40"), a: 0.97 },
  "terrain/heath": { c: new THREE.Color("#6e5a4c"), a: 0.66 },
  "terrain/dry": { c: new THREE.Color("#b39c56"), a: 0.55 },
  "terrain/red": { c: new THREE.Color("#b5653c"), a: 0.96 },
};
export const covers = (ground: string | null): boolean => ground !== null && COVERS[ground] !== undefined;

const PATCH = 16;
type Tint = { grass: number[]; soil: number[] };

/** The land's tints at the corners of tiles, eased between the middles of the four patches round each. */
export class LandTints {
  private kept = new Map<string, Tint>();
  constructor(private readonly landAt: (x: number, y: number) => string | undefined) {}
  begin(): void {
    this.kept.clear();
  }
  at(x: number, y: number): Tint {
    const key = `${x},${y}`;
    const have = this.kept.get(key);
    if (have) return have;
    const fx = x / PATCH - 0.5;
    const fy = y / PATCH - 0.5;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const out: Tint = { grass: [0, 0, 0], soil: [0, 0, 0] };
    for (let k = 0; k < 4; k++) {
      const w = (k & 1 ? fx - i : 1 - fx + i) * (k >> 1 ? fy - j : 1 - fy + j);
      const land = this.landAt((i + (k & 1)) * PATCH + 8, (j + (k >> 1)) * PATCH + 8) ?? this.landAt(x, y);
      const l = land ? landLook(land) : null;
      for (let c = 0; c < 3; c++) {
        out.grass[c]! += w * (l ? l.grass[c]! * (1 + l.dry * [0.75, 0.2, -0.25][c]!) : 1);
        out.soil[c]! += w * (l ? l.soil[c]! : 1);
      }
    }
    this.kept.set(key, out);
    return out;
  }
}

/** The ground's own art, its greens and its browns each multiplied by what the corner says; water stays. After `greenTinted`. */
export function landTinted<T extends THREE.Material>(m: T): T {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 grassTint;\nattribute vec3 soilTint;\nvarying vec3 vGrassTint;\nvarying vec3 vSoilTint;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGrassTint = grassTint;\nvSoilTint = soilTint;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrassTint;\nvarying vec3 vSoilTint;").replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      {
        float green = smoothstep(0.02, 0.12, (diffuseColor.g - diffuseColor.r) / max(0.001, diffuseColor.g)) * step(diffuseColor.b, diffuseColor.g);
        float soil = (1.0 - green) * smoothstep(0.05, 0.2, (diffuseColor.r - diffuseColor.b) / max(0.001, diffuseColor.r));
        diffuseColor.rgb *= mix(mix(vec3(1.0), vSoilTint, soil), vGrassTint, green);
      }`,
    );
  };
  m.customProgramCacheKey = () => `${key}-land`;
  return m;
}

const TEX = 64;
/** Grain and how soon a pixel gives way, four tiles across. */
function grain(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = TEX;
  const g = c.getContext("2d")!;
  const d = g.createImageData(TEX, TEX);
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      const fine = tileHash(x + 3, y + 11);
      const lump = tileHash((x >> 2) + 77, (y >> 2) + 5);
      const v = fine < 0.06 ? 178 : fine > 0.94 ? 255 : 212 + lump * 24;
      d.data.set([v, v, v, 90 + Math.floor((lump * 0.65 + tileHash(y + 9, x + 2) * 0.35) * 165)], (y * TEX + x) * 4);
    }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** One mesh of quads over the ground, each corner with its colour and how much of it there is. */
export class SkinMesh {
  readonly mesh: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly uv: Float32Array;
  private readonly color: Float32Array;
  private used = 0;

  constructor(private readonly n: number) {
    this.pos = new Float32Array(n * 12);
    this.uv = new Float32Array(n * 8);
    this.color = new Float32Array(n * 16);
    const normal = new Float32Array(n * 12);
    const index = new Uint32Array(n * 6);
    for (let i = 0; i < n * 4; i++) normal[i * 3 + 1] = 1;
    for (let q = 0; q < n; q++) index.set([q * 4, q * 4 + 2, q * 4 + 1, q * 4 + 1, q * 4 + 2, q * 4 + 3], q * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(this.color, 4));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: grain(), vertexColors: true, alphaTest: 0.35 }));
    this.mesh.position.y = 0.005;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  begin(): void {
    this.used = 0;
  }

  /** A tile whose corners each take what the four tiles round them are. */
  add(gx: number, gy: number, x: number, z: number, h: readonly number[], groundAt: (x: number, y: number) => string | null): void {
    if (this.used >= this.n) return;
    const q = this.used++;
    this.pos.set([x, h[0]!, z, x + 1, h[1]!, z, x, h[2]!, z + 1, x + 1, h[3]!, z + 1], q * 12);
    for (let k = 0; k < 4; k++) {
      const cx = gx + (k & 1);
      const cy = gy + (k >> 1);
      let a = 0;
      const c = [0, 0, 0];
      for (let j = 0; j < 4; j++) {
        const s = COVERS[groundAt(cx - (j & 1), cy - (j >> 1)) ?? ""];
        if (!s) continue;
        a += s.a / 4;
        c[0]! += (s.c.r * s.a) / 4;
        c[1]! += (s.c.g * s.a) / 4;
        c[2]! += (s.c.b * s.a) / 4;
      }
      this.color.set(a > 0 ? [c[0]! / a, c[1]! / a, c[2]! / a, a] : [1, 1, 1, 0], (q * 4 + k) * 4);
      this.uv.set([cx / 4, -cy / 4], (q * 4 + k) * 2);
    }
    // Nothing here at one corner takes the others' colour, so an edge does not fade to white.
    const best = [0, 1, 2, 3].reduce((m, k) => (this.color[(q * 4 + k) * 4 + 3]! > this.color[(q * 4 + m) * 4 + 3]! ? k : m), 0);
    for (let k = 0; k < 4; k++) if (this.color[(q * 4 + k) * 4 + 3] === 0) for (let i = 0; i < 3; i++) this.color[(q * 4 + k) * 4 + i] = this.color[(q * 4 + best) * 4 + i]!;
  }

  end(): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.used * 6);
    for (const a of ["position", "uv", "color"]) g.getAttribute(a).needsUpdate = true;
    this.mesh.visible = this.used > 0;
  }
}
