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

/** The farm's animals, which the wild's sheets don't have, facing east. o outline, b coat, s shaded coat, m muzzle, h horn, e eye, f hoof, w fleece. */
const FARM: Record<"ox" | "sheep", string[]> = {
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
};
const farm = new Map<string, { map: THREE.Texture; w: number; h: number }>();

/** One of the farm's animals in the given coat, painted once and kept. */
function farmArt(kind: "ox" | "sheep", coat: number, east: boolean): { map: THREE.Texture; w: number; h: number } {
  const key = `${kind}:${coat}:${east}`;
  const kept = farm.get(key);
  if (kept) return kept;
  const rows = FARM[kind];
  const c = document.createElement("canvas");
  c.width = rows[0]!.length;
  c.height = rows.length;
  const g = c.getContext("2d")!;
  const body = new THREE.Color(coat);
  const css = (q: THREE.Color) => `#${q.getHexString()}`;
  const ink: Record<string, string> = { o: "#241c1a", b: css(body), w: css(body), s: css(body.clone().multiplyScalar(0.72)), m: kind === "ox" ? "#d8b8a0" : "#3a302c", h: "#e8e0c8", e: kind === "ox" ? "#120e0c" : "#e8e0c8", f: "#2e2622" };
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
 * unless `tintAll`). Lying down (dead, or asleep in the field) turns it on its side. Falls back to a plain body if the art isn't loaded.
 */
export function beast(ctx: IsoCtx, group: THREE.Group, x: number, y: number, kind: BeastKind, len: number, tint: number, opts: { lying?: boolean; tintAll?: boolean; east?: boolean } = {}): THREE.Mesh {
  const o = ctx.origin;
  const farmed = kind === "ox" || kind === "sheep";
  const frame = farmed ? null : ctx.atlas.frame(`creature/${kind}/${opts.east === false ? "w" : "e"}0`);
  let mesh: THREE.Mesh;
  if (farmed) {
    const art = farmArt(kind, tint, opts.east !== false);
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
  if (opts.lying) mesh.rotation.z = Math.PI / 2;
  mesh.castShadow = true;
  faceCamera(mesh, ctx);
  group.add(mesh);
  return mesh;
}
