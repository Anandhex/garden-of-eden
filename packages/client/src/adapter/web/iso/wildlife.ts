/**
 * The small and the shy, for the 2.5D view (N116): deer, hares, foxes, birds and the rest of the species files, which the beasts' sheets
 * have no drawing of. Each has a shape painted here once in its own colours, at its own size beside a person (a person is 18 pixels tall),
 * so a wren is a wren and a herd is a herd. Seen from the side and turned to the camera like every other figure.
 */
import * as THREE from "three";

/** Facing east. o outline, b coat, s shade, l light parts, e eye, k beak, horn or foot. */
const SHAPES = {
  deer: [
    "..............k...k.",
    "...............k.k..",
    "..............okkoo.",
    "..............obbebo",
    "..............obbbbo",
    "..............obooo.",
    ".............obbo...",
    "..ooooooooooobbbo...",
    ".lobbbbbbbbbbbbbo...",
    ".lobbbbbbbbbbbbbo...",
    "..obbbbbbbbbbbbo....",
    "..osslllllllssbo....",
    "..obsooooooobso.....",
    "..obo.obo.obobo.....",
    "..obo.obo.obobo.....",
    "..oko.oko.okoko.....",
  ],
  doe: [
    "............o..o..",
    "............oboo..",
    "............obbebo",
    "............obbboo",
    "...........obbo...",
    "..ooooooooobbbo...",
    ".lobbbbbbbbbbo....",
    ".lobbbbbbbbbbo....",
    "..oslllllllsbo....",
    "..obooooooobo.....",
    "..obo.ob.obbo.....",
    "..obo.ob.obbo.....",
    "..oko.ok.okko.....",
  ],
  goat: [
    "...........kk....",
    "............kkoo.",
    "............obebo",
    "..oooooooooobbbbo",
    ".obbbbbbbbbbboko.",
    ".obbbbbbbbbbbo.k.",
    ".obbbbbbbbbbbo...",
    "..osssssssssso...",
    "..obo.ob.obobo...",
    "..oko.ok.okoko...",
  ],
  // The peoples and monsters of the wild (N125).
  goblin: [
    "..o....o..",
    "..oobboo..",
    "obbbbbbbbo",
    ".obebbebo.",
    "..obllbo..",
    "...obbo...",
    "..oskkso..",
    ".obskksbo.",
    ".obskksbok",
    ".oosssso.k",
    "..obo.bo..",
    "..oko.ko..",
  ],
  brute: [
    ".....oooo.....",
    "....obbbbo....",
    "....obebeo....",
    "....obllbo....",
    "..oobbbbbboo..",
    ".obbbbbbbbbbo.",
    "obbsbbbbbbsbbo",
    "obbsbllllbsbbo",
    "obboblllloobbo",
    "obbooskksoobbo",
    "obo.oskkso.obo",
    "oko.obssbo.oko",
    "....obo.obo...",
    "....obo.obo...",
    "...okko.okko..",
  ],
  bones: [
    "...oooo...",
    "..obbbbo..",
    "..oebbeo..",
    "..obbbbo..",
    "...oklo...",
    "..obobobo.",
    ".ob.lbl.bo",
    ".ob.obo.bo",
    ".ok.lbl.ok",
    "...obobo..",
    "...ob.bo..",
    "...ob.bo..",
    "..okk.kko.",
  ],
  steed: [
    "................k.",
    "..............ook.",
    ".............obbo.",
    "............llbebo",
    "............lbbbbo",
    "...........llbo.oo",
    ".l.oooooooolbbo...",
    "llobbbbbbbbbbbo...",
    "llobbbbbbbbbbbo...",
    "l.obbbbbbbbbbo....",
    "..obsooooosbbo....",
    "..obo.....obbo....",
    "..obo.ob..ob.bo...",
    "..obo.ob..ob.bo...",
    "..oko.ok..ok.ko...",
  ],
  winged: [
    "....oo............",
    "...obbo...........",
    "..obbbbo.....oo...",
    "..obbsbbo...obbkk.",
    ".obbssbbbo.obebo..",
    ".obs.osbbboobbo...",
    ".o....obbbbbbo....",
    "o....obbbbbbbo....",
    "bo.oobbbbbbbbo....",
    "obbbbbllllbbo.....",
    ".ooo.obo.obo......",
    ".....oko.oko......",
  ],
  serpent: [
    "...........ooo..",
    "..........obbbo.",
    "..........obebkk",
    "..........obbo..",
    "..oooo....obbo..",
    ".obbbbo..obbo...",
    "obbooobo.obbo...",
    "obbo.obboobbo...",
    ".obbo.obbbbo....",
    "..obllsoooo.....",
    "...oooo.........",
  ],
  wisp: [
    "...l...",
    "..lbl..",
    ".lbbbl.",
    ".lbebl.",
    ".lbbbl.",
    "..lbl..",
    "...l...",
    "..l....",
  ],
  fox: [
    ".............o.o.",
    ".............obbo",
    ".oo.........obbeb",
    "obbo.ooooooobbbll",
    "lbbbobbbbbbbbblo.",
    ".llbbbbbbbbbbo...",
    "...oobslllssbo...",
    ".....ko.ko.ko....",
  ],
  cat: [
    "o..........o.o.",
    "bo.........obbo",
    "ob........obeeo",
    ".obooooooobbbo.",
    "..obsbbsbbsbo..",
    "..obbbbbbbbbo..",
    "..obo.obo.oo...",
  ],
  hare: [
    ".....oo..",
    "......bb.",
    "......obb",
    "..oooobeb",
    ".obbbbbbo",
    "lbbbbbbo.",
    "losslllo.",
    ".okko.ko.",
  ],
  small: [
    ".......o..",
    "..ooooobo.",
    ".obbbbbebk",
    "obbssbblo.",
    ".okoookoo.",
  ],
  badger: [
    "..ooooooo.....",
    ".obbbbbbbblolo",
    "obbbbbbbbblbek",
    "obsssssssblolo",
    ".okko..okko...",
  ],
  bird: [
    "....oo.",
    "...obek",
    "obbbbb.",
    ".osllo.",
    "...k...",
  ],
  fowl: [
    ".......oo..",
    ".......bek.",
    "o.....obo..",
    "oboooobbo..",
    ".obsssbbo..",
    "..ollllo...",
    "....k.k....",
  ],
  goose: [
    ".........oo..",
    "........obekk",
    "........obo..",
    "........obo..",
    "oo.....obbo..",
    "obbooooobbo..",
    ".obssssbbbo..",
    "..olllllbo...",
    "....k..k.....",
  ],
  heron: [
    ".......oo...",
    "......obekkk",
    "......obo...",
    ".......bo...",
    "......obo...",
    "..oooobbo...",
    ".obssbbbo...",
    "obssslloo...",
    ".oolllo.....",
    "....k.k.....",
    "....k.k.....",
    "....k.k.....",
    "....k.k.....",
  ],
  // Seen on the wing, wings out.
  aloft: [
    "oo.........oo",
    ".bbo.....obb.",
    ".sbbbo.obbbs.",
    "..ssbbbbbss..",
    "....obebo....",
    ".....obo.....",
  ],
  snake: [
    ".......ooo.",
    ".oo...obbek",
    "obbo.obso..",
    "obsbobso...",
    ".o.obbo....",
  ],
  frog: [
    "...oo.",
    ".oobeo",
    "obbbbo",
    "okookk",
  ],
  fish: [
    "o..ooo..",
    "bobbbbo.",
    "bbbssbeo",
    "bo.lllo.",
  ],
  seal: [
    ".............oo.",
    "............obeo",
    "..........oobbbk",
    ".....oooobbbbo..",
    "oo.oobbbbbbbbo..",
    "obbbbbbssssllo..",
    ".oo.ooooookko...",
  ],
  // Animals of the far lands (N132).
  camel: [
    ".............ooo...",
    "............obebo..",
    "....oo..oo..obbbbo.",
    "...obbooblo.obooo..",
    "..obbbbbbbbobo.....",
    ".lobbbbbbbbbbo.....",
    ".lobbbbbbbbbo......",
    ".l.osllllsso.......",
    "...obo..obbo.......",
    "...obo..obbo.......",
    "...obo..o.bo.......",
    "...obo..o.bo.......",
    "...okk..okkk.......",
  ],
  horned: [
    "..........kk.......",
    ".........k..k......",
    "............koo....",
    "............obebo..",
    "............obbbbo.",
    "..ooooooooobbboo...",
    ".lobbbbbbbbbbo.....",
    "..obbbbbbbbbbo.....",
    "..osllllllssbo.....",
    "...obo.ob.obo......",
    "...obo.ob.obo......",
    "...oko.ok.oko......",
  ],
  bear: [
    "..............o.o...",
    ".....ooooo...obbbo..",
    "...oobbbbbooobbebbo.",
    "..obbbbbbbbbbbbbbbbk",
    ".obbbbbbbbbbbbblloo.",
    ".obbbbbbbbbbbbboo...",
    ".obbbbbbbbbbbbo.....",
    ".obssbbbbbbssbo.....",
    ".obbsoooooosbbo.....",
    ".obbo.oo..obbbo.....",
    ".okkko....okkkko....",
  ],
  bigcat: [
    ".oo..............o.o",
    "obo..............obb",
    "ob..............obeb",
    "ob..............obbl",
    ".bo.oooooooooooobbo.",
    "..obbsbbsbbsbbsbbo..",
    "...obsbbsbbsbbsbo...",
    "...obbllllllllbbo...",
    "...obo.oo..obo.oo...",
    "...obo.....obo......",
    "...okk.....okk......",
  ],
  monkey: [
    "oo.......oo..",
    "obo.....obbo.",
    ".bo.....beeb.",
    ".bo....obllo.",
    ".ob..ooobbo..",
    "..obbbbbbbo..",
    "...obbbbobo..",
    "...ollbo.bo..",
    "...ob.bo.bo..",
    "...ok.ko.kk..",
  ],
  tapir: [
    "...........o.o...",
    "...oooooooobbbo..",
    "..obbbllllbbbebo.",
    ".obbbllllllbbbbbo",
    ".obbbllllllbboobk",
    ".obbbllllllbbo.k.",
    "..obssssssbbo....",
    "..obo.oo.obbo....",
    "..oko.ok.okko....",
  ],
  long_bill: [
    ".....oo.....",
    "....obeokk..",
    "....obo...k.",
    "oo..obo....k",
    "obboobbo....",
    ".obssbbo....",
    "..olllo.....",
    "...k.k......",
    "...k.k......",
    "...k.k......",
  ],
} as const;

