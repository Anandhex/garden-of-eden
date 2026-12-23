/**
 * Animals in the scenes the 2.5D view lays out round a place (cattle in a field, horses in a paddock, a dog at a door): drawn from the
 * beasts' sheets the wild creatures use, seen from the side and turned to the camera, not as stacked boxes. People are never drawn here:
 * the scenes only set the stage (stalls, posts, banners), and the town's own tracked people are the ones who stand in them.
 * With no art loaded yet an animal falls back to a plain body in the same colour, so a field never goes empty.
 */
import * as THREE from "three";
import { ART_TILE } from "../art";
import { setUv, sheetMaterial } from "./atlas";
import type { IsoCtx } from "./ctx";

/** A plane of `w`×`h` art pixels with its foot at the origin, lit as the walkers are. */
function plane(w: number, h: number, foot: [number, number]): THREE.PlaneGeometry {
  const pw = w / ART_TILE;
  const ph = h / ART_TILE;
  const g = new THREE.PlaneGeometry(pw, ph);
  g.translate(pw / 2 - foot[0] / ART_TILE, ph / 2 - (h - foot[1]) / ART_TILE, 0);
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6);
  return g;
}

/** Where something is now, from where it was put (tiles), and whether it heads west. */
export type Glide = (now: number) => { dx: number; dy: number; up?: number; west?: boolean; walking?: boolean };

/**
 * An animal about its field (N123): it grazes, ambles to another spot within `r` tiles of its own, and grazes again. `pace`: tiles a second.
 * The same for the same seed and clock, so a scene drawn anew goes on where it was.
 */
