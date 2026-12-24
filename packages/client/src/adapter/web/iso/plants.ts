/**
 * Herbs, berries, mushrooms and the rest of what grows on the land, for the 2.5D view (N125). A patch is a few of the same plant close
 * together, each a small picture painted here in the plant's own colours and turned to the camera like an animal of `wildlife.ts`. The shape
 * says what sort of thing it is, the bright pixels what is on it to pick.
 */
import * as THREE from "three";
import { floraKind, FLORA_IDS } from "@garden-of-eden/shared/view";
import { paintFlora } from "../flora/paint";
import type { WildArt } from "./wildlife";

/** g leaf, d leaf in shade, t stem or bark, f flower, fruit or cap, p its light part. */
const SHAPES = {
  herb: [
    "...f.....",
    "..fpf..f.",
    "...f..fpf",
    ".f.g...f.",
    "fpfg..g..",
    ".f.gg.g..",
    ".g..gg.g.",
    ".dg.gdgg.",
    "..dggdg..",
  ],
  shrub: [
    "....ggg.....",
    "..ggfggggg..",
    ".gggggggfgg.",
    "ggfgggdggggg",
    "gggggfgggdgg",
    "dgggdggggfgd",
    ".dgfggdgggd.",
    "..ddgggddd..",
    "....tdt.....",
  ],
  tree: [
    ".....ggg.....",
    "...gggfggg...",
    "..ggggggggg..",
    ".ggfggggdfgg.",
    ".gggggdggggg.",
    "gggdgggggfggg",
    ".dggfggggggd.",
    "..ddggggddd..",
    "....dtdd.....",
    ".....tt......",
    ".....tt......",
    ".....tt......",
  ],
  grass: [
    ".f...f...",
    ".f.f.f.f.",
    ".f.f.f.f.",
    ".g.f.g.g.",
    ".g.g.g.g.",
    ".g.g.g.d.",
    ".d.g.d.d.",
    ".d.d.d.d.",
  ],
  fungus: [
    "..fff....",
    ".fpffpf..",
    "ffffffff.",
    "..ppp.ff.",
    "..pp.ffff",
    "..pp..pp.",
    "..pp..pp.",
  ],
  moss: [
    "...ff.....",
    ".ffpfffpf.",
    "dffffffffd",
  ],
} as const;
type Shape = keyof typeof SHAPES;
const SHAPE_OF: Record<string, Shape> = { herb: "herb", shrub: "shrub", tree: "tree", grass: "grass", fungus: "fungus", moss: "moss", weed: "grass" };

/** What is on it (flower, fruit, cap), its light part, and the leaf where that is not plain green. */
const COLOURS: Record<string, { f: string; p?: string; g?: string }> = {
  bilberry: { f: "#3d4a92" }, birch: { f: "#d6d27a", g: "#86a850" }, blackthorn: { f: "#2f3560" }, bramble: { f: "#43204a" }, cattail: { f: "#6b4426" },
  chamomile: { f: "#f6f3e6", p: "#e8c23a" }, chanterelle: { f: "#e8a42c", p: "#f4d08a" }, comfrey: { f: "#8a5fae" }, cow_parsley: { f: "#f2f2ea" }, dandelion: { f: "#f0c81e", p: "#f8e070" },
  deathcap: { f: "#aab46a", p: "#eeeedc" }, elder: { f: "#efe9cf" }, false_chanterelle: { f: "#e07a24", p: "#f0b070" }, feverfew: { f: "#f4f4ee", p: "#e6cc50" }, field_mushroom: { f: "#ece6da", p: "#fffaf0" },
  fly_agaric: { f: "#cc2a22", p: "#fbf4ea" }, foxglove: { f: "#b8487e", p: "#e8a0c0" }, gorse: { f: "#f0ca22", g: "#5c7a34" }, hawthorn: { f: "#b8262a" }, hazel: { f: "#a8743a" }, heather: { f: "#a45a9c", g: "#6a6a48" },
  hemlock: { f: "#eceade" }, kelp: { f: "#5c5a26", g: "#4c4e22" }, kingsroot: { f: "#e0a828", p: "#fff0a0" }, mandrake: { f: "#d8b43a", p: "#8a5fae" }, mint: { f: "#a890c8", g: "#5aa060" },
  mistletoe: { f: "#f0f0dc", g: "#8c9a4c" }, moss: { f: "#6c9440", p: "#8cb45a" }, nettle: { f: "#a8b070", g: "#4a7a38" }, nightshade: { f: "#1f1a30", p: "#7a5a9a" }, oak: { f: "#9a7a3a", g: "#5c7c36" },
  puffball: { f: "#f0ece0", p: "#ffffff" }, reed: { f: "#b0985a", g: "#8a9a4c" }, rowan: { f: "#d6402a" }, sage: { f: "#7c70b0", g: "#8c9c82" }, samphire: { f: "#94b854", g: "#6c9a48" }, sea_kale: { f: "#e8ecd8", g: "#7c9c8c" },
  sorrel: { f: "#b0543a" }, thyme: { f: "#c07cb4", g: "#6c8458" }, watercress: { f: "#f0f2ea", g: "#4c9048" }, wild_garlic: { f: "#fbfbf6", g: "#4c8a3c" }, wild_strawberry: { f: "#d42c34", p: "#f8f4ec" }, willow: { f: "#c8c878", g: "#94a868" }, yarrow: { f: "#f0ece2", p: "#e4d8a0" }, ash: { f: "#8a9a50", g: "#6c9048" },
};
/** Beside a person of 18 pixels: a herb at the knee, a sapling over the head. */
const SCALE: Record<Shape, number> = { herb: 0.95, shrub: 1.25, tree: 1.7, grass: 1.2, fungus: 0.7, moss: 1 };
/** How many of it stand in a patch. */
export const PATCH: Record<Shape, number> = { herb: 5, shrub: 2, tree: 1, grass: 4, fungus: 4, moss: 3 };