type Shape = keyof typeof SHAPES;
interface Kind {
  shape: Shape;
  /** Coat and light parts. */
  coat: string;
  light?: string;
  /** Beak, horn, foot. */
  hard?: string;
  /** Tiles above the ground, for what lives on the wing. */
  up?: number;
}

const KINDS: Record<string, Kind> = {
  deer: { shape: "deer", coat: "#9a6438", light: "#e6d8c0", hard: "#5a4630" },
  red_deer: { shape: "deer", coat: "#94572e", light: "#e2cfb4", hard: "#5a4630" },
  roe_deer: { shape: "doe", coat: "#a9743f", light: "#ece0cc", hard: "#3a2a20" },
  goat: { shape: "goat", coat: "#8d8478", hard: "#4a4238" },
  wild_goat: { shape: "goat", coat: "#8a7458", hard: "#4a4238" },
  fox: { shape: "fox", coat: "#c4622a", light: "#f0e6d8", hard: "#2a1e1a" },
  dog: { shape: "fox", coat: "#8a6a48", light: "#c8b08c", hard: "#4a3828" },
  stray_dog: { shape: "fox", coat: "#8a6a48", light: "#c8b08c", hard: "#4a3828" },
  cat: { shape: "cat", coat: "#7a6a5a" },
  wildcat: { shape: "cat", coat: "#83705a" },
  lynx: { shape: "cat", coat: "#b08a5c" },
  goblin: { shape: "goblin", coat: "#7c9a44", light: "#c8d088", hard: "#6a4a30" },
  kobold: { shape: "goblin", coat: "#a8623c", light: "#dca878", hard: "#4a4038" },
  hobgoblin: { shape: "brute", coat: "#a86a3c", light: "#d8a070", hard: "#4c4648" },
  orc: { shape: "brute", coat: "#6f8f58", light: "#a8c088", hard: "#4a3a30" },
  gnoll: { shape: "brute", coat: "#a08a58", light: "#d0bc8c", hard: "#5a4630" },
  troll: { shape: "brute", coat: "#5c7a72", light: "#8ca89c", hard: "#4a4a3a" },
  ogre: { shape: "brute", coat: "#b09070", light: "#d8bc9c", hard: "#5c4632" },
  giant: { shape: "brute", coat: "#a89888", light: "#d0c4b4", hard: "#5a4a3c" },
  minotaur: { shape: "brute", coat: "#6a4630", light: "#a07c5c", hard: "#3a2a20" },
  lizardfolk: { shape: "brute", coat: "#4f8a68", light: "#a8c890", hard: "#5a5040" },
  skeleton: { shape: "bones", coat: "#ded8c6", light: "#f2eee0" },
  ghoul: { shape: "goblin", coat: "#8a9488", light: "#b8bcae", hard: "#4a4440" },
  wight: { shape: "bones", coat: "#8c9cac", light: "#c0d0e0" },
  dryad: { shape: "goblin", coat: "#6a9a54", light: "#e0d4a8", hard: "#7a5a38" },
  unicorn: { shape: "steed", coat: "#f0eef0", light: "#ffffff", hard: "#e8d080" },
  kelpie: { shape: "steed", coat: "#2c4a4c", light: "#5c9a8c", hard: "#2c4a4c" },
  centaur: { shape: "steed", coat: "#8a5c38", light: "#c89c70", hard: "#8a5c38" },
  elk: { shape: "deer", coat: "#6e4a30", light: "#c8b494", hard: "#8a7454" },
  aurochs: { shape: "goat", coat: "#4a3226", hard: "#d8ccb0" },
  black_dog: { shape: "fox", coat: "#1c1a20", light: "#34303a", hard: "#0c0a0c" },
  griffon: { shape: "winged", coat: "#a87c40", light: "#ecdcb8", hard: "#d8a838" },
  wyvern: { shape: "winged", coat: "#5c6a3c", light: "#a8a870", hard: "#3c4028" },
  harpy: { shape: "winged", coat: "#7c5c6c", light: "#d8b8a8", hard: "#b89048" },
  dragon: { shape: "winged", coat: "#a0342a", light: "#e0a050", hard: "#5a1c18" },
  basilisk: { shape: "serpent", coat: "#7c8a3a", light: "#c8c878", hard: "#a83a2a" },
  marsh_serpent: { shape: "serpent", coat: "#4c6a44", light: "#98a868", hard: "#8a3a3a" },
  river_wyrm: { shape: "serpent", coat: "#3c6c7c", light: "#90b8bc", hard: "#8a3a3a" },
  sea_serpent: { shape: "serpent", coat: "#2c5478", light: "#88a8c0", hard: "#8a3a3a" },
  wisp: { shape: "wisp", coat: "#e8f8c8", light: "#a8e0b0", up: 0.9 },
  hare: { shape: "hare", coat: "#97764e", light: "#e4d8c4", hard: "#7a5c3c" },
  rabbit: { shape: "hare", coat: "#8a7a68", light: "#ece4d8", hard: "#6e604f" },
  squirrel: { shape: "small", coat: "#a84f28", light: "#ecdcc8" },
  weasel: { shape: "small", coat: "#9a5a30", light: "#f0e6d6" },
  otter: { shape: "badger", coat: "#5e4630", light: "#a08a70" },
  rat: { shape: "small", coat: "#5c5248", hard: "#b08a80" },
  hedgehog: { shape: "small", coat: "#6a5640", light: "#c0a888" },
  badger: { shape: "badger", coat: "#6a6a6c", light: "#f0f0ec", hard: "#202022" },
  adder: { shape: "snake", coat: "#8a7a4a" },
  grass_snake: { shape: "snake", coat: "#5e7a44" },
  frog: { shape: "frog", coat: "#6e8a3e" },
  toad: { shape: "frog", coat: "#7a6444" },
  seal: { shape: "seal", coat: "#6e7478", light: "#a8acac" },
  bat: { shape: "aloft", coat: "#3c3230", up: 2.2 },
  buzzard: { shape: "aloft", coat: "#6e4e32", up: 4 },
  hawk: { shape: "aloft", coat: "#7c6a58", up: 3.4 },
  gull: { shape: "aloft", coat: "#e4e6e6", up: 2.8 },
  heron: { shape: "heron", coat: "#8e9aa4", light: "#e8ecec", hard: "#c8a050" },
  cormorant: { shape: "goose", coat: "#24282c", light: "#3a4044", hard: "#c0a060" },
  goose: { shape: "goose", coat: "#847a6c", light: "#dcd6ca", hard: "#d88a3a" },
  swan: { shape: "goose", coat: "#f2f2ee", light: "#ffffff", hard: "#e08030" },
  mallard: { shape: "fowl", coat: "#6c6a58", light: "#c8c0ac", hard: "#d8b040" },
  hen: { shape: "fowl", coat: "#a8683a", light: "#d8a868", hard: "#d8a040" },
  partridge: { shape: "fowl", coat: "#8c6c4a", light: "#b8a890", hard: "#a05a3a" },
  pheasant: { shape: "fowl", coat: "#96502a", light: "#c88a4c", hard: "#c8b080" },
  crow: { shape: "bird", coat: "#1e1e24", light: "#2c2c34", hard: "#121216" },
  rook: { shape: "bird", coat: "#22222c", light: "#30303c", hard: "#9a968c" },
  raven: { shape: "fowl", coat: "#18181e", light: "#26262e", hard: "#101014" },
  owl: { shape: "fowl", coat: "#8a6e4c", light: "#d8c8a8", hard: "#c8b070" },
  pigeon: { shape: "bird", coat: "#7c8492", light: "#aab0ba", hard: "#c07868" },
  wood_pigeon: { shape: "bird", coat: "#808a98", light: "#c09aa0", hard: "#d89048" },
  robin: { shape: "bird", coat: "#7a6448", light: "#d8602c", hard: "#4a3a2a" },
  wren: { shape: "bird", coat: "#7e5a38", light: "#b89870", hard: "#4a3a2a" },
  lark: { shape: "bird", coat: "#94784e", light: "#dccaa4", hard: "#6a5236" },
  nightingale: { shape: "bird", coat: "#845c3a", light: "#cabaa0", hard: "#6a5236" },
  carp: { shape: "fish", coat: "#8a7a42", light: "#c8b87c" },
  eel: { shape: "snake", coat: "#46503e" },
  herring: { shape: "fish", coat: "#7890a4", light: "#d8e0e6" },
  pike: { shape: "fish", coat: "#66743e", light: "#c0c08c" },
  salmon: { shape: "fish", coat: "#a07c78", light: "#dcd0cc" },
  camel: { shape: "camel", coat: "#c39a62", light: "#a87c48", hard: "#7a5a38" },
  gazelle: { shape: "horned", coat: "#c98f54", light: "#f4ead8", hard: "#3a2a20" },
  jackal: { shape: "fox", coat: "#b08a54", light: "#e8d8b8", hard: "#3a2c20" },
  sand_viper: { shape: "snake", coat: "#c8a468" },
  vulture: { shape: "aloft", coat: "#4a3a30", light: "#d8c8b8", up: 4.4 },
  reindeer: { shape: "deer", coat: "#7c6a58", light: "#e8e0d4", hard: "#a08a6c" },
  snow_hare: { shape: "hare", coat: "#eceff2", light: "#ffffff", hard: "#2a2a2e" },
  snow_fox: { shape: "fox", coat: "#e8edf2", light: "#ffffff", hard: "#8a929c" },
  ptarmigan: { shape: "fowl", coat: "#e8ebee", light: "#ffffff", hard: "#c84030" },
  polar_bear: { shape: "bear", coat: "#ece6d6", light: "#fbf8ee", hard: "#2a2624" },
  bear: { shape: "bear", coat: "#5a3e2a", light: "#8a6844", hard: "#1e1612" },
  ibex: { shape: "horned", coat: "#8a6c4c", light: "#d8c4a4", hard: "#4a3c30" },
  marmot: { shape: "badger", coat: "#94724a", light: "#c8a878", hard: "#3a2c20" },
  golden_eagle: { shape: "aloft", coat: "#6a4824", light: "#c89848", up: 4.4 },
  snow_leopard: { shape: "bigcat", coat: "#c8c8c4", light: "#f2f2ee", hard: "#5a5a5c" },
  saiga: { shape: "horned", coat: "#c8a474", light: "#f0e4cc", hard: "#b89868" },
  bustard: { shape: "goose", coat: "#a8794a", light: "#f0ece2", hard: "#8a7a5c" },
  red_grouse: { shape: "fowl", coat: "#74381f", light: "#9a5a34", hard: "#c83c2c" },
  curlew: { shape: "long_bill", coat: "#94805c", light: "#e0d4b8", hard: "#4a4038" },
  monkey: { shape: "monkey", coat: "#6e4e30", light: "#dcb890", hard: "#4a3422" },
  parrot: { shape: "aloft", coat: "#d03c2c", light: "#f0c030", up: 2.4 },
  tapir: { shape: "tapir", coat: "#2c2a2e", light: "#e8e6e0", hard: "#1c1a1e" },
  jaguar: { shape: "bigcat", coat: "#d09a44", light: "#f4e6c4", hard: "#4a3018" },
  python: { shape: "snake", coat: "#8a7434" },
  bighorn_sheep: { shape: "horned", coat: "#9a7a58", light: "#efe6d6", hard: "#c0a478" },
  rattlesnake: { shape: "snake", coat: "#a48458" },
  crane: { shape: "heron", coat: "#c4ccd2", light: "#f4f6f6", hard: "#4a4a50" },
  beaver: { shape: "badger", coat: "#6a4426", light: "#94683e", hard: "#2a2220" },
  trout: { shape: "fish", coat: "#8a7a52", light: "#d4c8a0" },
};

