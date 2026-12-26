/**
 * What grows on the land (N129): every kind of plant the world is dressed in, as data. A kind says where it grows (its country, how warm, on
 * what sort of ground, beside whose houses), its shape and size, and how it looks through the year. Placing is `flora.ts`; each view draws a
 * `form` its own way (iso/flora.ts on the web, World/Flora*.cs in Unity), so a kind added here shows in both.
 *
 * Patches carry a kind as its place in this list, from 1: add new kinds at the end.
 */

/** A plant's build. Trees, then shrubs, then what grows low, in water and in fields; last, what lies on the ground without growing. */
export const FLORA_FORMS = [
  "round", "dome", "column", "cone", "spire", "scots", "umbrella", "birch", "weeping", "gnarled", "palm", "fruit", "multi", "larch", "snag", "pollard",
  "bush", "mound", "spiny", "arch", "mat",
  "daisy", "spike", "umbel", "bell", "cup", "ball", "star", "fern", "leafy", "tuft", "plume", "reed", "cattail", "cotton", "iris", "pads", "cushion", "moss", "shroom",
  "ears", "heads", "vine",
  "log", "stump", "stones", "shells", "litter", "hummock",
] as const;
export type FloraForm = (typeof FLORA_FORMS)[number];

/** The countries plants know: every land of the realm (land/lands.ts). The steppe peoples' plains go by `steppe` too. */
export const FLORA_LANDS = ["valley", "hills", "forest", "plains", "coast", "marsh", "steppe", "desert", "snow", "mountain", "moor", "jungle", "volcanic", "badlands", "lakeland"] as const;
export type FloraLand = (typeof FLORA_LANDS)[number];

/**
 * The ground a kind takes: `tree` a tile nobody walks through; `open` grass; `wood` the floor under trees; `verge` beside a road; `bank` by
 * water; `reeds` the water's edge; `water` on it; `sand`; `hill` rough upland; `bog` wet ground; `rock` at a stone's foot; `weed` among the
 * corn; `yard` a tree planted in a settlement; `bed` a garden by a house; `crop` sown. Two are only for the second layer (`underFor`): `shrub`
 * thickets and saplings one can push through, and `litter` what lies about (logs, stones, shells, fallen leaves).
 */
export const FLORA_SPOTS = ["tree", "open", "wood", "verge", "bank", "reeds", "water", "sand", "hill", "bog", "rock", "weed", "yard", "bed", "crop", "shrub", "litter"] as const;
export type FloraSpot = (typeof FLORA_SPOTS)[number];

/** Something on a plant for part of the year: its colours (a plant has one of them) and from when to when, in shares of a year from the first day of spring. */
export interface FloraShow {
  c: string[];
  at: [number, number];
}

export interface FloraKind {
  id: string;
  name: string;
  form: FloraForm;
  /** Metres tall, as the 3D view builds it. */
  h: number;
  /** How much it likes each country (none: it grows only where it is planted). */
  land: Partial<Record<FloraLand, number>>;
  /** How warm it wants it, 0 (the far north) to 1 (the far south). */
  warm: [number, number];
  on: FloraSpot[];
  /** The peoples who plant it (culture templates), for `yard` and `bed`. */
  folk?: Partial<Record<string, number>>;
  /** The leaf in summer. */
  leaf: string;
  /** The leaf as it comes out; without it, a paler summer green. */
  young?: string;
  /** What the leaves turn to. */
  autumn?: string[];
  /** In winter: `ever` keeps its leaves, `bare` stands without, `dry` stands as straw, `gone` dies back into the ground. */
  winter: "ever" | "bare" | "dry" | "gone";
  /** For what dies back: when it is up. */
  up?: [number, number];
  flower?: FloraShow;
  fruit?: FloraShow;
  bark?: string;
}

type Lands = FloraKind["land"];
type More = Partial<Pick<FloraKind, "folk" | "young" | "autumn" | "up" | "flower" | "fruit" | "bark">>;
const kind = (id: string, name: string, form: FloraForm, h: number, land: Lands, warm: [number, number], on: string, leaf: string, winter: FloraKind["winter"], more: More = {}): FloraKind => ({
  id, name, form, h, land, warm, on: on.split(" ") as FloraSpot[], leaf, winter, ...more,
});
const show = (at: [number, number], ...c: string[]): FloraShow => ({ c, at });

const GOLD = ["#d2a634", "#c98f2c"];
const RUST = ["#c4702c", "#96482a", "#b5582a"];
const GREY = "#8d8578";
const BROWN = "#6b4d36";