export function roam(seed: number, r: number, pace = 0.35, rest = 7): Glide {
  const spot = (k: number) => {
    const a = Math.sin((k + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    const b = Math.sin((k + 1) * 39.3467 + seed * 11.135) * 24634.6345;
    return { x: (a - Math.floor(a) - 0.5) * 2 * r, y: (b - Math.floor(b) - 0.5) * 2 * r };
  };
  const leg = rest + (2.9 * r) / pace;
  return (now) => {
    const t = now / 1000 + seed * 3.7;
    const k = Math.floor(t / leg);
    const from = spot(k);
    const to = spot(k + 1);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const gone = Math.min(1, Math.max(0, t - k * leg - rest) / Math.max(0.1, far / pace));
    const walking = gone > 0 && gone < 1;
    return { dx: from.x + (to.x - from.x) * gone, dy: from.y + (to.y - from.y) * gone, up: walking ? Math.abs(Math.sin(t * 5)) * 0.03 : 0, west: gone > 0 ? to.x < from.x : from.x < spot(k - 1).x, walking };
  };
}

/** Move a thing of a scene by `g` as it is drawn (scenes are built once and not touched each frame). */
export function glide(mesh: THREE.Mesh, g: Glide, ctx: IsoCtx): void {
  const at = { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z };
  const base = ctx.height.scene(at.x, at.z);
  const before = mesh.onBeforeRender;
  mesh.onBeforeRender = (...a) => {
    const q = g(performance.now());
    // Its height over the ground there; what settles onto new land keeps that.
    mesh.position.set(at.x + q.dx, at.y - base + ctx.height.scene(at.x + q.dx, at.z + q.dy) + (q.up ?? 0), at.z + q.dy);
    if (q.west !== undefined && mesh.userData.east !== undefined) mesh.scale.x = Math.abs(mesh.scale.x) * (q.west === mesh.userData.east ? -1 : 1);
    before.apply(mesh, a);
    mesh.updateMatrixWorld();
  };
}

/** Keep an animal turned to the camera as it turns (the scenes are built once and not touched each frame). */
function faceCamera(mesh: THREE.Object3D, ctx: IsoCtx): void {
  mesh.onBeforeRender = () => {
    if (mesh.rotation.y !== ctx.yaw) {
      mesh.rotation.y = ctx.yaw;
      mesh.updateMatrixWorld();
    }
  };
}

/** The beasts' sheets the scenes use: a horse, a wolf (dogs too), a bear, a boar (pigs), the plain beast; and the farm's own, drawn here. */
export type BeastKind = "horse" | "wolf" | "bear" | "boar" | "beast" | "ox" | "sheep";

/** A beast the pointer can pick out: its hover text, and its id when it is one of the place's tracked beasts. */
export interface Who {
  tip: string;
  id?: string;
}
/** `who` for a beast's options, when it is known. */
export const whose = (who: Who | undefined): Pick<BeastOpts, "who"> => (who ? { who } : {});
export interface BeastOpts {
  dead?: boolean;
  tintAll?: boolean;
  east?: boolean;
  roams?: Glide;
  who?: Who;
}

/** The farm's animals, which the wild's sheets don't have, facing east. o outline, b coat, s shaded coat, m muzzle, h horn, e eye, f hoof, w fleece. */
const FARM: Record<"ox" | "sheep" | "fallen", string[]> = {
  ox: [
    "...................h..h.",
    "...................hoohh",
    "..ooooooooooooooooobbbo.",
    ".obbbbbbbbbbbbbbbbbbbebo",
    "oobbbbbbbbbbbbbbbbbbbbmm",
    "o.obbbbbbbbbbbbbbbbobbmm",
    "o.obbbbbbbbbbbbbbbbooooo",
    "o.obbbbbbbbbbbbbbbbo....",
    "..osbbbbbbbbbbbbbbso....",
    "..osssssssssssssssso....",
    "..obsossoooooossobso....",
    "..obo.obo....obo.obo....",
    "..obo.obo....obo.obo....",
    "..off.off....off.off....",
  ],
  sheep: [
    "....oooooooo....",
    "..oowwwwwwwwooo.",
    ".owwwwwwwwwwommo",
    ".owwwwwwwwwwomeo",
    "owwwwwwwwwwwommo",
    "owwwwwwwwwwwwoo.",
    ".osswwwwwwwsso..",
    "..oosssssssoo...",
    "...omo...omo....",
    "...ofo...ofo....",
  ],
  // Dead cattle: flat on its side, its head down on the ground, its legs stretched out stiff along the grass and its eye shut.
  fallen: [
    "......oooooooooooo..........",
    "...ooobbbbbbbbbbbbooo.......",
    ".oobbbbbbbbbbbbbbbbbboo.h...",
    "obbbbbbbbbbbbbbbbbbbbbbohooo",
    "obssbbbbbbbbbbbbbbssbbbbbbbo",
    "ossssssssssssssssssssbboobmm",
    ".oooosssssooooooosssobbbbbmm",
    "...obbbbbbbfo..obbbbbbbfoooo",
    "....ooobbbbbbfo.ooobbbbbbfo.",
    ".......oooooooo....oooooooo.",
  ],
};
const farm = new Map<string, { map: THREE.Texture; w: number; h: number }>();

/** One of the farm's animals in the given coat, painted once and kept. */
function farmArt(kind: "ox" | "sheep" | "fallen", coat: number, east: boolean): { map: THREE.Texture; w: number; h: number } {
  const key = `${kind}:${coat}:${east}`;
  const kept = farm.get(key);
  if (kept) return kept;
  const rows = FARM[kind];
  const c = document.createElement("canvas");
  c.width = rows[0]!.length;
  c.height = rows.length;
  const g = c.getContext("2d")!;
  const body = new THREE.Color(coat);
  if (kind === "fallen") body.multiplyScalar(0.8);
  const css = (q: THREE.Color) => `#${q.getHexString()}`;
  const ink: Record<string, string> = { o: "#241c1a", b: css(body), w: css(body), s: css(body.clone().multiplyScalar(0.72)), m: kind === "sheep" ? "#3a302c" : "#d8b8a0", h: "#e8e0c8", e: kind === "sheep" ? "#e8e0c8" : "#120e0c", f: "#2e2622" };
  rows.forEach((row, y) => [...row].forEach((q, x) => {
    if (!ink[q]) return;
    g.fillStyle = ink[q]!;
    g.fillRect(east ? x : c.width - 1 - x, y, 1, 1);
  }));
  const map = new THREE.CanvasTexture(c);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = THREE.SRGBColorSpace;
  const art = { map, w: c.width, h: c.height };
  farm.set(key, art);
  return art;
}

/**
 * An animal at tile (x, y) seen from the side, `len` tiles long, in `tint` (the plain beast's coat; the others keep their own colours
 * unless `tintAll`). A dead ox or cow lies flat on its side (a picture of its own). `who`: which beast it is, for the pointer. Falls back to a plain body if the art isn't loaded.
 */
export function beast(ctx: IsoCtx, group: THREE.Group, x: number, y: number, kind: BeastKind, len: number, tint: number, opts: BeastOpts = {}): THREE.Mesh {
  const o = ctx.origin;
  const farmed = kind === "ox" || kind === "sheep";
  const frame = farmed ? null : ctx.atlas.frame(`creature/${kind}/${opts.east === false ? "w" : "e"}0`);
  let mesh: THREE.Mesh;
  if (farmed) {
    const art = farmArt(opts.dead && kind === "ox" ? "fallen" : kind, tint, opts.east !== false);
    mesh = new THREE.Mesh(plane(art.w, art.h, [art.w / 2, art.h]), new THREE.MeshLambertMaterial({ map: art.map, alphaTest: 0.5, side: THREE.DoubleSide }));
    mesh.scale.setScalar(len / (art.w / ART_TILE));
  } else if (frame) {
    const m = sheetMaterial(ctx.atlas, frame.sheet);
    const material = new THREE.MeshLambertMaterial({ map: m.map, alphaTest: 0.5, side: THREE.DoubleSide });
    if (kind === "beast" || opts.tintAll) material.color.set(tint);
    const g = plane(frame.w, frame.h, frame.foot);
    setUv(g, ctx.atlas.uv(frame));
    mesh = new THREE.Mesh(g, material);
    mesh.scale.setScalar(len / (frame.w / ART_TILE));
  } else {
    mesh = new THREE.Mesh(new THREE.CapsuleGeometry(len * 0.22, len * 0.5, 3, 8).rotateZ(Math.PI / 2).translate(0, len * 0.3, 0), new THREE.MeshLambertMaterial({ color: tint }));
  }
  mesh.position.set(x - o.x, ctx.height.at(x, y), y - o.y);
  mesh.rotation.y = ctx.yaw;
  mesh.castShadow = true;
  mesh.userData.east = opts.east !== false;
  if (opts.who) mesh.userData.who = opts.who;
  faceCamera(mesh, ctx);
  if (opts.roams && !opts.dead) glide(mesh, opts.roams, ctx);
  group.add(mesh);
  return mesh;
}