/** How much smaller than drawn the littlest birds are, and how much bigger the monsters. */
const LITTLE: Record<string, number> = { camel: 1.45, gazelle: 0.95, jackal: 0.95, vulture: 1.4, golden_eagle: 1.2, reindeer: 1.15, ptarmigan: 0.75, red_grouse: 0.8, polar_bear: 1.5, bear: 1.25, marmot: 0.75, snow_leopard: 1.05, jaguar: 1.15, bustard: 1.1, curlew: 0.8, monkey: 0.85, parrot: 0.6, tapir: 1.2, python: 1.8, sand_viper: 0.8, crane: 1.25, beaver: 0.9, goblin: 1.05, kobold: 0.95, ghoul: 1.35, dryad: 1.4, skeleton: 1.3, wight: 1.4, hobgoblin: 1.2, orc: 1.35, gnoll: 1.35, lizardfolk: 1.3, minotaur: 1.7, ogre: 1.9, troll: 2, giant: 2.6, unicorn: 1.35, kelpie: 1.45, centaur: 1.4, elk: 1.4, aurochs: 1.8, black_dog: 1.5, griffon: 1.6, wyvern: 2, harpy: 1.2, dragon: 3, basilisk: 1.4, marsh_serpent: 1.5, river_wyrm: 2.2, sea_serpent: 2.6, robin: 0.65, wren: 0.5, lark: 0.7, nightingale: 0.65, bat: 0.6, squirrel: 0.8, weasel: 0.8, rat: 0.7, hedgehog: 0.8, frog: 0.7, toad: 0.7, hen: 0.9, partridge: 0.8, lynx: 1.4, grass_snake: 0.9, hawk: 0.9, gull: 0.9 };