const KINDS: readonly FloraKind[] = [
  // ---- broadleaf trees of the temperate lands ----
  kind("oak", "an oak", "round", 9, { forest: 5, valley: 4, plains: 3, hills: 1 }, [0.25, 0.85], "tree", "#4f7a32", "bare", { young: "#a3a848", autumn: ["#b5762c", "#9a6a30", "#8a5228"], fruit: show([0.55, 0.7], "#9a7a3a") }),
  kind("beech", "a beech", "dome", 10, { forest: 4, valley: 2, hills: 1 }, [0.3, 0.7], "tree", "#4a7d34", "bare", { young: "#9cc850", autumn: ["#c8762a", "#b0602a"], bark: "#9a968c" }),
  kind("copper_beech", "a copper beech", "dome", 9.5, { valley: 0.4, forest: 0.3 }, [0.35, 0.7], "tree yard", "#6e3436", "bare", { folk: { river: 0.5, imperial: 0.3 }, young: "#a5524a", autumn: ["#b0602a"], bark: "#9a968c" }),
  kind("ash", "an ash", "round", 10, { forest: 2, valley: 3, hills: 1, plains: 1 }, [0.2, 0.7], "tree", "#6c9048", "bare", { autumn: ["#d8c04a", "#c8b850"], bark: "#8f8c78" }),
  kind("elm", "an elm", "dome", 10.5, { valley: 3, plains: 3 }, [0.3, 0.75], "tree yard", "#55803a", "bare", { folk: { river: 1 }, autumn: ["#d4b03a"] }),
  kind("lime", "a lime tree", "dome", 9.5, { valley: 2, forest: 1.5 }, [0.25, 0.7], "tree yard", "#6a9a3c", "bare", { folk: { river: 2, forest: 1 }, autumn: ["#dcc048"], flower: show([0.28, 0.38], "#e8e0a0") }),
  kind("sycamore", "a sycamore", "dome", 10, { valley: 1.5, hills: 1.5, coast: 1 }, [0.2, 0.7], "tree yard", "#4c7638", "bare", { folk: { highland: 1 }, autumn: ["#c89a34", "#a8702c"] }),
  kind("field_maple", "a field maple", "round", 6.5, { valley: 2, plains: 1.5, forest: 1 }, [0.35, 0.8], "tree", "#64903a", "bare", { autumn: ["#e8b02c", "#e09a28"] }),
  kind("hornbeam", "a hornbeam", "round", 8, { forest: 2, valley: 1 }, [0.3, 0.7], "tree", "#567f36", "bare", { autumn: ["#c8a03a"], bark: "#87857a" }),
  kind("sweet_chestnut", "a sweet chestnut", "dome", 9.5, { forest: 2, valley: 1.5, hills: 1 }, [0.55, 0.95], "tree yard", "#5c8838", "bare", { folk: { imperial: 1 }, autumn: ["#cc9a30"], flower: show([0.3, 0.4], "#e6dca0"), fruit: show([0.55, 0.68], "#a8b850") }),
  kind("wild_cherry", "a wild cherry", "fruit", 7, { forest: 1.5, valley: 2, hills: 0.7 }, [0.25, 0.75], "tree yard", "#5a8a3c", "bare", { folk: { river: 1.5, forest: 1 }, autumn: ["#c8442e", "#d8702c"], flower: show([0.08, 0.19], "#f8eef0", "#f4d8e0"), fruit: show([0.3, 0.42], "#b8202c"), bark: "#7a4a40" }),
  kind("rowan", "a rowan", "fruit", 6, { hills: 4, forest: 1.5 }, [0, 0.55], "tree yard", "#5a8644", "bare", { folk: { highland: 4 }, autumn: ["#c8482c", "#d87a30"], flower: show([0.2, 0.3], "#f2eedc"), fruit: show([0.42, 0.72], "#d6402a"), bark: GREY }),
  kind("aspen", "an aspen", "birch", 8.5, { forest: 2, hills: 1.5, steppe: 1.5, plains: 0.6 }, [0, 0.55], "tree", "#7ba450", "bare", { autumn: ["#ecc030", "#e8a82c"], bark: "#b8b8a0" }),
  kind("birch", "a silver birch", "birch", 9, { forest: 4, hills: 3, marsh: 2, steppe: 1 }, [0, 0.55], "tree", "#86a850", "bare", { autumn: ["#e6c23a", "#dcae34"], bark: "#e8e4da" }),
  kind("dwarf_birch", "dwarf birch", "bush", 1.1, { hills: 2, marsh: 1.5, forest: 0.5 }, [0, 0.25], "tree hill bog shrub", "#6c8c40", "bare", { autumn: ["#c8542c", "#d88a30"], bark: "#7a5a48" }),
  kind("alder", "an alder", "multi", 7.5, { marsh: 4, valley: 1, forest: 1 }, [0.1, 0.75], "tree", "#4a7038", "bare", { fruit: show([0.6, 0.98], "#4a3828"), bark: "#5a5048" }),
  kind("willow", "a willow", "weeping", 7.5, { marsh: 4, valley: 1.2, steppe: 0.4 }, [0.2, 0.85], "tree", "#94a868", "bare", { young: "#c0cc70", autumn: ["#d8cc5a"], bark: "#7a6a4c" }),
  kind("pollard_willow", "a pollard willow", "pollard", 4.5, { marsh: 1.5, valley: 0.5 }, [0.3, 0.7], "tree yard", "#8ea85c", "bare", { folk: { river: 2 }, autumn: ["#d0c04c"], bark: "#75664a" }),
  kind("goat_willow", "a goat willow", "multi", 4.5, { marsh: 3, hills: 1, forest: 1 }, [0, 0.6], "tree", "#7c9858", "bare", { flower: show([0, 0.09], "#e8e0a0"), autumn: ["#c8b448"] }),
  kind("black_poplar", "a black poplar", "round", 11, { valley: 1.2, marsh: 1, plains: 1 }, [0.35, 0.8], "tree", "#66903c", "bare", { young: "#b89448", autumn: ["#e0c23c"] }),
  kind("hazel", "a hazel", "multi", 4.5, { forest: 2.5, valley: 2, hills: 1 }, [0.15, 0.7], "tree", "#6a9440", "bare", { flower: show([0.86, 1], "#d8cc70"), autumn: ["#d8b840"], fruit: show([0.5, 0.65], "#a8743a") }),
  // ---- the north: pine, spruce and larch ----
  kind("spruce", "a spruce", "cone", 11, { forest: 7, hills: 2 }, [0, 0.45], "tree yard", "#2f5a3c", "ever", { folk: { forest: 2 }, fruit: show([0.5, 1], "#8a5a34") }),
  kind("fir", "a silver fir", "cone", 11, { forest: 2, hills: 2 }, [0.25, 0.65], "tree", "#3a6848", "ever", { bark: GREY }),
  kind("scots_pine", "a Scots pine", "scots", 10, { hills: 4, forest: 3, coast: 1, marsh: 0.6 }, [0, 0.6], "tree yard", "#4a7050", "ever", { folk: { highland: 2, forest: 1 }, bark: "#b06a44" }),
  kind("arolla_pine", "a stone-hill pine", "cone", 7.5, { hills: 2 }, [0, 0.3], "tree", "#3f6650", "ever", { bark: "#7c5a44" }),
  kind("larch", "a larch", "larch", 10.5, { forest: 2.5, hills: 2.5 }, [0, 0.5], "tree yard", "#6c9c50", "bare", { folk: { forest: 1 }, young: "#a8d068", autumn: ["#e2b034", "#d89a2c"] }),
  kind("yew", "a yew", "dome", 6, { forest: 0.7, hills: 0.6, valley: 0.5 }, [0.3, 0.7], "tree yard", "#2c4c2e", "ever", { folk: { highland: 0.6, river: 0.8 }, fruit: show([0.5, 0.75], "#c8382c"), bark: "#7a4434" }),
  kind("holly", "a holly", "spire", 5, { forest: 1.5, valley: 0.7, hills: 0.5 }, [0.3, 0.7], "tree", "#2e5630", "ever", { fruit: show([0.6, 1], "#cc2a26"), bark: GREY }),
  kind("juniper", "a juniper", "spire", 3, { hills: 2, steppe: 1, coast: 0.6 }, [0, 0.8], "tree", "#50705c", "ever", { fruit: show([0.5, 1], "#4a5a80") }),
  kind("snag", "a dead tree", "snag", 6.5, { marsh: 1.2, forest: 0.4, hills: 0.4 }, [0, 0.9], "tree", "#7a7060", "bare", { bark: "#8c8272" }),
  // ---- the south ----
  kind("stone_pine", "a stone pine", "umbrella", 9, { coast: 4, hills: 2, valley: 1.5, plains: 1 }, [0.62, 1], "tree yard", "#4f7a40", "ever", { folk: { coastal: 2, imperial: 2 }, bark: "#a8704c" }),
  kind("aleppo_pine", "an Aleppo pine", "scots", 8, { coast: 3, hills: 3 }, [0.7, 1], "tree", "#6e9450", "ever", { bark: "#9a7460" }),
  kind("cypress", "a cypress", "column", 9.5, { valley: 1.5, hills: 1.5, coast: 1 }, [0.62, 1], "tree yard", "#2f5236", "ever", { folk: { imperial: 5, coastal: 1 } }),
  kind("olive", "an olive tree", "gnarled", 4.8, { hills: 3, valley: 3, coast: 2.5, plains: 2 }, [0.66, 1], "tree yard", "#8a9c78", "ever", { folk: { imperial: 3, coastal: 3 }, flower: show([0.2, 0.28], "#eeeed0"), fruit: show([0.58, 0.8], "#4a3a52", "#6a7a3a"), bark: "#8a8070" }),
  kind("holm_oak", "a holm oak", "round", 7.5, { forest: 5, hills: 3, valley: 2, coast: 1, plains: 1.5 }, [0.65, 1], "tree", "#466640", "ever", { young: "#8c9c70", bark: "#5c5248" }),
  kind("cork_oak", "a cork oak", "round", 7, { forest: 3, plains: 1.5 }, [0.75, 1], "tree", "#567448", "ever", { bark: "#a86a48" }),
  kind("plane", "a plane tree", "dome", 10.5, { valley: 1.5, marsh: 0.8 }, [0.55, 1], "tree yard", "#6c983c", "bare", { folk: { imperial: 3, coastal: 1.5 }, autumn: ["#cc9c40", "#b8843a"], bark: "#c0b898" }),
  kind("fig", "a fig tree", "fruit", 4.2, { coast: 1, valley: 0.7 }, [0.65, 1], "tree yard", "#5c8c40", "bare", { folk: { coastal: 3, imperial: 2 }, fruit: show([0.36, 0.55], "#5a3a5c"), bark: "#a09a90" }),
  kind("almond", "an almond tree", "fruit", 4.5, { hills: 1.5, valley: 1, steppe: 0.4 }, [0.62, 1], "tree yard", "#7c9c50", "bare", { folk: { imperial: 1.5, coastal: 1 }, flower: show([0.93, 1.06], "#f8d8e2", "#f6eef0"), autumn: GOLD }),
  kind("lemon", "a lemon tree", "fruit", 3.6, {}, [0.75, 1], "yard", "#467c34", "ever", { folk: { coastal: 2.5 }, flower: show([0.1, 0.3], "#fbf8f0"), fruit: show([0, 1], "#f0d030") }),
  kind("pomegranate", "a pomegranate", "fruit", 3.6, { coast: 0.5, steppe: 0.3 }, [0.7, 1], "tree yard", "#5a8a3a", "bare", { folk: { coastal: 1.5, steppe: 1 }, flower: show([0.22, 0.42], "#e84a24"), fruit: show([0.5, 0.68], "#c83c34"), autumn: ["#e2bc3c"] }),
  kind("fan_palm", "a fan palm", "palm", 5, { coast: 1.6 }, [0.82, 1], "tree yard", "#6c9444", "ever", { folk: { coastal: 1.5 }, bark: "#8a7050" }),
  kind("tamarisk", "a tamarisk", "multi", 3.8, { coast: 3, steppe: 0.8, marsh: 0.8 }, [0.55, 1], "tree yard", "#86a282", "bare", { folk: { coastal: 1 }, flower: show([0.12, 0.42], "#e8a8c0"), autumn: ["#d0b060"] }),
  kind("bay", "a bay tree", "spire", 5, { valley: 1, coast: 0.8, forest: 0.8 }, [0.65, 1], "tree yard", "#3e6a38", "ever", { folk: { imperial: 2, coastal: 1 } }),
  kind("strawberry_tree", "a strawberry tree", "multi", 4.2, { hills: 1.5, coast: 1.5, forest: 1.5 }, [0.7, 1], "tree", "#447038", "ever", { flower: show([0.6, 0.8], "#f4ecd8"), fruit: show([0.6, 0.85], "#dc4a28", "#e8902c"), bark: "#a05a3c" }),
  kind("judas_tree", "a redbud", "fruit", 5, { hills: 0.8, valley: 0.8 }, [0.65, 1], "tree yard", "#6e9850", "bare", { folk: { imperial: 1.5 }, flower: show([0.05, 0.18], "#d458a0"), autumn: ["#dcb440"] }),
  // ---- the steppe ----
  kind("siberian_elm", "a steppe elm", "round", 6.5, { steppe: 3 }, [0.1, 0.9], "tree yard", "#6c8c40", "bare", { folk: { steppe: 2 }, autumn: ["#d8bc44"] }),
  kind("lombardy_poplar", "a tall poplar", "column", 11.5, { steppe: 1 }, [0.3, 1], "tree yard", "#6e9840", "bare", { folk: { steppe: 3, imperial: 1 }, autumn: ["#e8c638"] }),
  kind("saxaul", "a saxaul", "gnarled", 3.2, { steppe: 2.5 }, [0.35, 1], "tree", "#8c9870", "ever", { bark: "#a89c88" }),
  kind("russian_olive", "an oleaster", "gnarled", 4.4, { steppe: 2 }, [0.2, 1], "tree yard", "#a4b094", "bare", { folk: { steppe: 1 }, flower: show([0.22, 0.32], "#ecd85a"), fruit: show([0.5, 0.7], "#c8a050") }),
  kind("wild_apricot", "a wild apricot", "fruit", 4.6, { steppe: 1.5 }, [0.3, 1], "tree yard", "#6a9444", "bare", { folk: { steppe: 3 }, flower: show([0.05, 0.14], "#fae4ea", "#f4c8d4"), fruit: show([0.32, 0.42], "#eca03a"), autumn: ["#e09030"] }),
  kind("pea_shrub", "a pea shrub", "spiny", 1.9, { steppe: 3 }, [0, 0.9], "tree open shrub", "#86a048", "bare", { flower: show([0.14, 0.27], "#f0cc34"), autumn: GOLD }),
  // ---- fruit trees people plant ----
  kind("apple", "an apple tree", "fruit", 4.8, { valley: 0.6, forest: 0.3 }, [0.2, 0.75], "tree yard", "#5e9040", "bare", { folk: { river: 5, highland: 0.8, forest: 1.5 }, flower: show([0.13, 0.22], "#fae8ec", "#f6d4dc"), fruit: show([0.45, 0.64], "#c83a2c", "#d8b83c"), autumn: ["#d2b040"] }),
  kind("pear", "a pear tree", "column", 6, { valley: 0.4 }, [0.3, 0.8], "yard", "#588a3c", "bare", { folk: { river: 2.5, imperial: 1 }, flower: show([0.1, 0.18], "#fbf8f2"), fruit: show([0.48, 0.62], "#c0b040"), autumn: ["#c8742c"] }),
  kind("plum", "a plum tree", "fruit", 4.5, { valley: 0.4, steppe: 0.3 }, [0.25, 0.8], "tree yard", "#5a8440", "bare", { folk: { river: 2, steppe: 1, forest: 1 }, flower: show([0.05, 0.14], "#fbf6f4"), fruit: show([0.44, 0.58], "#54306a"), autumn: ["#c89a38"] }),
  kind("quince", "a quince", "fruit", 3.8, {}, [0.45, 0.95], "yard", "#7a9858", "bare", { folk: { river: 1, imperial: 1.5 }, flower: show([0.15, 0.24], "#f8e0e4"), fruit: show([0.54, 0.7], "#e8c638"), autumn: ["#d8b444"] }),
  kind("mulberry", "a mulberry", "round", 5.5, {}, [0.5, 1], "yard", "#548440", "bare", { folk: { imperial: 1.5, coastal: 1, steppe: 1.5 }, fruit: show([0.32, 0.5], "#4c1f3a"), autumn: ["#e2c03c"] }),
  kind("medlar", "a medlar", "fruit", 3.8, { valley: 0.3 }, [0.35, 0.8], "yard", "#648c40", "bare", { folk: { river: 1.2 }, flower: show([0.18, 0.27], "#faf6ee"), fruit: show([0.55, 0.75], "#a0703c"), autumn: ["#c8602c", "#d89034"] }),
  kind("walnut", "a walnut tree", "dome", 9, { valley: 0.5, steppe: 0.4 }, [0.45, 0.95], "tree yard", "#6a9444", "bare", { folk: { river: 0.8, steppe: 1, imperial: 0.8 }, autumn: ["#c8a03c"], bark: "#9c968a" }),
  // ---- hedge and heath ----
  kind("hawthorn", "a hawthorn", "round", 4, { plains: 5, valley: 3, hills: 1.5, coast: 0.8 }, [0.15, 0.8], "tree", "#4e7c36", "bare", { flower: show([0.15, 0.27], "#fbf4f0"), fruit: show([0.52, 0.78], "#b8262a"), autumn: ["#c08034", "#a85030"] }),
  kind("blackthorn", "a blackthorn", "multi", 3, { plains: 2, valley: 1.5, coast: 1 }, [0.2, 0.75], "tree", "#54783c", "bare", { flower: show([0, 0.1], "#fafaf4"), fruit: show([0.52, 0.76], "#2f3560"), autumn: GOLD, bark: "#3c3430" }),
  kind("elder", "an elder", "multi", 3.8, { valley: 1.5, forest: 1.2, plains: 1 }, [0.25, 0.75], "tree yard", "#5c8a3e", "bare", { folk: { river: 0.7 }, flower: show([0.23, 0.36], "#f2eccf"), fruit: show([0.46, 0.62], "#2a1c34"), autumn: ["#d0b858"] }),
  kind("spindle", "a spindle", "multi", 3, { valley: 0.6, forest: 0.6 }, [0.35, 0.75], "tree", "#588440", "bare", { fruit: show([0.54, 0.76], "#e0568c"), autumn: ["#d2404c"] }),
  kind("dog_rose", "a dog rose", "arch", 1.6, { valley: 1, plains: 1.4, hills: 0.7, steppe: 0.8 }, [0.15, 0.85], "tree shrub", "#5a8440", "bare", { flower: show([0.23, 0.38], "#f4bccc", "#fae6ea"), fruit: show([0.5, 0.88], "#d8382a") }),
  kind("bramble", "brambles", "arch", 1.2, { forest: 1.5, valley: 1.5, plains: 1 }, [0.2, 0.75], "tree wood shrub", "#4c7434", "bare", { flower: show([0.25, 0.45], "#f0e4ea"), fruit: show([0.44, 0.64], "#43204a", "#9a2c3c"), autumn: ["#a84a34", "#c88a3a"] }),
  kind("gorse", "gorse", "spiny", 1.6, { hills: 2.5, coast: 2, plains: 0.8 }, [0.2, 0.7], "tree hill shrub", "#5c7a34", "ever", { flower: show([0.88, 1.28], "#f0ca22") }),
  kind("broom", "broom", "spiny", 1.7, { hills: 2, plains: 0.8, coast: 1 }, [0.3, 1], "tree hill shrub", "#64863a", "ever", { flower: show([0.14, 0.32], "#f4d22c") }),
  kind("heather", "heather", "mound", 0.45, { hills: 6, marsh: 1.5, forest: 0.4 }, [0, 0.55], "hill open rock", "#62734a", "ever", { flower: show([0.37, 0.6], "#a45a9c", "#b878b0") }),
  kind("bell_heather", "bell heather", "mound", 0.35, { hills: 3, coast: 1 }, [0.1, 0.6], "hill rock", "#4c6844", "ever", { flower: show([0.28, 0.5], "#c0447c") }),
  kind("bilberry", "bilberry", "mound", 0.4, { hills: 2, forest: 3 }, [0, 0.45], "hill wood", "#6c9444", "bare", { fruit: show([0.35, 0.52], "#3d4a92"), autumn: ["#c04434"] }),
  kind("lingonberry", "lingonberry", "mat", 0.2, { forest: 3.5, hills: 1.5, marsh: 0.7 }, [0, 0.35], "wood hill", "#3e6838", "ever", { flower: show([0.24, 0.34], "#fae8ea"), fruit: show([0.45, 0.66], "#cc2430") }),
  kind("crowberry", "crowberry", "mat", 0.2, { hills: 2, marsh: 1.5, coast: 0.6 }, [0, 0.3], "hill bog", "#4c6838", "ever", { fruit: show([0.38, 0.6], "#1f1c26") }),
  kind("labrador_tea", "marsh tea", "mound", 0.7, { marsh: 2.5, forest: 0.8 }, [0, 0.35], "bog wood", "#56704a", "ever", { flower: show([0.22, 0.36], "#f8f8ee") }),
  kind("bog_myrtle", "bog myrtle", "bush", 0.9, { marsh: 2.5, hills: 0.4 }, [0.1, 0.6], "bog bank shrub", "#7c9458", "bare", { flower: show([0.05, 0.18], "#c8743c"), autumn: ["#c8a844"] }),
  // ---- garrigue and maquis ----
  kind("lavender", "lavender", "mound", 0.6, { hills: 3, valley: 1, coast: 1 }, [0.62, 1], "hill open bed", "#8a9a80", "ever", { folk: { imperial: 3, coastal: 2 }, flower: show([0.27, 0.46], "#7a62b8", "#8a72c8") }),
  kind("rosemary", "rosemary", "bush", 0.9, { coast: 2.5, hills: 2 }, [0.65, 1], "hill rock bed shrub", "#5c7a64", "ever", { folk: { imperial: 1.5, coastal: 2 }, flower: show([0.92, 1.24], "#8a9cd8") }),
  kind("rockrose", "rockrose", "bush", 0.9, { hills: 3, coast: 2.5, forest: 1 }, [0.65, 1], "hill open wood", "#7c9068", "ever", { flower: show([0.11, 0.3], "#e07ab0", "#fbf6f0") }),
  kind("lentisk", "a mastic bush", "bush", 1.6, { coast: 3, hills: 2, plains: 0.6 }, [0.7, 1], "tree shrub", "#48683a", "ever", { fruit: show([0.5, 0.8], "#b83a34") }),
  kind("myrtle", "myrtle", "bush", 1.5, { coast: 1.5, valley: 0.8 }, [0.7, 1], "tree bed shrub", "#3c6834", "ever", { folk: { imperial: 1, coastal: 1 }, flower: show([0.28, 0.44], "#fbf8f0"), fruit: show([0.6, 0.85], "#2c2c50") }),
  kind("oleander", "an oleander", "multi", 2.6, { valley: 1, coast: 0.8, marsh: 0.8 }, [0.75, 1], "tree yard bed", "#56804a", "ever", { folk: { coastal: 3, imperial: 1 }, flower: show([0.24, 0.56], "#e8709a", "#faf0f0") }),
  kind("spurge_bush", "tree spurge", "mound", 1, { coast: 2, hills: 1.5 }, [0.75, 1], "hill rock shrub", "#8cac50", "dry", { flower: show([0.98, 1.2], "#dce04c"), autumn: ["#c8603c"] }),
  kind("wild_thyme", "wild thyme", "mat", 0.14, { hills: 3, plains: 0.8, coast: 1, steppe: 1.5 }, [0.15, 1], "hill open rock", "#6c8458", "ever", { flower: show([0.26, 0.5], "#c07cb4") }),
  kind("sage", "sage", "bush", 0.6, { hills: 1.2, steppe: 1.5, plains: 0.5 }, [0.5, 1], "hill open bed", "#8c9c82", "ever", { folk: { imperial: 1, river: 1, steppe: 0.7 }, flower: show([0.2, 0.36], "#7c70b0") }),
  // ---- meadow flowers ----
  kind("ox_eye_daisy", "ox-eye daisies", "daisy", 0.55, { valley: 4, plains: 3, hills: 1, forest: 1.5, marsh: 0.8 }, [0.05, 0.75], "open verge", "#5c8c40", "gone", { flower: show([0.2, 0.44], "#fbf8f0") }),
  kind("common_daisy", "daisies", "star", 0.12, { valley: 2, plains: 2, coast: 1, forest: 1, marsh: 1 }, [0.1, 0.8], "open", "#5c9440", "ever", { flower: show([0.03, 0.6], "#fbf6f4") }),
  kind("buttercup", "buttercups", "cup", 0.5, { valley: 4, plains: 2.5, marsh: 1, hills: 1 }, [0.1, 0.7], "open bank", "#5a9040", "gone", { flower: show([0.15, 0.4], "#f2ce22") }),
  kind("poppy", "poppies", "cup", 0.5, { plains: 3, valley: 1.5, steppe: 0.8, hills: 0.7 }, [0.35, 1], "open weed verge", "#6a9050", "gone", { flower: show([0.2, 0.42], "#d8281e"), up: [0.05, 0.55] }),
  kind("cornflower", "cornflowers", "daisy", 0.6, { plains: 2.5, valley: 1 }, [0.25, 0.8], "weed open", "#7c9870", "gone", { flower: show([0.25, 0.48], "#3a62c8"), up: [0.08, 0.6] }),
  kind("corncockle", "corncockle", "cup", 0.75, { plains: 1.2, valley: 0.8 }, [0.3, 0.85], "weed", "#7c9868", "gone", { flower: show([0.24, 0.42], "#c0569c"), up: [0.08, 0.55] }),
  kind("corn_marigold", "corn marigolds", "daisy", 0.45, { plains: 1.2, valley: 0.8, coast: 0.6 }, [0.3, 0.9], "weed", "#6c9458", "gone", { flower: show([0.26, 0.52], "#f0b81c"), up: [0.08, 0.6] }),
  kind("cowslip", "cowslips", "bell", 0.25, { valley: 2, plains: 2, forest: 0.8 }, [0.15, 0.65], "open", "#6c9848", "gone", { flower: show([0.08, 0.2], "#f0cc3c"), up: [0, 0.5] }),
  kind("red_clover", "red clover", "ball", 0.3, { valley: 2.5, plains: 2, forest: 1, marsh: 0.8 }, [0.05, 0.8], "open", "#4f8a3c", "gone", { flower: show([0.2, 0.55], "#c4588c") }),
  kind("knapweed", "knapweed", "ball", 0.7, { plains: 2, valley: 1.5, hills: 1, steppe: 1, forest: 0.8, marsh: 0.5 }, [0.15, 0.85], "open verge", "#64864c", "gone", { flower: show([0.32, 0.55], "#9c4a9c") }),
  kind("scabious", "scabious", "ball", 0.6, { hills: 1.2, plains: 1.5, steppe: 0.8 }, [0.2, 0.85], "open hill", "#6c8c54", "gone", { flower: show([0.34, 0.58], "#8a94d4") }),
  kind("harebell", "harebells", "bell", 0.3, { hills: 2.5, plains: 0.8, steppe: 0.7 }, [0, 0.55], "hill open rock", "#6c8c50", "gone", { flower: show([0.32, 0.58], "#7a90dc") }),
  kind("yarrow", "yarrow", "umbel", 0.5, { plains: 2, valley: 1.5, hills: 1, steppe: 1.2, forest: 1, marsh: 0.6 }, [0.05, 0.8], "open verge", "#6a8a4c", "gone", { flower: show([0.26, 0.58], "#f2eee2") }),
  kind("cow_parsley", "cow parsley", "umbel", 1, { valley: 3, plains: 2, forest: 1 }, [0.2, 0.65], "verge wood", "#5c8c3c", "gone", { flower: show([0.12, 0.28], "#f6f6ee"), up: [0, 0.5] }),
  kind("ragwort", "ragwort", "umbel", 0.8, { plains: 1, coast: 1.5, valley: 0.6 }, [0.2, 0.75], "verge open sand", "#5a7c3c", "gone", { flower: show([0.33, 0.58], "#eebf1e") }),
  kind("mullein", "mullein", "spike", 1.5, { hills: 0.8, plains: 1, steppe: 1.5, coast: 0.5 }, [0.35, 1], "verge open", "#98a888", "gone", { flower: show([0.28, 0.5], "#f0d448") }),
  kind("vipers_bugloss", "viper's bugloss", "spike", 0.7, { coast: 1.2, hills: 0.8, steppe: 1.2, plains: 0.8 }, [0.35, 1], "verge open sand", "#6c8860", "gone", { flower: show([0.25, 0.5], "#4060c8") }),
  kind("thistle", "thistles", "ball", 1, { plains: 1.3, valley: 1, hills: 1, steppe: 1, coast: 0.6, forest: 0.8, marsh: 0.8 }, [0.1, 1], "verge open", "#7a9468", "dry", { flower: show([0.32, 0.55], "#a8489c") }),
  kind("teasel", "teasels", "ball", 1.5, { valley: 0.8, plains: 0.7 }, [0.35, 0.8], "verge bank", "#74925a", "dry", { flower: show([0.35, 0.48], "#b494c8") }),
  kind("dandelion", "dandelions", "star", 0.2, { valley: 2, plains: 2, forest: 0.4 }, [0.1, 0.8], "verge open", "#5a9038", "gone", { flower: show([0.05, 0.3], "#f0c81e"), up: [0, 0.65] }),
  kind("chicory", "chicory", "daisy", 0.9, { plains: 1.2, valley: 0.8, steppe: 1 }, [0.45, 1], "verge", "#64884c", "gone", { flower: show([0.32, 0.55], "#6c94e4") }),
  kind("dock", "docks", "leafy", 0.7, { valley: 1.2, plains: 1, marsh: 0.7 }, [0.1, 0.8], "verge bank", "#5c8038", "dry", { autumn: ["#a04a2c"], fruit: show([0.35, 0.7], "#9a4a2c") }),
  kind("nettle", "nettles", "leafy", 0.9, { valley: 1.5, forest: 1, plains: 0.7 }, [0.1, 0.8], "verge wood", "#4a7a38", "gone"),
  // ---- grasses ----
  kind("meadow_grass", "long grass", "tuft", 0.5, { valley: 5, plains: 6, hills: 2, forest: 1.5, coast: 2, marsh: 2 }, [0, 0.8], "open verge wood", "#6f9a42", "dry", { autumn: ["#b8a458"] }),
  kind("quaking_grass", "quaking grass", "plume", 0.45, { hills: 1.2, plains: 1.5, valley: 1, forest: 0.8 }, [0.1, 0.8], "open", "#8a9c58", "dry", { flower: show([0.25, 0.5], "#c8a878"), autumn: ["#c0a868"] }),
  kind("moor_grass", "moor grass", "tuft", 0.7, { hills: 3.5, marsh: 2 }, [0, 0.5], "hill bog", "#8a9850", "dry", { autumn: ["#c89a48", "#c0803a"] }),
  kind("feather_grass", "feather grass", "plume", 0.75, { steppe: 7 }, [0.1, 1], "open hill verge", "#96a468", "dry", { flower: show([0.18, 0.48], "#f2ecd8"), autumn: ["#d0bc80"] }),
  kind("fescue", "blue fescue", "tuft", 0.35, { steppe: 3.5, hills: 1.2, coast: 0.8 }, [0, 1], "open hill", "#8ca48c", "dry", { autumn: ["#c0b080"] }),
  kind("wormwood", "wormwood", "bush", 0.6, { steppe: 4, coast: 0.4 }, [0.1, 1], "open verge", "#a4ac94", "dry", { autumn: ["#b8b090"], flower: show([0.42, 0.6], "#d0c868") }),
  kind("esparto", "esparto grass", "tuft", 0.9, { hills: 1.5, coast: 1.5, plains: 2.5 }, [0.75, 1], "open hill", "#a4a864", "dry", { autumn: ["#ccb068"] }),
  kind("wild_oats", "wild oats", "plume", 0.8, { plains: 3, valley: 2, hills: 1, forest: 1, marsh: 0.8 }, [0.68, 1], "open verge", "#9ca458", "dry", { flower: show([0.15, 0.5], "#dcc488"), autumn: ["#d4bc78"] }),
  // ---- steppe flowers ----
  kind("steppe_tulip", "wild tulips", "cup", 0.3, { steppe: 4 }, [0.15, 1], "open", "#8aa474", "gone", { flower: show([0.06, 0.2], "#e03a24", "#f0c42c", "#f6ece0"), up: [0, 0.32] }),
  kind("pheasants_eye", "yellow pheasant's eye", "star", 0.3, { steppe: 2 }, [0.05, 0.7], "open", "#6c9850", "gone", { flower: show([0.04, 0.17], "#f4d020"), up: [0, 0.4] }),
  kind("steppe_peony", "steppe peonies", "cup", 0.45, { steppe: 2 }, [0.2, 0.9], "open", "#588448", "gone", { flower: show([0.13, 0.23], "#b81e3a"), up: [0, 0.55] }),
  kind("dwarf_iris", "dwarf irises", "iris", 0.25, { steppe: 2, hills: 0.4 }, [0.2, 1], "open hill", "#7c9c68", "gone", { flower: show([0.07, 0.18], "#6a4cb0", "#ecd860"), up: [0, 0.55] }),
  kind("steppe_sage", "violet sage", "spike", 0.55, { steppe: 3 }, [0.2, 1], "open verge", "#6c8c54", "gone", { flower: show([0.22, 0.42], "#6644b0") }),
  kind("sea_lavender", "statice", "umbel", 0.4, { steppe: 1.2, coast: 1.5 }, [0.2, 1], "open sand", "#74905c", "dry", { flower: show([0.35, 0.56], "#a48cd4") }),
  // ---- the woodland floor ----
  kind("bluebell", "bluebells", "bell", 0.35, { forest: 6, valley: 2.5 }, [0.3, 0.65], "wood", "#4c8a3e", "gone", { flower: show([0.11, 0.23], "#5a60c8"), up: [0, 0.38] }),
  kind("wood_anemone", "wood anemones", "star", 0.18, { forest: 4, valley: 1.2 }, [0.1, 0.65], "wood", "#5a9044", "gone", { flower: show([0.02, 0.14], "#fbf8fa"), up: [0, 0.3] }),
  kind("snowdrop", "snowdrops", "bell", 0.16, { forest: 1.2, valley: 1.2 }, [0.25, 0.65], "wood bed", "#6c9c70", "gone", { folk: { river: 1.5 }, flower: show([0.86, 1.04], "#ffffff"), up: [0.84, 1.15] }),
  kind("primrose", "primroses", "star", 0.16, { forest: 2, valley: 2, hills: 0.4 }, [0.25, 0.7], "wood bank bed", "#6c9c48", "gone", { folk: { river: 1.5, highland: 1 }, flower: show([0.98, 1.17], "#f4eaa0"), up: [0.95, 1.65] }),
  kind("wild_garlic", "wild garlic", "ball", 0.35, { forest: 2.5, valley: 1 }, [0.25, 0.65], "wood", "#4c8a3c", "gone", { flower: show([0.12, 0.25], "#fbfbf6"), up: [0, 0.36] }),
  kind("foxglove", "foxgloves", "spike", 1.3, { forest: 2.5, hills: 1, valley: 0.8 }, [0.2, 0.7], "wood verge bed", "#5c8a48", "gone", { folk: { river: 1.2, highland: 1 }, flower: show([0.24, 0.42], "#b8487e", "#f0e4e8") }),
  kind("lily_of_the_valley", "lily of the valley", "bell", 0.2, { forest: 1.6 }, [0.1, 0.6], "wood", "#4a8444", "gone", { flower: show([0.16, 0.27], "#fcfcf6"), fruit: show([0.4, 0.55], "#d84a2c"), up: [0.06, 0.58] }),
  kind("bracken", "bracken", "fern", 1, { forest: 4, hills: 2.5 }, [0.15, 0.7], "wood hill", "#5c8c3a", "dry", { young: "#98b850", autumn: ["#b06a2c", "#c08a3c"] }),
  kind("male_fern", "ferns", "fern", 0.7, { forest: 4, valley: 1, marsh: 0.6, hills: 0.7 }, [0, 0.8], "wood bank rock", "#4a8038", "gone", { young: "#90b850" }),
  kind("ivy", "ivy", "mat", 0.18, { forest: 1.6, valley: 1 }, [0.3, 0.85], "wood rock bed", "#36602e", "ever", { folk: { river: 0.6, imperial: 0.8 } }),
  kind("moss", "moss", "moss", 0.12, { forest: 3, marsh: 1.5, hills: 1 }, [0, 0.65], "wood rock bog", "#6c9440", "ever"),
  kind("reindeer_lichen", "reindeer lichen", "moss", 0.14, { forest: 2.5, hills: 2.5 }, [0, 0.28], "wood hill rock", "#c4ccb4", "ever"),
  kind("twinflower", "twinflowers", "bell", 0.14, { forest: 1.8 }, [0, 0.35], "wood", "#5a8c48", "ever", { flower: show([0.28, 0.44], "#f4c4d4") }),
  kind("fireweed", "rosebay willowherb", "spike", 1.4, { forest: 2.2, hills: 1.2 }, [0, 0.55], "wood verge open", "#5e8c4c", "gone", { flower: show([0.32, 0.52], "#d4509c"), autumn: ["#a85c40"] }),
  kind("lupin", "wolf lupins", "spike", 0.9, { hills: 1, forest: 0.5, coast: 0.4 }, [0.1, 0.9], "open verge", "#5e9050", "gone", { flower: show([0.18, 0.34], "#6060c4", "#a060b4") }),
  kind("chanterelle", "chanterelles", "shroom", 0.12, { forest: 1.2 }, [0, 0.65], "wood", "#e8a42c", "gone", { up: [0.45, 0.66] }),
  kind("fly_agaric", "fly agarics", "shroom", 0.2, { forest: 1.8, hills: 0.5 }, [0, 0.6], "wood", "#cc2a22", "gone", { up: [0.5, 0.7] }),
  kind("cyclamen", "cyclamen", "star", 0.14, { forest: 2, hills: 0.7 }, [0.6, 1], "wood rock", "#5c7c58", "gone", { flower: show([0.48, 0.68], "#e078a8"), up: [0.46, 1.2] }),
  kind("butchers_broom", "butcher's broom", "bush", 0.7, { forest: 2.5, valley: 0.6 }, [0.6, 1], "wood", "#3a5e30", "ever", { fruit: show([0.6, 1], "#d02c26") }),
  kind("acanthus", "acanthus", "spike", 1, { forest: 1, valley: 1, hills: 0.5 }, [0.65, 1], "wood verge bed", "#4a7a3c", "gone", { folk: { imperial: 3 }, flower: show([0.2, 0.4], "#c8a8c4") }),
  // ---- southern meadow ----
  kind("asphodel", "asphodel", "spike", 1, { hills: 2, plains: 2, coast: 1.2 }, [0.65, 1], "open hill", "#74985c", "gone", { flower: show([0.02, 0.2], "#fbf2ee"), up: [0.9, 1.5] }),
  kind("crown_anemone", "crown anemones", "cup", 0.3, { plains: 2, valley: 2, hills: 1.5, coast: 1, forest: 1, marsh: 0.8 }, [0.65, 1], "open", "#6c9850", "gone", { flower: show([0.92, 1.12], "#d42a3c", "#6a52c0", "#f4eef4"), up: [0.86, 1.3] }),
  kind("crown_daisy", "crown daisies", "daisy", 0.7, { plains: 2.5, valley: 2, coast: 2, marsh: 1.2, forest: 0.8 }, [0.65, 1], "open verge weed", "#6c9c50", "gone", { flower: show([0.04, 0.26], "#f4d030", "#f8ecb8"), up: [0, 0.45] }),
  kind("gladiolus", "wild gladioli", "spike", 0.7, { plains: 1.2, valley: 1, marsh: 1.2, forest: 0.7 }, [0.6, 1], "open weed", "#70985c", "gone", { flower: show([0.08, 0.24], "#c83a88"), up: [0, 0.4] }),
  kind("fennel", "wild fennel", "umbel", 1.6, { coast: 1.5, plains: 1, valley: 1 }, [0.6, 1], "verge bed", "#8caa54", "dry", { folk: { imperial: 1, coastal: 1.2 }, flower: show([0.32, 0.54], "#dccc40"), autumn: ["#c0ac64"] }),
  // ---- upland and rock ----
  kind("cloudberry", "cloudberries", "leafy", 0.18, { marsh: 2, hills: 1 }, [0, 0.28], "bog", "#6c8c44", "gone", { flower: show([0.22, 0.3], "#fbf8f2"), fruit: show([0.37, 0.5], "#eca038") }),
  kind("gentian", "gentians", "cup", 0.14, { hills: 1.5 }, [0, 0.5], "hill rock", "#5c8c4c", "gone", { flower: show([0.18, 0.42], "#2848c0") }),
  kind("mountain_avens", "mountain avens", "star", 0.12, { hills: 1.5 }, [0, 0.3], "hill rock", "#4e7a40", "ever", { flower: show([0.22, 0.38], "#fbf8ea") }),
  kind("purple_saxifrage", "purple saxifrage", "cushion", 0.1, { hills: 1.5, coast: 0.5 }, [0, 0.3], "rock hill", "#64844c", "ever", { flower: show([0.03, 0.2], "#c050a8") }),
  kind("stonecrop", "stonecrop", "cushion", 0.1, { hills: 1.5, coast: 1.2, valley: 0.8, plains: 0.8, steppe: 1.2, forest: 0.4 }, [0.25, 1], "rock", "#8ca858", "ever", { flower: show([0.25, 0.42], "#f0d432") }),
  // ---- marsh and water ----
  kind("reed", "reeds", "reed", 2, { marsh: 5, coast: 1.5, valley: 3, plains: 2, forest: 2, hills: 1, steppe: 3 }, [0.1, 1], "reeds bank", "#8a9a4c", "dry", { flower: show([0.42, 1.05], "#8a6a5c"), autumn: ["#c8ac64"] }),
  kind("cattail", "bulrushes", "cattail", 1.8, { marsh: 4, valley: 2.5, plains: 2, forest: 1, steppe: 2 }, [0.15, 1], "reeds bank", "#6c9050", "dry", { flower: show([0.3, 1], "#6b4426"), autumn: ["#c0a45c"] }),
  kind("sedge", "sedges", "tuft", 0.8, { marsh: 5, hills: 2, forest: 2, valley: 1.5, coast: 0.6 }, [0, 0.98], "reeds bog bank open", "#76944a", "dry", { autumn: ["#b89a50"] }),
  kind("soft_rush", "rushes", "reed", 0.8, { marsh: 3, hills: 3, valley: 1 }, [0, 0.7], "reeds bog bank", "#5c8440", "dry", { flower: show([0.3, 0.6], "#8a6c3c"), autumn: ["#a89450"] }),
  kind("yellow_flag", "yellow flags", "iris", 1, { marsh: 3, valley: 2, forest: 1, plains: 1 }, [0.2, 0.85], "reeds bank bog", "#5e9048", "gone", { flower: show([0.19, 0.34], "#f0ce20") }),
  kind("purple_loosestrife", "purple loosestrife", "spike", 1.2, { marsh: 2.5, valley: 2, plains: 1, steppe: 0.7 }, [0.2, 0.85], "reeds bank", "#5e8a48", "gone", { flower: show([0.31, 0.52], "#b0409c"), autumn: ["#c0482c"] }),
  kind("meadowsweet", "meadowsweet", "umbel", 1, { marsh: 2.5, valley: 2, hills: 0.7, forest: 0.7 }, [0.05, 0.65], "bank bog", "#4e8040", "gone", { flower: show([0.28, 0.5], "#f6eed4") }),
  kind("marsh_marigold", "marsh marigolds", "cup", 0.3, { marsh: 3, valley: 1.5, forest: 1, hills: 0.6 }, [0, 0.6], "bank bog", "#4c8c3c", "gone", { flower: show([0.02, 0.2], "#f4c81c") }),
  kind("butterbur", "butterbur", "leafy", 0.8, { valley: 1.5, forest: 0.8, hills: 0.6 }, [0.1, 0.65], "bank", "#6c9850", "gone", { flower: show([0, 0.09], "#d8a0b4") }),
  kind("cotton_grass", "cotton grass", "cotton", 0.45, { marsh: 4, hills: 2 }, [0, 0.45], "bog", "#7c9450", "dry", { flower: show([0.17, 0.4], "#fdfcf6"), autumn: ["#c0643c"] }),
  kind("bogbean", "bogbean", "leafy", 0.3, { marsh: 2 }, [0, 0.6], "bog", "#5c9048", "gone", { flower: show([0.16, 0.3], "#fbeaf0") }),
  kind("sphagnum", "bog moss", "moss", 0.14, { marsh: 3, hills: 1 }, [0, 0.6], "bog", "#a8a848", "ever", { autumn: ["#b85c40"] }),
  kind("sundew", "sundews", "cushion", 0.08, { marsh: 1.4 }, [0, 0.6], "bog", "#b8503c", "gone", { flower: show([0.28, 0.42], "#fbf6f4") }),
  kind("snakes_head", "snake's-head fritillaries", "bell", 0.3, { valley: 1.2, marsh: 0.7 }, [0.3, 0.65], "bank", "#74986c", "gone", { flower: show([0.07, 0.17], "#8c3a6a", "#f6f0f0"), up: [0, 0.35] }),
  kind("water_lily", "water lilies", "pads", 0.1, { marsh: 4, valley: 2, plains: 2, forest: 2, steppe: 1 }, [0.1, 1], "water", "#4c8a48", "gone", { flower: show([0.26, 0.54], "#fbf6f6", "#f4c8d4"), up: [0.12, 0.7] }),
  kind("yellow_water_lily", "brandy-bottle lilies", "pads", 0.12, { marsh: 2, valley: 1.5, forest: 1.5, hills: 1 }, [0, 0.7], "water", "#5c943c", "gone", { flower: show([0.26, 0.5], "#f0cc24"), up: [0.12, 0.7] }),
  kind("lotus", "lotus", "pads", 0.7, { marsh: 1.5, valley: 0.6 }, [0.85, 1], "water", "#7cac78", "gone", { flower: show([0.3, 0.52], "#f0a4c0"), up: [0.15, 0.68] }),
  kind("papyrus", "papyrus", "reed", 2.4, { marsh: 3, valley: 0.6 }, [0.85, 1], "reeds", "#6c9c40", "ever", { flower: show([0, 1], "#a8b858") }),
  kind("giant_reed", "giant reeds", "reed", 3, { marsh: 2, coast: 2, valley: 2, plains: 1 }, [0.68, 1], "reeds", "#84a45c", "dry", { flower: show([0.48, 0.95], "#d8c8a0"), autumn: ["#ccb470"] }),
  // ---- the shore ----
  kind("marram", "marram grass", "tuft", 0.85, { coast: 7 }, [0, 1], "sand reeds", "#9aa870", "dry", { autumn: ["#ccbc80"] }),
  kind("sea_holly", "sea holly", "ball", 0.45, { coast: 3 }, [0.2, 1], "sand", "#a0bcb4", "dry", { flower: show([0.33, 0.52], "#6c94cc") }),
  kind("thrift", "thrift", "cushion", 0.18, { coast: 4, hills: 0.5 }, [0, 0.7], "sand rock open bed", "#5c8450", "ever", { folk: { highland: 1, coastal: 0.7 }, flower: show([0.1, 0.34], "#e890b4") }),
  kind("sea_campion", "sea campion", "cushion", 0.18, { coast: 2.5 }, [0, 0.65], "rock sand", "#7c9c84", "ever", { flower: show([0.18, 0.42], "#fbf8f6") }),
  kind("horned_poppy", "horned poppies", "cup", 0.5, { coast: 2.5 }, [0.35, 1], "sand", "#9cb0a0", "gone", { flower: show([0.25, 0.5], "#f4cc28") }),
  kind("sea_kale", "sea kale", "leafy", 0.55, { coast: 2 }, [0.15, 0.65], "sand", "#7c9c8c", "gone", { flower: show([0.22, 0.38], "#f8f8ee") }),
  kind("lyme_grass", "lyme grass", "tuft", 0.95, { coast: 2.5 }, [0, 0.5], "sand reeds", "#8caaa4", "dry", { autumn: ["#c4b88c"] }),
  kind("samphire", "samphire", "mat", 0.2, { coast: 1.5 }, [0.2, 0.9], "sand", "#6c9a48", "gone", { autumn: ["#c04a34"] }),
  kind("sea_buckthorn", "sea buckthorn", "multi", 2.4, { coast: 2.5 }, [0.05, 0.65], "tree", "#96a88c", "bare", { fruit: show([0.45, 0.85], "#f09024"), autumn: ["#b8b080"] }),
  kind("sea_daffodil", "sea daffodils", "star", 0.4, { coast: 1.8 }, [0.7, 1], "sand", "#84a884", "gone", { flower: show([0.36, 0.55], "#fefcf8") }),
  // ---- gardens ----
  kind("rose_red", "red roses", "bush", 1.1, {}, [0.25, 1], "bed", "#4a7a38", "bare", { folk: { river: 3, imperial: 3, coastal: 1 }, flower: show([0.22, 0.45], "#b81e34", "#d8486a") }),
  kind("rose_white", "white roses", "bush", 1.2, {}, [0.2, 1], "bed", "#4e8040", "bare", { folk: { river: 2, highland: 1.5, imperial: 1 }, flower: show([0.23, 0.42], "#fbf6ee") }),
  kind("hollyhock", "hollyhocks", "spike", 1.9, {}, [0.3, 1], "bed", "#6c9850", "gone", { folk: { river: 3, coastal: 1, steppe: 1.2 }, flower: show([0.3, 0.52], "#d84a7c", "#f4d4dc", "#6a1e34", "#f0d880") }),
  kind("madonna_lily", "white lilies", "spike", 1.1, {}, [0.3, 1], "bed", "#64944c", "gone", { folk: { river: 1.5, imperial: 2 }, flower: show([0.25, 0.35], "#ffffff") }),
  kind("garden_iris", "irises", "iris", 0.8, {}, [0.3, 1], "bed", "#74986c", "gone", { folk: { river: 1.2, imperial: 1.5, steppe: 2, coastal: 1 }, flower: show([0.16, 0.28], "#5c48b0", "#e8dcf0") }),
  kind("columbine", "columbines", "bell", 0.7, { forest: 0.5, hills: 0.4 }, [0.1, 0.7], "bed wood", "#6c9860", "gone", { folk: { river: 1.5, forest: 2, highland: 1.5 }, flower: show([0.17, 0.3], "#5a54b4", "#c86c9c", "#f4eef0") }),
  kind("pot_marigold", "marigolds", "daisy", 0.4, {}, [0.2, 1], "bed", "#6a9c48", "gone", { folk: { river: 2, forest: 1.5, imperial: 1, steppe: 1.5, coastal: 1.2 }, flower: show([0.2, 0.64], "#f0901c", "#f4b828") }),
  kind("peony", "peonies", "cup", 0.8, {}, [0.2, 0.9], "bed", "#4c7c3e", "gone", { folk: { imperial: 1.5, river: 1, steppe: 2 }, flower: show([0.16, 0.27], "#c8285c", "#f4c4d4") }),
  kind("tansy", "tansy", "umbel", 0.9, { valley: 0.4, plains: 0.4 }, [0.05, 0.7], "bed verge", "#548a40", "gone", { folk: { river: 1, highland: 2, forest: 2 }, flower: show([0.34, 0.56], "#ecbc20") }),
  kind("bee_balm", "lemon balm", "leafy", 0.55, {}, [0.3, 1], "bed", "#8cb450", "gone", { folk: { river: 1.2, coastal: 1, imperial: 0.7 } }),
  kind("kale_bed", "kale", "heads", 0.5, {}, [0, 0.8], "bed", "#6c9c74", "ever", { folk: { highland: 4, river: 2, forest: 3, coastal: 1 } }),
  kind("leeks", "leeks", "iris", 0.5, {}, [0, 0.8], "bed", "#7ca888", "ever", { folk: { highland: 2, river: 1.5, forest: 1.5, steppe: 1.5 } }),
  kind("currants", "currant bushes", "bush", 1.1, { forest: 0.6 }, [0, 0.55], "bed", "#5c8c3c", "bare", { folk: { forest: 3, highland: 1 }, fruit: show([0.3, 0.46], "#c8202c"), autumn: ["#c89a3c"] }),
  kind("box", "clipped box", "bush", 0.8, {}, [0.4, 1], "bed", "#3a6a30", "ever", { folk: { imperial: 4, river: 0.7 } }),
  kind("grape_vine", "a grape vine", "vine", 1.6, {}, [0.5, 1], "bed", "#6c9c3c", "bare", { folk: { imperial: 2.5, coastal: 2, river: 0.5 }, fruit: show([0.45, 0.62], "#4c2454", "#b0b850"), autumn: ["#d8902c", "#b84430"] }),
  kind("hops", "hops", "vine", 2.2, { valley: 0 }, [0.15, 0.6], "bed", "#6ca03c", "gone", { folk: { river: 1.5, forest: 2.5 }, fruit: show([0.45, 0.6], "#c0d068") }),
  kind("caper", "capers", "mat", 0.3, { coast: 1 }, [0.75, 1], "rock bed", "#6c9458", "gone", { folk: { coastal: 1.5 }, flower: show([0.24, 0.5], "#f8ecf4") }),
  // ---- sown ----
  kind("shoots", "young corn", "tuft", 0.18, {}, [0, 1], "crop", "#7cb04c", "dry"),
  kind("wheat", "green wheat", "ears", 0.9, {}, [0, 1], "crop", "#7c9c44", "dry", { flower: show([0, 1], "#a0b058") }),
  kind("wheat_ripe", "ripe wheat", "ears", 0.9, {}, [0, 1], "crop", "#d0a848", "dry", { flower: show([0, 1], "#e4c060") }),
  kind("rye", "green rye", "ears", 1.2, {}, [0, 1], "crop", "#8aa468", "dry", { flower: show([0, 1], "#a0b080") }),
  kind("rye_ripe", "ripe rye", "ears", 1.2, {}, [0, 1], "crop", "#c4b078", "dry", { flower: show([0, 1], "#d8c890") }),
  kind("barley", "green barley", "ears", 0.8, {}, [0, 1], "crop", "#90b050", "dry", { flower: show([0, 1], "#c0cc78") }),
  kind("barley_ripe", "ripe barley", "ears", 0.8, {}, [0, 1], "crop", "#dcbc68", "dry", { flower: show([0, 1], "#f0dc98") }),
  kind("oats", "green oats", "plume", 0.95, {}, [0, 1], "crop", "#86a858", "dry", { flower: show([0, 1], "#a8bc70") }),
  kind("oats_ripe", "ripe oats", "plume", 0.95, {}, [0, 1], "crop", "#d8c484", "dry", { flower: show([0, 1], "#ecdca8") }),
  kind("beans", "beans", "leafy", 1, {}, [0, 1], "crop", "#64904c", "dry", { flower: show([0, 1], "#f4eef0") }),
  kind("beans_ripe", "bean haulm", "leafy", 0.9, {}, [0, 1], "crop", "#8c7c4c", "dry", { fruit: show([0, 1], "#4a3c2c") }),
  kind("flax", "flax in flower", "star", 0.7, {}, [0, 1], "crop", "#7ca46c", "dry", { flower: show([0, 1], "#6c9cec") }),
  kind("flax_ripe", "ripe flax", "ball", 0.7, {}, [0, 1], "crop", "#c0a860", "dry", { flower: show([0, 1], "#a88848") }),
  kind("cabbages", "cabbages", "heads", 0.4, {}, [0, 1], "crop", "#84b084", "ever"),
  kind("turnips", "turnips", "leafy", 0.4, {}, [0, 1], "crop", "#5c9440", "dry", { fruit: show([0, 1], "#d8b0c8") }),
  kind("hay", "standing hay", "tuft", 0.75, {}, [0, 1], "crop", "#96a850", "dry", { flower: show([0.2, 0.5], "#c0588c", "#f4f0e4") }),
  kind("hay_ripe", "hay ready to cut", "plume", 0.75, {}, [0, 1], "crop", "#c0b060", "dry", { flower: show([0, 1], "#d8c088") }),
  // ---- the lands that came later (N131) ----
  // the desert and the red rocks
  kind("date_palm", "a date palm", "palm", 9, { desert: 5 }, [0.3, 1], "tree", "#6c8c4c", "ever", { bark: "#8a7050", fruit: show([0.42, 0.66], "#b4642c", "#8c3c20") }),
  kind("acacia", "an acacia", "umbrella", 5.5, { desert: 3, badlands: 0.8 }, [0.35, 1], "tree", "#8a9c50", "ever", { bark: "#5c4838", flower: show([0.04, 0.18], "#f0d048") }),
  kind("ironwood", "an ironwood", "gnarled", 4.6, { desert: 1.6, badlands: 2 }, [0, 1], "tree", "#7c8c68", "ever", { bark: "#6a625a", flower: show([0.12, 0.22], "#c890b4") }),
  kind("candle_cactus", "a candle cactus", "column", 4.5, { desert: 1.4, badlands: 1.2 }, [0.55, 1], "tree", "#5c8454", "ever", { flower: show([0.16, 0.28], "#f8f0e0"), fruit: show([0.3, 0.42], "#b42c38") }),
  kind("prickly_pear", "a prickly pear", "spiny", 1.4, { desert: 1.6, badlands: 1.6 }, [0.4, 1], "tree open rock", "#6c9058", "ever", { flower: show([0.14, 0.28], "#f0c030"), fruit: show([0.36, 0.56], "#a42c4c") }),
  kind("camel_thorn", "camel thorn", "spiny", 0.7, { desert: 4, badlands: 1 }, [0, 1], "open sand verge rock", "#8c9c64", "dry", { flower: show([0.2, 0.36], "#b83c54") }),
  kind("saltbush", "saltbush", "bush", 0.8, { desert: 3, badlands: 3 }, [0, 1], "open sand rock verge", "#a4ac90", "ever"),
  kind("needle_grass", "needle grass", "tuft", 0.5, { desert: 4, badlands: 4, volcanic: 0.8 }, [0, 1], "open sand hill verge weed", "#c0b070", "dry"),
  kind("jericho_rose", "roses of Jericho", "cushion", 0.12, { desert: 1.4 }, [0.2, 1], "sand rock open", "#94845c", "dry"),
  kind("desert_candle", "desert candles", "spike", 0.9, { desert: 1.2, badlands: 1 }, [0.1, 1], "sand open", "#8ca070", "gone", { flower: show([0, 0.16], "#f4e8a0", "#c86c8c") }),
  kind("sand_daisy", "sand daisies", "daisy", 0.25, { desert: 2, badlands: 2.4 }, [0, 1], "sand open rock", "#a0a478", "gone", { flower: show([0.02, 0.24], "#f0c428") }),
  kind("agave", "an agave", "iris", 0.9, { desert: 0.8, badlands: 1.4 }, [0.35, 1], "rock sand open", "#7c9c90", "ever"),
  kind("pinyon", "a nut pine", "round", 4.5, { badlands: 4, mountain: 0.6 }, [0, 1], "tree", "#5c7448", "ever", { bark: "#6c5444", fruit: show([0.5, 0.7], "#8c6440") }),
  kind("sagebrush", "sagebrush", "bush", 0.9, { badlands: 4 }, [0, 1], "open hill rock verge", "#9caa90", "ever", { flower: show([0.42, 0.56], "#d0b850") }),
  // the snows and the peaks
  kind("dwarf_willow", "dwarf willow", "bush", 0.6, { snow: 2.5, mountain: 1.5 }, [0, 1], "tree hill bank", "#7c9850", "bare", { autumn: ["#d2a634"], flower: show([0.04, 0.14], "#d8cc80") }),
  kind("snow_grass", "snow grass", "tuft", 0.35, { snow: 5, mountain: 4 }, [0, 1], "open hill verge wood", "#a0a868", "dry"),
  kind("arctic_poppy", "snow poppies", "cup", 0.22, { snow: 2, mountain: 1 }, [0, 1], "open hill rock", "#8ca070", "gone", { flower: show([0.18, 0.4], "#f4e070", "#f8f4e4") }),
  kind("moss_campion", "moss campion", "cushion", 0.08, { snow: 2, mountain: 2.4 }, [0, 1], "open rock hill", "#6c9450", "ever", { flower: show([0.2, 0.38], "#e078a8") }),
  kind("snow_lichen", "snow lichen", "moss", 0.1, { snow: 3, mountain: 2, volcanic: 0.6 }, [0, 1], "open rock hill wood", "#d0d0b8", "ever"),
  kind("dwarf_pine", "a creeping pine", "multi", 2, { mountain: 4, volcanic: 0.8 }, [0, 1], "tree", "#466840", "ever", { bark: "#5c4838" }),
  kind("alpenrose", "alpenrose", "mound", 0.7, { mountain: 3 }, [0, 0.9], "hill open rock", "#4c7044", "ever", { flower: show([0.22, 0.38], "#d03c6c") }),
  kind("edelweiss", "edelweiss", "star", 0.14, { mountain: 2 }, [0, 1], "rock hill open", "#a8b098", "gone", { flower: show([0.28, 0.46], "#f4f4e8") }),
  // the green south
  kind("kapok", "a silk-cotton tree", "dome", 14, { jungle: 4 }, [0.2, 1], "tree", "#3c7434", "ever", { bark: "#8c8470", fruit: show([0.85, 1], "#f0ecdc") }),
  kind("strangler_fig", "a strangler fig", "gnarled", 11, { jungle: 3 }, [0.2, 1], "tree", "#447c38", "ever", { bark: "#7c7060", fruit: show([0.2, 0.7], "#a8542c") }),
  kind("tree_fern", "a tree fern", "palm", 4.5, { jungle: 3.5, volcanic: 0.8 }, [0, 1], "tree", "#5c9c40", "ever", { bark: "#4c3828" }),
  kind("banana", "a banana plant", "palm", 3.6, { jungle: 2 }, [0.4, 1], "tree", "#74b044", "ever", { bark: "#8c9c50", fruit: show([0, 1], "#e8cc40") }),
  kind("bamboo", "bamboo", "reed", 6, { jungle: 2 }, [0.15, 1], "reeds bank tree", "#84a848", "ever"),
  kind("elephant_ear", "elephant ears", "leafy", 1.2, { jungle: 5 }, [0, 1], "open wood bank bog", "#4c8c44", "ever"),
  kind("giant_fern", "giant ferns", "fern", 1.4, { jungle: 5, volcanic: 1 }, [0, 1], "open wood bank rock verge", "#549440", "ever"),
  kind("parrot_flower", "parrot flowers", "spike", 1.3, { jungle: 2.5 }, [0, 1], "open wood verge", "#4c9444", "ever", { flower: show([0, 1], "#e4482c", "#f09c28") }),
  kind("orchid", "orchids", "iris", 0.4, { jungle: 2 }, [0, 1], "open wood rock", "#5c9c50", "ever", { flower: show([0.9, 1.5], "#c85cb0", "#f4d8ec", "#f0c84c") }),
  kind("saw_grass", "saw grass", "tuft", 1, { jungle: 3, lakeland: 0.4 }, [0, 1], "open verge bank reeds bog", "#80a448", "ever"),
  kind("creeper", "creepers", "mat", 0.25, { jungle: 3 }, [0, 1], "open wood rock", "#3c8438", "ever", { flower: show([0.1, 0.5], "#6c54c0") }),
  // under the fire mountains
  kind("lava_tree", "a lava tree", "multi", 4.5, { volcanic: 4 }, [0, 1], "tree", "#5c7c58", "ever", { bark: "#5c544c", flower: show([0.1, 0.45], "#d8342c") }),
  kind("silversword", "silverswords", "spike", 1.1, { volcanic: 1.6 }, [0, 1], "rock hill open", "#b0bcb4", "ever", { flower: show([0.3, 0.5], "#a04468") }),
  kind("ash_moss", "ash moss", "moss", 0.12, { volcanic: 4 }, [0, 1], "rock hill open", "#a4b45c", "ever"),
  // the lakes and the moor
  kind("water_chestnut", "water chestnuts", "pads", 0.1, { lakeland: 2, jungle: 1 }, [0.2, 1], "water", "#6c9444", "gone", { flower: show([0.28, 0.44], "#f4f4f0") }),
  kind("bent_grass", "bent grass", "tuft", 0.4, { moor: 5, lakeland: 2, volcanic: 2 }, [0, 1], "open hill verge wood", "#94a458", "dry"),
  // ---- the second layer: thickets and young trees ----
  kind("young_oak", "a young oak", "round", 1.4, { forest: 3, valley: 2, plains: 1.5, hills: 0.5 }, [0.25, 0.85], "shrub", "#5c8838", "bare", { young: "#a3a848", autumn: ["#b5762c", "#9a6a30"] }),
  kind("young_beech", "a young beech", "round", 1.4, { forest: 3, valley: 1 }, [0.3, 0.7], "shrub", "#5a9040", "dry", { young: "#9cc850", autumn: ["#c08040"], bark: "#9a968c" }),
  kind("young_birch", "a young birch", "birch", 1.45, { forest: 3, hills: 2.5, marsh: 2, steppe: 0.5 }, [0, 0.55], "shrub", "#8cb054", "bare", { autumn: ["#e6c23a"], bark: "#d8d0c0" }),
  kind("young_spruce", "a young spruce", "cone", 1.4, { forest: 4, hills: 2.5 }, [0, 0.4], "shrub", "#3c6448", "ever", { young: "#6a9854" }),
  kind("young_pine", "a young pine", "cone", 1.4, { forest: 2, hills: 2, coast: 1.5 }, [0.1, 1], "shrub", "#54803c", "ever"),
  kind("hazel_scrub", "hazel", "bush", 1.4, { forest: 3, valley: 3, hills: 0.7 }, [0.2, 0.75], "shrub", "#6a963c", "bare", { autumn: ["#d8b03c"], fruit: show([0.45, 0.6], "#b89050") }),
  kind("holly_scrub", "holly", "bush", 1.3, { forest: 2, valley: 1.2, hills: 0.8 }, [0.2, 0.75], "shrub", "#2f5c34", "ever", { fruit: show([0.6, 1.1], "#c8202c") }),
  kind("elder_scrub", "elder", "bush", 1.4, { valley: 2.5, plains: 1.5, forest: 1.5 }, [0.2, 0.75], "shrub", "#5e8c40", "bare", { flower: show([0.24, 0.36], "#f4efd8"), fruit: show([0.42, 0.56], "#2c1c34"), autumn: ["#c8b050"] }),
  kind("sloe_scrub", "blackthorn", "bush", 1.3, { plains: 2.5, valley: 2, coast: 1.5, hills: 0.7 }, [0.15, 0.8], "shrub", "#567a38", "bare", { flower: show([0.02, 0.12], "#fbf8f4"), fruit: show([0.5, 0.72], "#3c3c70"), autumn: ["#b88838"], bark: "#3c3434" }),
  kind("grey_willow", "grey willow", "bush", 1.4, { marsh: 5, valley: 1, hills: 0.7, coast: 0.6 }, [0, 0.8], "shrub bank", "#8aa474", "bare", { flower: show([0.98, 1.08], "#f0e488"), autumn: ["#d0b850"] }),
  kind("juniper_scrub", "juniper", "spiny", 1.1, { hills: 2.5, coast: 0.8, steppe: 1.2 }, [0, 0.9], "shrub", "#5c7c68", "ever", { fruit: show([0.5, 1.1], "#44507c") }),
  kind("tamarisk_scrub", "tamarisk", "arch", 1.4, { coast: 3, steppe: 2, marsh: 0.5 }, [0.45, 1], "shrub", "#94ac90", "bare", { flower: show([0.15, 0.4], "#e8a8c0"), autumn: ["#d0a850"] }),
  kind("burnet_rose", "burnet roses", "spiny", 0.8, { coast: 2.5, hills: 1, plains: 0.8 }, [0.05, 0.7], "shrub", "#5c8444", "bare", { flower: show([0.2, 0.34], "#fbf4e0"), fruit: show([0.45, 0.68], "#3c1c28"), autumn: ["#a84838"] }),
  kind("wild_olive_scrub", "wild olive", "bush", 1.3, { plains: 2, hills: 1.5, valley: 1.5, coast: 1.5, forest: 1.5 }, [0.68, 1], "shrub", "#8a9a78", "ever"),
  kind("kermes_oak", "kermes oak", "spiny", 1.1, { hills: 3, forest: 2.5, coast: 1.5, plains: 1.5 }, [0.65, 1], "shrub", "#4c6c38", "ever", { young: "#a87a50" }),
  // ---- and long grass ----
  kind("tall_grass", "long grass", "plume", 0.95, { plains: 4, valley: 3, steppe: 3, forest: 0.6 }, [0, 0.85], "open verge", "#86a650", "dry", { flower: show([0.26, 0.6], "#c8b888"), autumn: ["#c8b068"] }),
  kind("cocksfoot", "cocksfoot", "ears", 0.75, { valley: 3, plains: 2, forest: 1 }, [0.1, 0.8], "open verge wood", "#7a9c54", "dry", { flower: show([0.26, 0.55], "#b0a878"), autumn: ["#c4ac64"] }),
  kind("tussock", "tussock grass", "tuft", 0.8, { marsh: 4, hills: 2, forest: 0.5 }, [0, 0.8], "bog hill bank", "#8a9c50", "dry", { autumn: ["#c89c54"] }),
  kind("golden_grass", "golden grass", "tuft", 0.7, { plains: 3, hills: 2, coast: 1.5, valley: 1.5, steppe: 2 }, [0.65, 1], "open hill verge", "#c0ae60", "dry", { autumn: ["#d4bc70"] }),
  // ---- what lies on the ground ----
  kind("fallen_log", "a fallen trunk", "log", 0.42, { forest: 4, valley: 0.8, marsh: 0.8, hills: 0.4 }, [0, 1], "litter", "#6e5238", "ever", { bark: "#5c7c3c" }),
  kind("birch_log", "a fallen birch", "log", 0.3, { forest: 2, marsh: 1.2, hills: 0.8 }, [0, 0.5], "litter", "#cfc8ba", "ever", { bark: "#6c8448" }),
  kind("old_stump", "an old stump", "stump", 0.5, { forest: 3, valley: 0.8, plains: 0.3, hills: 0.5 }, [0, 1], "litter", "#75583c", "ever", { bark: "#5c8040" }),
  kind("fallen_boughs", "fallen boughs", "log", 0.14, { forest: 5, valley: 2, marsh: 1.2, plains: 0.8, hills: 0.8 }, [0, 1], "litter", "#7a6248", "ever"),
  kind("leaf_fall", "fallen leaves", "litter", 0.05, { forest: 7, valley: 1.5, hills: 0.6 }, [0.15, 0.85], "litter", "#a06a34", "gone", { up: [0.55, 1.25], autumn: ["#b5762c", "#c4702c", "#d2a634"] }),
  kind("needle_fall", "needles and cones", "litter", 0.05, { forest: 5, hills: 1 }, [0, 0.4], "litter", "#80583a", "ever"),
  kind("field_stones", "stones", "stones", 0.22, { plains: 3, valley: 2, forest: 1.5, steppe: 4, marsh: 0.3 }, [0, 1], "litter", "#8f8a7c", "ever"),
  kind("mossy_stones", "mossy stones", "stones", 0.34, { forest: 3, hills: 2, marsh: 0.8, valley: 1 }, [0, 0.75], "litter", "#7c8068", "ever", { bark: "#5f7f3c" }),
  kind("scree", "loose rock", "stones", 0.42, { hills: 7, coast: 1 }, [0, 1], "litter", "#94897a", "ever"),
  kind("shingle_bank", "shingle", "stones", 0.12, { coast: 4 }, [0, 1], "litter", "#a8a498", "ever"),
  kind("sea_shells", "shells", "shells", 0.07, { coast: 5 }, [0, 1], "litter", "#e8dcc8", "ever"),
  kind("driftwood", "driftwood", "log", 0.2, { coast: 3 }, [0, 1], "litter", "#b8aa98", "ever"),
  kind("wrack", "seaweed", "litter", 0.06, { coast: 4 }, [0, 1], "litter", "#5c5430", "ever"),
  kind("bog_oak", "a black log out of the peat", "log", 0.32, { marsh: 3 }, [0, 1], "litter", "#3c332c", "ever", { bark: "#5c7440" }),
  kind("peat_hag", "a hummock of moss", "hummock", 0.45, { marsh: 7, hills: 0.8 }, [0, 0.8], "litter", "#74843c", "ever", { autumn: ["#9c6c3c"] }),
  kind("ant_hill", "an ant hill", "hummock", 0.4, { plains: 1.5, valley: 1, steppe: 1.5, forest: 0.6 }, [0, 1], "litter", "#8c9450", "ever", { autumn: ["#a89a58"] }),
  kind("molehills", "molehills", "hummock", 0.18, { valley: 1.5, plains: 1.5 }, [0.1, 0.8], "litter", "#6c5038", "ever"),
  // ---- a fuller desert, snow, mountain and the rest (N134) ----
  // the desert and the red rocks
  kind("barrel_cactus", "barrel cactuses", "cushion", 0.36, { desert: 1.6, badlands: 1.8 }, [0.3, 1], "rock sand open", "#5c8a58", "ever", { flower: show([0.14, 0.3], "#f0a030", "#e85c8c") }),
  kind("aloe", "an aloe", "iris", 0.6, { desert: 1.4, badlands: 0.6 }, [0.35, 1], "rock sand open", "#7c9c74", "ever", { flower: show([0.9, 1.2], "#e8642c") }),
  kind("sand_verbena", "sand verbena", "mat", 0.14, { desert: 2.2, badlands: 1 }, [0, 1], "sand open verge", "#8c9c70", "gone", { flower: show([0, 0.22], "#c868b0") }),
  kind("desert_gourd", "desert gourds", "mat", 0.16, { desert: 1.2 }, [0.2, 1], "sand", "#7c9458", "gone", { fruit: show([0.2, 0.6], "#d8c040") }),
  kind("dune_grass", "dune grass", "plume", 0.8, { desert: 4 }, [0, 1], "sand open bank", "#bcae70", "dry", { flower: show([0.15, 0.5], "#d8c898") }),
  kind("mesquite", "a mesquite", "umbrella", 4.6, { desert: 1.2, badlands: 2.2 }, [0.2, 1], "tree", "#7c9048", "bare", { bark: "#4c3c30", fruit: show([0.4, 0.6], "#c8a060") }),
  kind("yucca_tree", "a tree yucca", "gnarled", 4.8, { badlands: 1.8, desert: 0.6 }, [0, 1], "tree", "#7c9068", "ever", { bark: "#6c5c48", flower: show([0.06, 0.18], "#f4f0dc") }),
  kind("yucca", "a yucca", "iris", 1.1, { badlands: 2.2, desert: 0.6 }, [0, 1], "rock open hill", "#8c9c78", "ever", { flower: show([0.16, 0.32], "#f4f0dc") }),
  kind("paintbrush", "paintbrush flowers", "spike", 0.35, { badlands: 2.6, mountain: 0.5 }, [0, 1], "rock open hill verge", "#8c9870", "gone", { flower: show([0.06, 0.32], "#dc4428", "#e86c34") }),
  kind("beardtongue", "beardtongue", "spike", 0.6, { badlands: 1.8, volcanic: 0.5 }, [0, 1], "rock open", "#7c9470", "gone", { flower: show([0.14, 0.34], "#8c5cc0", "#c8507c") }),
  kind("white_broom", "white broom", "arch", 1.4, { desert: 3 }, [0, 1], "shrub", "#9cac80", "ever", { flower: show([0.96, 1.16], "#f8f4ec") }),
  kind("thorn_scrub", "thorn scrub", "spiny", 1.2, { desert: 3, badlands: 1.6, steppe: 0.5 }, [0, 1], "shrub", "#8c9058", "dry", { bark: "#5c4c3c", flower: show([0.05, 0.18], "#ecd060") }),
  kind("desert_rose", "a desert rose", "bush", 0.9, { desert: 1.4 }, [0.45, 1], "shrub rock", "#6c9054", "ever", { flower: show([0.9, 1.3], "#e0487c") }),
  kind("cliff_rose", "cliff roses", "bush", 1.3, { badlands: 2.4 }, [0, 1], "shrub", "#7c8c5c", "ever", { flower: show([0.1, 0.34], "#f8f0d4") }),
  kind("rabbitbrush", "rabbitbrush", "bush", 1, { badlands: 3, steppe: 0.4 }, [0, 1], "shrub open", "#a0a878", "ever", { flower: show([0.44, 0.7], "#e4b830") }),
  kind("tumbleweed", "a tumbleweed", "bush", 0.5, { desert: 0.8, badlands: 1.2, steppe: 0.5 }, [0, 1], "litter", "#b09a68", "ever"),
  kind("sun_stones", "sun-baked stones", "stones", 0.26, { desert: 5 }, [0, 1], "litter", "#c49a6c", "ever"),
  kind("bleached_wood", "bleached wood", "log", 0.24, { desert: 1.6, badlands: 1.6 }, [0, 1], "litter", "#cabca2", "ever"),
  kind("old_bones", "old bones", "shells", 0.1, { desert: 0.7, badlands: 0.7, steppe: 0.4 }, [0, 1], "litter", "#e8e0cc", "ever"),
  kind("red_slabs", "slabs of red rock", "stones", 0.55, { badlands: 5 }, [0, 1], "litter", "#b0603c", "ever"),
  kind("red_gravel", "red gravel", "stones", 0.13, { badlands: 4 }, [0, 1], "litter", "#c07850", "ever"),
  // the snows and the peaks
  kind("downy_willow", "downy willow", "bush", 1.2, { snow: 3, mountain: 1.6 }, [0, 1], "shrub bank", "#9cac90", "bare", { flower: show([0.02, 0.12], "#e8dc90"), autumn: ["#d8b84c"] }),
  kind("birch_scrub", "dwarf birch", "bush", 1.1, { snow: 3, moor: 1.4, mountain: 1 }, [0, 1], "shrub", "#6c9048", "bare", { autumn: ["#c8482c", "#d8782c"], bark: "#6c5c50" }),
  kind("snow_heath", "white heath bells", "mound", 0.22, { snow: 2.6, mountain: 1 }, [0, 1], "hill rock open", "#5c7848", "ever", { flower: show([0.16, 0.36], "#f8f4f0") }),
  kind("snow_buttercup", "snow buttercups", "cup", 0.16, { snow: 2, mountain: 1.4 }, [0, 1], "hill open rock bank", "#7c9c54", "gone", { flower: show([0.06, 0.3], "#f4d030") }),
  kind("polar_campion", "polar campions", "bell", 0.2, { snow: 1.4 }, [0, 1], "hill open", "#8c9c78", "gone", { flower: show([0.2, 0.4], "#e8b8d0") }),
  kind("flame_lichen", "flame lichen", "moss", 0.07, { snow: 1.4, mountain: 1.4, volcanic: 1, badlands: 0.4 }, [0, 1], "rock", "#c06a34", "ever"),
  kind("snow_heap", "a heap of snow", "hummock", 0.36, { snow: 5, mountain: 0.8 }, [0, 1], "litter", "#eef3fa", "ever"),
  kind("frost_stones", "frost-split stones", "stones", 0.42, { snow: 4, mountain: 3 }, [0, 1], "litter", "#a2aab4", "ever"),
  kind("peak_boulders", "boulders", "stones", 0.75, { mountain: 4 }, [0, 1], "litter", "#8e939b", "ever", { bark: "#a8b078" }),
  kind("green_alder", "green alder", "bush", 1.4, { mountain: 3 }, [0, 1], "shrub", "#5c8c40", "bare", { autumn: ["#a08c3c"] }),
  kind("globeflower", "globeflowers", "ball", 0.45, { mountain: 2.4, snow: 0.5, lakeland: 0.6 }, [0, 1], "hill open bank wood", "#5c9048", "gone", { flower: show([0.16, 0.32], "#f4d83c") }),
  kind("alpine_aster", "alpine asters", "daisy", 0.2, { mountain: 2.4 }, [0, 1], "hill open rock", "#7c9c5c", "gone", { flower: show([0.24, 0.44], "#9474d0") }),
  kind("fire_lily", "fire lilies", "cup", 0.55, { mountain: 1.2 }, [0, 1], "hill open verge", "#5c8c44", "gone", { flower: show([0.24, 0.36], "#f07c24") }),
  kind("houseleek", "houseleeks", "cushion", 0.12, { mountain: 2, badlands: 0.4 }, [0, 1], "rock", "#7c9c60", "ever", { flower: show([0.28, 0.42], "#d86c90") }),
  kind("alpine_eryngo", "blue eryngo", "ball", 0.6, { mountain: 1.2 }, [0, 1], "hill open", "#7c98a0", "gone", { flower: show([0.3, 0.5], "#5c7cd0") }),
  kind("masterwort", "masterwort", "umbel", 0.6, { mountain: 1.4, forest: 0.2 }, [0, 0.7], "wood hill bank", "#5c8c44", "gone", { flower: show([0.24, 0.42], "#f0dce4") }),
  // the steppe
  kind("steppe_almond", "steppe almond", "bush", 1, { steppe: 2.6 }, [0, 1], "shrub", "#7c9c4c", "bare", { flower: show([0.03, 0.13], "#f090b4"), autumn: ["#d89c3c"] }),
  kind("steppe_cherry", "steppe cherry", "bush", 1.1, { steppe: 2 }, [0, 1], "shrub", "#5c8c40", "bare", { flower: show([0.06, 0.15], "#fbf4f0"), fruit: show([0.3, 0.44], "#b01c30"), autumn: ["#c8602c"] }),
  kind("wild_onion", "wild onions", "ball", 0.5, { steppe: 2, badlands: 0.6, plains: 0.3 }, [0, 1], "open verge hill", "#8ca464", "gone", { flower: show([0.18, 0.34], "#c070c0") }),
  kind("yellow_flax", "yellow flax", "cup", 0.4, { steppe: 1.8 }, [0, 1], "open verge hill", "#84a058", "gone", { flower: show([0.18, 0.36], "#f0d040") }),
  kind("cloud_flower", "cloud flowers", "umbel", 0.6, { steppe: 2, desert: 0.3 }, [0, 1], "open verge", "#9cac88", "dry", { flower: show([0.26, 0.5], "#f8f4f0"), autumn: ["#c8b890"] }),
  kind("liquorice", "liquorice", "spike", 0.8, { steppe: 1.4, desert: 0.4 }, [0, 1], "open bank", "#6c9850", "gone", { flower: show([0.22, 0.4], "#9c7cc8") }),
  // the moor
  kind("bog_heath", "bog heath", "mound", 0.3, { moor: 3, marsh: 0.4 }, [0, 1], "hill bog open", "#7c8c70", "ever", { flower: show([0.26, 0.52], "#e4a0b8") }),
  kind("bog_asphodel", "bog asphodel", "spike", 0.25, { moor: 2.2, marsh: 0.5 }, [0, 0.8], "bog hill bank", "#8c9c48", "gone", { flower: show([0.28, 0.42], "#f0b82c"), autumn: ["#d07828"] }),
  kind("tormentil", "tormentil", "star", 0.12, { moor: 2.4, mountain: 0.6 }, [0, 1], "hill open verge", "#6c9048", "gone", { flower: show([0.16, 0.52], "#f4d430") }),
  kind("heath_orchid", "heath orchids", "spike", 0.24, { moor: 1.2, marsh: 0.4 }, [0, 0.8], "hill open bog", "#7c9c58", "gone", { flower: show([0.18, 0.34], "#d8a0d0") }),
  kind("gorse_scrub", "gorse", "spiny", 1.2, { moor: 3, volcanic: 0.8 }, [0, 1], "shrub", "#4c7038", "ever", { flower: show([0.94, 1.3], "#f0c420") }),
  kind("tall_heather", "deep heather", "mound", 0.85, { moor: 4, snow: 0.4 }, [0, 1], "shrub", "#5c6844", "ever", { flower: show([0.38, 0.58], "#a868a8") }),
  kind("moor_stones", "mossy moorstones", "stones", 0.6, { moor: 5 }, [0, 1], "litter", "#868680", "ever", { bark: "#6c7c40" }),
  // the jungle
  kind("royal_palm", "a royal palm", "palm", 12, { jungle: 2 }, [0.2, 1], "tree", "#4c8c3c", "ever", { bark: "#a8a090" }),
  kind("flame_tree", "a flame tree", "dome", 8, { jungle: 1.4 }, [0.2, 1], "tree", "#4c8838", "ever", { bark: "#6c5c4c", flower: show([0.12, 0.4], "#e84020") }),
  kind("ironbark", "a great ironbark", "round", 13, { jungle: 3 }, [0, 1], "tree", "#2f6430", "ever", { bark: "#5c4838" }),
  kind("cacao", "a cacao tree", "fruit", 5, { jungle: 1.4 }, [0.3, 1], "tree", "#4c8034", "ever", { bark: "#6c5440", fruit: show([0, 1], "#b8582c", "#d8a030") }),
  kind("young_palm", "young palms", "fern", 1.4, { jungle: 5 }, [0, 1], "shrub", "#5c9c3c", "ever"),
  kind("hibiscus", "a hibiscus", "bush", 1.4, { jungle: 2.2 }, [0, 1], "shrub", "#3f7c34", "ever", { flower: show([0, 1], "#e0304c", "#f0a040", "#f4d8e4") }),
  kind("red_ginger", "red ginger", "spike", 1.4, { jungle: 2.4 }, [0, 1], "shrub wood", "#4c9440", "ever", { flower: show([0, 1], "#d8243c") }),
  kind("split_leaf", "split-leaf", "leafy", 1, { jungle: 4 }, [0, 1], "wood open", "#2f7c38", "ever"),
  kind("painted_leaf", "painted leaves", "leafy", 0.45, { jungle: 2 }, [0, 1], "wood bank", "#b04c68", "ever"),
  kind("bromeliad", "bromeliads", "iris", 0.4, { jungle: 2.4 }, [0, 1], "wood rock", "#6ca048", "ever", { flower: show([0, 1], "#e84434", "#e87cb0") }),
  kind("jungle_shroom", "orange toadstools", "shroom", 0.14, { jungle: 1.4 }, [0, 1], "wood", "#e88c34", "ever"),
  kind("great_root", "a great root", "log", 0.4, { jungle: 4 }, [0, 1], "litter", "#75604a", "ever", { bark: "#4f8038" }),
  kind("broad_leaves", "broad fallen leaves", "litter", 0.05, { jungle: 5 }, [0, 1], "litter", "#8c6830", "ever"),
  kind("jungle_stones", "stones deep in moss", "stones", 0.42, { jungle: 2 }, [0, 1], "litter", "#686c5c", "ever", { bark: "#4c8438" }),
  // under the fire mountains
  kind("fire_berry", "fire berries", "bush", 0.9, { volcanic: 3 }, [0, 1], "shrub rock", "#6c8c4c", "ever", { fruit: show([0.3, 0.8], "#d8342c"), young: "#c07850" }),
  kind("ash_fern", "ash ferns", "fern", 0.5, { volcanic: 3 }, [0, 1], "rock hill wood", "#6c9c48", "ever", { young: "#c86c40" }),
  kind("torch_lily", "torch lilies", "spike", 0.9, { volcanic: 1.6 }, [0, 1], "rock open hill", "#6c9450", "ever", { flower: show([0.2, 0.5], "#f0642c", "#f4b030") }),
  kind("red_valerian", "red valerian", "umbel", 0.5, { volcanic: 2 }, [0, 1], "rock open verge", "#7c9c74", "gone", { flower: show([0.14, 0.46], "#d04468") }),
  kind("sulphur_moss", "sulphur moss", "moss", 0.08, { volcanic: 1.8 }, [0, 1], "rock", "#c4bc48", "ever"),
  kind("lava_rock", "black lava rock", "stones", 0.6, { volcanic: 5 }, [0, 1], "litter", "#3e3a3e", "ever"),
  kind("cinders", "cinders", "stones", 0.14, { volcanic: 4 }, [0, 1], "litter", "#5e4640", "ever"),
  kind("charred_trunk", "a charred trunk", "log", 0.34, { volcanic: 1.6 }, [0, 1], "litter", "#2e2a28", "ever"),
  // the lakes
  kind("blue_flag", "blue flags", "iris", 0.7, { lakeland: 2.4 }, [0, 1], "bank bog reeds", "#5c9454", "gone", { flower: show([0.16, 0.32], "#6474d0") }),
  kind("water_mint", "water mint", "spike", 0.4, { lakeland: 2.4, marsh: 0.6 }, [0, 1], "bank bog", "#5c8c54", "gone", { flower: show([0.32, 0.54], "#b090d0") }),
  kind("arrowhead", "arrowhead", "leafy", 0.6, { lakeland: 2 }, [0, 1], "reeds bank", "#5c9c48", "gone", { flower: show([0.26, 0.46], "#f8f4f0") }),
  kind("flowering_rush", "flowering rushes", "umbel", 1, { lakeland: 2 }, [0, 1], "reeds bank", "#6c9c50", "gone", { flower: show([0.26, 0.46], "#e89cb8") }),
  kind("forget_me_not", "forget-me-nots", "star", 0.2, { lakeland: 2.6, valley: 0.3 }, [0, 1], "bank open wood", "#6c9c50", "gone", { flower: show([0.08, 0.4], "#74a8e8") }),
  kind("hemp_agrimony", "hemp agrimony", "umbel", 1.1, { lakeland: 2 }, [0, 1], "bank", "#5c8848", "gone", { flower: show([0.34, 0.54], "#d89cb0") }),
  kind("duckweed", "duckweed", "pads", 0.05, { lakeland: 2.4, jungle: 1.2, marsh: 0.4 }, [0, 1], "water", "#8cb840", "gone"),
  kind("guelder_rose", "guelder roses", "bush", 1.4, { lakeland: 2.6, valley: 0.5 }, [0, 0.8], "shrub", "#5c8c40", "bare", { flower: show([0.16, 0.28], "#f8f8f0"), fruit: show([0.46, 0.8], "#d0202c"), autumn: ["#b84034"] }),
  kind("lake_pebbles", "lake pebbles", "stones", 0.14, { lakeland: 2 }, [0, 1], "litter", "#9c9c94", "ever"),
];

