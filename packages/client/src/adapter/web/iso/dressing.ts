/**
 * What stands about in the yards, lanes and squares of a place (N133), as the server laid it out (`frame.dressing`): each kind of thing is
 * one shape (propMesh.ts) drawn many times over, in the place's own colours, only as far out as the ground is drawn. Nothing is decided here.
 */
import * as THREE from "three";
import { PROPS, PROP_LIES, type PropId } from "@garden-of-eden/shared/view";
import type { IsoCtx } from "./ctx";
import { POOL_R } from "./ground";
import { propGeometry, type Dyes } from "./propMesh";

/** How far the player walks (tiles) before the things round them are picked out again. */
const STEP = 3;
/** Things flat on the ground (mud, stains) lie this far over it, each a little apart, so two never flicker through each other. */
const FLAT = 0.012;

/** The things' own colours, with what glows (propMesh.ts, `lit`) brighter as it gets dark. */
function shining(night: { value: number }, oil: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = night;
    s.uniforms.uOil = oil;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float lit;\nvarying float vLit;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLit = lit;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLit;\nuniform float uNight;\nuniform float uOil;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vLit > 0.75 ? 0.35 + 0.9 * uNight : vLit > 0.25 ? 1.5 * uOil : 0.0);");
  };
  return m;
}

export class IsoDressing {
  private readonly night = { value: 0 };
  private readonly oil = { value: 0 };
  private readonly material = shining(this.night, this.oil);
  private readonly flat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82, depthWrite: false });
  private meshes = new Map<PropId, THREE.InstancedMesh>();
  private dyes = "";
  private key = "";
  private keptKey = -1;
  /** Tiles something stands on or feet have worn bare, as "x,y". */
  kept: ReadonlySet<string> = new Set();

  constructor(private readonly ctx: IsoCtx) {}

  /** How dark it is, 0 to 1, and whether the oil lamps are lit. */
  setNight(dark: number, oil: boolean): void {
    this.night.value = dark;
    this.oil.value = oil ? 1 : 0;
  }

  /** Draw what is round the player. `again`: the land came in or changed, so everything is put back on it. */
  draw(again = false): void {
    const f = this.ctx.core.frame;
    const d = f.dressing;
    const me = f.player;
    if (this.keptKey !== f.dressingKey) {
      this.keptKey = f.dressingKey;
      this.kept = new Set(d?.at.filter((p) => { const k = PROPS[d.kinds[p[0]!] as PropId]; return k && (k.round > 0 || d.kinds[p[0]!] === "trodden" || d.kinds[p[0]!] === "paving"); }).map((p) => `${Math.floor(p[1]!)},${Math.floor(p[2]!)}`));
    }
    const key = d ? `${f.dressingKey}|${this.ctx.origin.x},${this.ctx.origin.y}|${Math.round(me.x / STEP)},${Math.round(me.y / STEP)}` : "";
    if (key === this.key && !again) return;
    this.key = key;
    for (const m of this.meshes.values()) m.count = 0;
    if (!d) return;
    const colours = f.map?.locale?.colours ?? [];
    const dyes = colours.join();
    if (dyes !== this.dyes) {
      this.dyes = dyes;
      this.clear();
    }
    const near = new Map<PropId, number[][]>();
    for (const p of d.at) {
      if (Math.abs(p[1]! - me.x) > POOL_R || Math.abs(p[2]! - me.y) > POOL_R) continue;
      const id = d.kinds[p[0]!] as PropId;
      if (!PROPS[id]) continue;
      const list = near.get(id);
      if (list) list.push(p);
      else near.set(id, [p]);
    }
    const at = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const size = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const slope = new THREE.Vector3();
    const lean = new THREE.Quaternion();
    const H = this.ctx.height;
    for (const [id, list] of near) {
      const mesh = this.meshOf(id, list.length, { ...(colours[0] ? { dyeA: colours[0] } : {}), ...(colours[1] ? { dyeB: colours[1] } : {}), ...(colours[2] ? { dyeC: colours[2] } : {}) });
      const lies = mesh.material === this.flat;
      list.forEach((p, i) => {
        const [, x, y, t, s] = p as [number, number, number, number, number];
        pos.set(x - this.ctx.origin.x, H.at(x, y) + (lies ? FLAT + (i % 7) * 0.001 : 0), y - this.ctx.origin.y);
        turn.setFromAxisAngle(up, t);
        if (PROP_LIES.has(id)) turn.premultiply(lean.setFromUnitVectors(up, slope.set(H.at(x - 0.5, y) - H.at(x + 0.5, y), 1, H.at(x, y - 0.5) - H.at(x, y + 0.5)).normalize()));
        mesh.setMatrixAt(i, at.compose(pos, turn, size.setScalar(s)));
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** The kind's mesh with room for `n` of them. */
  private meshOf(id: PropId, n: number, dyes: Dyes): THREE.InstancedMesh {
    const old = this.meshes.get(id);
    if (old && old.instanceMatrix.count >= n) return old;
    const lies = PROPS[id].parts.every((p) => p[0] === "g");
    const mesh = new THREE.InstancedMesh(old?.geometry ?? propGeometry(id, dyes), lies ? this.flat : this.material, Math.ceil(n * 1.5) + 4);
    mesh.castShadow = !lies;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (old) this.drop(old);
    this.ctx.scene.add(mesh);
    this.meshes.set(id, mesh);
    return mesh;
  }

  private drop(m: THREE.InstancedMesh): void {
    this.ctx.scene.remove(m);
    m.dispose();
  }

  private clear(): void {
    for (const m of this.meshes.values()) {
      this.drop(m);
      m.geometry.dispose();
    }
    this.meshes.clear();
  }
}
