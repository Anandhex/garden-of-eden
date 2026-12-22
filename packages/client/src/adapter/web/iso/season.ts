/**
 * The year on the land in the 2.5D view (N114): grass that is fresh in spring, dry by the end of summer, brown in winter; broadleaf trees
 * that blossom, turn (each in its own time) and stand bare until spring; conifers that stay as they are. The season and how far it has
 * gone come from the server (`ambience`); which tree is which comes from its tile, so a tree is the same tree all year. Only the green in
 * the art is recoloured, so a path, a stone or a trunk keeps its own colour.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";

type Ambience = Frame["ambience"];
const SEASONS = ["spring", "summer", "autumn", "winter"];

/** Where in the year, 0 (the first day of spring) to 1. */
export function yearAt(a: Ambience): number {
  const i = Math.max(0, SEASONS.indexOf(a.season));
  return (i + Math.max(0, Math.min(0.999, a.turn ?? 0.5))) / 4;
}

/** The grass over the year: when, its colour, and how far the art's green is moved to it. */
const GRASS: Array<[at: number, color: number, k: number]> = [
  [0, 0x7f7a50, 0.7],
  [0.08, 0x74963f, 0.55],
  [0.17, 0x5f9c3a, 0.35],
  [0.3, 0x4a8438, 0],
  [0.42, 0x7f8c3e, 0.4],
  [0.52, 0x948a42, 0.55],
  [0.66, 0x8f7f48, 0.7],
  [0.77, 0x7d7352, 0.82],
  [1, 0x7f7a50, 0.8],
];

export function grassAt(at: number): { color: number; k: number } {
  const i = Math.max(1, GRASS.findIndex((g) => g[0] >= at));
  const [a0, c0, k0] = GRASS[i - 1]!;
  const [a1, c1, k1] = GRASS[i]!;
  const t = Math.max(0, Math.min(1, (at - a0) / (a1 - a0)));
  return { color: new THREE.Color(c0).lerp(new THREE.Color(c1), t).getHex(), k: k0 + (k1 - k0) * t };
}

/** The crowns a broadleaf tree can have, by name: a colour, or null for the art's own green. */
export const LEAVES: Record<string, number | null> = { green: null, young: 0x86b048, white: 0xecdfe0, pink: 0xe0a8b8, yellow: 0xd2a634, orange: 0xc4702c, russet: 0x96482a };

/** What a broadleaf tree looks like now: `bare`, or a name in LEAVES. `h` and `g` (0..1) are the tree's own. */
export function leavesAt(at: number, h: number, g: number): string {
  const p = (at * 4) % 1;
  const season = SEASONS[Math.min(3, Math.floor(at * 4))]!;
  if (season === "winter") return "bare";
  if (season === "summer") return "green";
  if (season === "spring") {
    // One in six blossoms before its leaves are out.
    if (g < 0.16 && p >= h * 0.25 && p < 0.35 + h * 0.3) return g < 0.09 ? "white" : "pink";
    return p < h * 0.35 ? "bare" : p < 0.35 + h * 0.4 ? "young" : "green";
  }
  if (p < h * 0.45) return "green";
  if (p > 0.55 + h * 0.5) return "bare";
  return g < 0.4 ? "yellow" : g < 0.75 ? "orange" : "russet";
}

/** Recolour the green of a material's art: `leaf.value` is the colour, `leafK.value` how far. */
export function greenTinted<T extends THREE.MeshLambertMaterial>(m: T, color: THREE.IUniform<THREE.Color>, k: THREE.IUniform<number>): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.leaf = color;
    s.uniforms.leafK = k;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 leaf;\nuniform float leafK;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          float hi = max(diffuseColor.r, diffuseColor.b);
          float isLeaf = smoothstep(0.2, 0.4, (diffuseColor.g - hi) / max(0.001, diffuseColor.g));
          // The art's middle green (0.23 in linear light) becomes the colour itself; its shades stay shades.
          vec3 turned = leaf * clamp(diffuseColor.g / 0.23, 0.35, 1.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, turned, isLeaf * leafK);
        }`,
      );
  };
  m.customProgramCacheKey = () => "green-tinted";
  return m;
}