/** The most of a flock drawn: a rookery of twelve reads as many at eight. */
const MOST = 8;

export interface WildArt {
  map: THREE.Texture;
  w: number;
  h: number;
  scale: number;
  up: number;
}
const painted = new Map<string, WildArt>();

export const hasWildArt = (species: string | undefined): species is string => species !== undefined && KINDS[species] !== undefined;

/** An animal's picture, painted once and shared. */
export function wildArt(species: string): WildArt {
  const kept = painted.get(species);
  if (kept) return kept;
  const k = KINDS[species]!;
  const rows = SHAPES[k.shape];
  const c = document.createElement("canvas");
  c.width = rows[0]!.length;
  c.height = rows.length;
  const g = c.getContext("2d")!;
  const coat = new THREE.Color(k.coat);
  const css = (q: THREE.Color) => `#${q.getHexString()}`;
  // The outline is the coat's own dark, so a white swan and a black crow both read on grass.
  const ink: Record<string, string> = { o: css(coat.clone().multiplyScalar(0.45)), b: css(coat), s: css(coat.clone().multiplyScalar(0.75)), l: k.light ?? css(coat.clone().lerp(new THREE.Color(0xffffff), 0.35)), e: "#0c0a0a", k: k.hard ?? css(coat.clone().multiplyScalar(0.4)) };
  rows.forEach((row, y) => [...row].forEach((q, x) => {
    if (!ink[q]) return;
    g.fillStyle = ink[q]!;
    g.fillRect(x, y, 1, 1);
  }));
  const map = new THREE.CanvasTexture(c);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = THREE.SRGBColorSpace;
  const art = { map, w: c.width, h: c.height, scale: LITTLE[species] ?? 1, up: k.up ?? 0 };
  painted.set(species, art);
  return art;
}

/** Where the others of a group stand about the first, in tiles: the same for the same group, so nobody hops about. */
export function herdSpots(n: number, seed: number, art: WildArt): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  const room = 0.55 + (art.w * art.scale) / 20;
  for (let i = 1; i < Math.min(n, MOST); i++) {
    // Round and out by the golden angle, a little off true by the group's own number.
    const a = i * 2.39996 + (seed % 628) / 100;
    const r = room * Math.sqrt(i) * (0.85 + ((seed >> i) & 3) * 0.1);
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return out;
}