const shapeOf = (sprite: string): Shape => SHAPE_OF[sprite.slice("plant/".length)] ?? "herb";
const painted = new Map<string, WildArt>();

/** A plant's picture, painted once and shared. `bare`: nothing on it now, the leaves only. */
export function plantArt(sprite: string, species: string, bare: boolean): { art: WildArt; n: number } {
  const shape = shapeOf(sprite);
  const key = `${shape}|${species}|${bare ? 1 : 0}`;
  let art = painted.get(key);
  // A tree or bush the catalog of plants knows (N129) is drawn like the others of its kind that stand about, with what there is to pick on it.
  const kind = shape === "tree" || shape === "shrub" ? floraKind(FLORA_IDS.indexOf(species) + 1) : null;
  if (!art && kind) {
    const pic = paintFlora(kind, { state: "leaf", leaf: kind.leaf, flower: null, fruit: bare ? null : (COLOURS[species]?.f ?? null) }, 0);
    const c = document.createElement("canvas");
    c.width = pic.w;
    c.height = pic.h;
    const g = c.getContext("2d")!;
    const img = g.createImageData(pic.w, pic.h);
    img.data.set(pic.px);
    g.putImageData(img, 0, 0);
    const map = new THREE.CanvasTexture(c);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    art = { map, w: c.width, h: c.height, scale: 1, up: 0 };
    painted.set(key, art);
  }
  if (!art) {
    const rows = SHAPES[shape];
    const c = document.createElement("canvas");
    c.width = rows[0]!.length;
    c.height = rows.length;
    const g = c.getContext("2d")!;
    const own = COLOURS[species] ?? { f: "#e0d8a0" };
    const leaf = new THREE.Color(own.g ?? "#5f9440");
    const css = (q: THREE.Color) => `#${q.getHexString()}`;
    const ink: Record<string, string> = { g: css(leaf), d: css(leaf.clone().multiplyScalar(0.68)), t: "#6a4c30", f: own.f, p: own.p ?? own.f };
    // With nothing to pick, a herb is its leaves: the flowers go green, and a mushroom's cap goes dull.
    if (bare) ink.f = ink.p = shape === "fungus" ? "#8c8270" : css(leaf.clone().multiplyScalar(0.85));
    rows.forEach((row, y) => [...row].forEach((q, x) => {
      if (!ink[q]) return;
      g.fillStyle = ink[q]!;
      g.fillRect(x, y, 1, 1);
    }));
    const map = new THREE.CanvasTexture(c);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.colorSpace = THREE.SRGBColorSpace;
    art = { map, w: c.width, h: c.height, scale: SCALE[shape], up: 0 };
    painted.set(key, art);
  }
  return { art, n: PATCH[shape] };
}