/** How the older kinds like the lands that came later (N131), by land. */
const WIDER: Record<string, Partial<Record<string, number>>> = {
  desert: {
    tamarisk: 3, saxaul: 2.5, fan_palm: 1, pomegranate: 0.6, fig: 0.4, juniper: 0.3, wormwood: 2.5, esparto: 1.5, wild_thyme: 0.6, sage: 0.6, mullein: 0.4, stonecrop: 1, sea_lavender: 0.8, dwarf_iris: 0.4, steppe_tulip: 0.4, asphodel: 0.5,
    caper: 0.6, reed: 3, giant_reed: 2.5, cattail: 1, papyrus: 1, sedge: 0.6, water_lily: 0.6, lotus: 0.8, poppy: 0.4, crown_daisy: 0.4, oleander: 0.5, lavender: 0.2,
    // the second layer
    tamarisk_scrub: 1.5, wild_olive_scrub: 0.5, golden_grass: 1,
  },
  snow: {
    spruce: 7, birch: 3, larch: 2.5, scots_pine: 2, aspen: 1, dwarf_birch: 2, juniper: 1, rowan: 0.6, snag: 0.4, crowberry: 3, lingonberry: 2, bilberry: 1, reindeer_lichen: 5, heather: 1.5, cloudberry: 1.5, cotton_grass: 2, mountain_avens: 2, purple_saxifrage: 2.5,
    fireweed: 1.2, twinflower: 1, sedge: 2.5, soft_rush: 1.5, moss: 2, sphagnum: 1.5, fescue: 1, harebell: 0.6, yarrow: 0.4, reed: 0.6, labrador_tea: 1.5, bogbean: 0.8, yellow_water_lily: 0.5, buttercup: 0.6, common_daisy: 0.3, stonecrop: 0.3,
    // the second layer
    young_spruce: 4, young_birch: 1.5, juniper_scrub: 1, grey_willow: 1, tussock: 1.5, fallen_log: 1, birch_log: 0.8, old_stump: 0.6, fallen_boughs: 1.2, needle_fall: 1,
  },
  mountain: {
    arolla_pine: 3, larch: 3, spruce: 2.5, fir: 2, scots_pine: 1.5, rowan: 1.5, juniper: 1.5, dwarf_birch: 0.8, goat_willow: 0.4, snag: 0.5, cypress: 0.5, holm_oak: 0.5, gentian: 3, mountain_avens: 2.5, purple_saxifrage: 2.5, stonecrop: 2, harebell: 1.5, wild_thyme: 1.5,
    heather: 1, bilberry: 1.5, crowberry: 1, fescue: 3, moor_grass: 1, lavender: 0.4, lupin: 0.5, yarrow: 0.6, scabious: 0.5, ox_eye_daisy: 0.6, buttercup: 0.8, moss: 1.5, reindeer_lichen: 1.5, male_fern: 0.6, dwarf_iris: 0.4, asphodel: 0.6, sedge: 1.5, soft_rush: 1, cotton_grass: 0.8, reed: 0.3,
    // the second layer
    young_spruce: 2.5, young_pine: 2, juniper_scrub: 2, burnet_rose: 0.6, tussock: 1, scree: 4, fallen_log: 0.4, needle_fall: 0.6, mossy_stones: 0.8,
  },
  moor: {
    birch: 2, rowan: 2.5, scots_pine: 1.5, hawthorn: 1.5, goat_willow: 1.5, juniper: 1, dwarf_birch: 1, snag: 0.8, gorse: 3, broom: 1.2, alder: 0.5, holm_oak: 0.4, olive: 0.2, strawberry_tree: 0.4, heather: 8, bell_heather: 4, bilberry: 2.5, crowberry: 2, moor_grass: 5, bracken: 2.5, bog_myrtle: 1.5,
    cotton_grass: 3, sphagnum: 3, sundew: 1, sedge: 3, soft_rush: 3, cloudberry: 0.8, harebell: 1.2, thistle: 1, foxglove: 0.8, moss: 1.5, reindeer_lichen: 0.6, fescue: 1.5, wild_thyme: 0.8, stonecrop: 0.5, esparto: 0.6, asphodel: 1, rockrose: 1, bogbean: 0.8, water_lily: 0.6, yarrow: 0.5, reed: 0.8, buttercup: 0.4,
    // the second layer
    juniper_scrub: 1.2, grey_willow: 0.8, young_birch: 0.8, kermes_oak: 0.3, tussock: 4, golden_grass: 1, peat_hag: 3, bog_oak: 1, fallen_boughs: 0.3,
  },
  jungle: { fig: 1, fan_palm: 1.5, plane: 0.3, bay: 0.3, lotus: 3, papyrus: 1.5, giant_reed: 2, water_lily: 2, cattail: 0.6, reed: 0.8, moss: 2, male_fern: 2, ivy: 1, acanthus: 0.8, sedge: 1, oleander: 0.5, cyclamen: 0.3, nettle: 0.4, tall_grass: 1, fallen_log: 3, fallen_boughs: 1.5, old_stump: 0.8 },
  volcanic: {
    sweet_chestnut: 2, birch: 1.5, scots_pine: 1.5, aleppo_pine: 1.5, holm_oak: 1, olive: 1, almond: 0.5, broom: 2, gorse: 1, juniper: 0.8, hazel: 0.5, stonecrop: 2.5, fescue: 1.5, heather: 1, wild_thyme: 1.5, poppy: 1.2, ox_eye_daisy: 0.8, red_clover: 0.8, meadow_grass: 2, harebell: 0.6,
    yarrow: 0.8, asphodel: 1, fireweed: 1.5, moss: 2, reindeer_lichen: 1, lupin: 1, male_fern: 0.8, bracken: 0.8, wild_oats: 0.8, sedge: 0.8, reed: 1, cattail: 0.5, soft_rush: 0.6, crown_daisy: 0.6, spurge_bush: 0.6, thistle: 0.5,
    // the second layer
    young_birch: 0.8, young_pine: 1.5, juniper_scrub: 0.6, wild_olive_scrub: 0.6, golden_grass: 1.5, tussock: 0.6, scree: 0.8,
  },
  badlands: {
    juniper: 3, saxaul: 1, snag: 1, pea_shrub: 0.6, tamarisk: 0.8, almond: 0.3, wormwood: 2, esparto: 1.5, stonecrop: 1.5, wild_thyme: 0.8, sage: 0.8, fescue: 1, feather_grass: 1, mullein: 0.6, vipers_bugloss: 0.5, steppe_sage: 0.4, dwarf_iris: 0.3, poppy: 0.4, thistle: 0.4, sedge: 0.4, reed: 1, cattail: 0.4, caper: 0.4, yarrow: 0.3,
    // the second layer
    juniper_scrub: 1.5, tamarisk_scrub: 0.5, golden_grass: 1.5,
  },
  lakeland: {
    alder: 4, willow: 4, pollard_willow: 1, goat_willow: 2, birch: 1.5, aspen: 0.8, oak: 1, ash: 1, black_poplar: 1.5, plane: 1, tamarisk: 0.5, spruce: 0.6, scots_pine: 0.8, hazel: 0.8, holm_oak: 0.5, dog_rose: 0.5, reed: 6, cattail: 5, sedge: 4, soft_rush: 3, yellow_flag: 3, purple_loosestrife: 3, meadowsweet: 3, marsh_marigold: 3,
    water_lily: 6, yellow_water_lily: 3, lotus: 0.8, giant_reed: 1, papyrus: 0.4, bog_myrtle: 0.6, bogbean: 1.5, cotton_grass: 0.8, snakes_head: 1.2, sphagnum: 0.6, meadow_grass: 5, buttercup: 3, ox_eye_daisy: 2, common_daisy: 1.5, red_clover: 1.5, cow_parsley: 1, quaking_grass: 1, thistle: 0.5, yarrow: 0.8, wild_oats: 0.8, crown_anemone: 1, crown_daisy: 0.8,
    gladiolus: 0.8, male_fern: 0.8, moss: 1.2, wood_anemone: 0.8, bluebell: 0.8, nettle: 0.8, dock: 0.8, dandelion: 0.6, butterbur: 1, stonecrop: 0.4,
    // the second layer
    young_birch: 1, hazel_scrub: 1.2, elder_scrub: 1.5, grey_willow: 3.5, wild_olive_scrub: 0.8, tall_grass: 3, cocksfoot: 2, tussock: 1.5, golden_grass: 1, fallen_log: 1.2, fallen_boughs: 1.5, mossy_stones: 1.5, driftwood: 1.5, molehills: 0.6, leaf_fall: 0.6,
  },
};

/** Every kind, with what it makes of the lands that came later. */
export const FLORA: readonly FloraKind[] = KINDS.map((k) => {
  const more = Object.entries(WIDER).flatMap(([land, kinds]) => (kinds[k.id] === undefined ? [] : [[land, kinds[k.id]!] as const]));
  return more.length > 0 ? { ...k, land: { ...k.land, ...Object.fromEntries(more) } } : k;
});
export const FLORA_IDS: readonly string[] = FLORA.map((k) => k.id);
/** A kind's place in patches (from 1); 0 when there is no such kind. */
export const floraIndex = (id: string): number => FLORA_IDS.indexOf(id) + 1;
/** The kind a patch's number names, or null for nothing. */
export const floraKind = (n: number | undefined): FloraKind | null => (n ? (FLORA[n - 1] ?? null) : null);
