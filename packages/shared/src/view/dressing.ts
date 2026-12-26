/**
 * What makes a settlement look lived in (N133): fenced yards behind the houses with what the household grows, burns and stores in them; what
 * leans on its walls; shop fronts, gutters, boardwalks and shade in the lanes; goods on the ground round the market; and how well its streets
 * are kept, from swept doorsteps to heaps of refuse. Which things, by three tables: the people (`WAYS`), the land (`LANDS`) and the size of
 * the place. The shapes are propKinds.ts's; the reasons are in the plan, n133-places-with-lives-in-them.md.
 *
 * Two layers. `layYards` is what stands for good: it depends on the map, the people and the land alone, so it never moves, and the
 * townsfolk walk round it (`blocked`, given to the crowd). It never shuts anybody in: every tile that could be reached still can.
 * `layDressing` adds what comes and goes with wealth, care, season and snow, none of which is ever in the way.
 * Pure: the same place gives the same answer. The server works it out and sends it (`frame.dressing`); clients only draw it.
 */
import { layCity, pavedTiles, squareThings, type CityNow } from "./city.js";
import type { PropId } from "./propKinds.js";
import { PROPS } from "./propKinds.js";
import { LASTING, STANDING, type Stage, type StageMap } from "./stage.js";

export interface PlaceKind {
  /** The culture's template, or another people's name where they build their own way (dwarf, orc, elf...). */
  culture: string;
  terrain: string;
  /** hamlet, village, town, city or capital. */
  size: string;
  /** What a great place is known for (N135). */
  calling?: CityNow["calling"];
}

export interface PlaceNow extends PlaceKind {
  /** 0..1: how well the place lives. */
  wealth: number;
  /** 0..1: how well its streets are kept (the settlement's `care`). */
  care: number;
  season: string;
  /** Snow lies on the ground. */
  snow: boolean;
  /** What a town or a city has to show (N135, city.ts). */
  city?: CityNow;
}

/** Where a thing stands: which, its middle in tiles, its turn (0: facing south) and its size. */
export interface Prop {
  k: PropId;
  x: number;
  y: number;
  turn: number;
  size: number;
}

export interface Yards {
  props: Prop[];
  /** Tiles (y * w + x) nobody walks through. */
  blocked: Set<number>;
  /** Tiles taken by the yards, their insides too. */
  taken: Set<number>;
}

interface Way {
  /** The fence of a poor place and of a well-off one. */
  fence: readonly [PropId, PropId];
  /** What stands in a yard; one named twice is twice as likely. */
  yard: readonly PropId[];
  /** What leans on or hangs from a house wall. */
  wall: readonly PropId[];
  /** What stands by the lanes, a few to a place. */
  lane: readonly PropId[];
  /** Shop fronts, where a place is big enough for shops. */
  shop: readonly PropId[];
}

/** Each people's way of keeping a yard and a street. */
const WAYS: Record<string, Way> = {
  highland: { fence: ["wall_dry", "wall_dry"], yard: ["peatstack", "peatstack", "veg_bed", "veg_bed", "woodstack", "coop", "washline", "haycock", "chopblock"], wall: ["bench_wall", "tools_wall", "wheel_wall", "sacks_wall", "rainbutt", "herbs_wall"], lane: ["clanstone", "cairn", "trough", "bench_wall"], shop: ["sign", "shopboard", "barrels_wall"] },
  river: { fence: ["fence_wattle", "fence_pale"], yard: ["veg_bed", "veg_bed", "veg_bed", "bean_rows", "bean_rows", "beehives", "coop", "sty", "woodstack", "washline", "herb_bed", "haycock", "midden", "chopblock"], wall: ["ladder_wall", "tools_wall", "barrels_wall", "baskets_wall", "bench_wall", "rainbutt", "wheel_wall", "sacks_wall"], lane: ["trough", "handcart", "bench_wall"], shop: ["sign", "shopboard", "awning", "sign"] },
  coastal: { fence: ["fence_pale", "wall_white"], yard: ["netpoles", "fishrack", "fishrack", "creels", "washline", "jars", "herb_bed", "veg_bed", "boat", "pergola", "oven"], wall: ["fish_wall", "pots_wall", "bench_wall", "baskets_wall", "barrels_wall", "pots_wall"], lane: ["jars", "planter", "creels", "niche"], shop: ["awning", "counter", "awning", "sign"] },
  forest: { fence: ["fence_logs", "fence_logs"], yard: ["woodstack", "woodstack", "woodstack", "chopblock", "stabbur", "hayrack", "hideframe", "veg_bed", "beehives", "sledge", "washtub"], wall: ["antlers", "herbs_wall", "tools_wall", "bench_wall", "meat_wall", "ladder_wall"], lane: ["runepost", "runepost", "sledge", "trough"], shop: ["sign", "shopboard", "meat_wall"] },
  steppe: { fence: ["fence_rail", "fence_rail"], yard: ["wagon", "hitchrail", "hitchrail", "dungbricks", "dungbricks", "curdtable", "curdtable", "hideframe", "washtub", "trough"], wall: ["carpet", "sacks_wall", "hanging", "baskets_wall", "carpet"], lane: ["prayerpole", "hitchrail", "wagon", "prayerpole"], shop: ["carpet", "awning", "shopboard"] },
  imperial: { fence: ["wall_brick", "wall_white"], yard: ["herb_bed", "herb_bed", "pergola", "jars", "jars", "oven", "planter", "washtub", "beehives", "veg_bed"], wall: ["pots_wall", "bench_wall", "jars", "hanging", "baskets_wall", "torch"], lane: ["niche", "wallfountain", "planter", "niche"], shop: ["counter", "counter", "awning", "sign"] },
  dwarf: { fence: ["wall_dry", "wall_brick"], yard: ["grindstone", "woodstack", "peatstack", "oven", "trough", "chopblock"], wall: ["shield_wall", "torch", "barrels_wall", "crates_wall", "barrels_wall", "tools_wall"], lane: ["brazier", "clanstone", "brazier"], shop: ["counter", "sign", "torch"] },
  orc: { fence: ["fence_logs", "fence_logs"], yard: ["hideframe", "hideframe", "woodstack", "chopblock", "sty", "midden", "dungbricks"], wall: ["antlers", "meat_wall", "shield_wall", "meat_wall", "tools_wall"], lane: ["brazier", "runepost", "hideframe"], shop: ["meat_wall", "shield_wall"] },
  goblin: { fence: ["fence_wattle", "fence_wattle"], yard: ["midden", "midden", "coop", "woodstack", "dungbricks", "washline"], wall: ["broken", "sacks_wall", "crates_wall", "pots_wall", "wheel_wall"], lane: ["rubbish", "brazier", "handcart"], shop: ["shopboard", "crates_wall"] },
  elf: { fence: ["hedge", "hedge"], yard: ["herb_bed", "herb_bed", "herb_bed", "bean_rows", "pergola", "beehives", "planter"], wall: ["herbs_wall", "pots_wall", "hanging", "flowerbox"], lane: ["planter", "runepost", "planter"], shop: ["hanging", "shopboard"] },
  lizardfolk: { fence: ["fence_reed", "fence_reed"], yard: ["eeltraps", "fishrack", "reedstack", "punt", "reedstack", "jars"], wall: ["fish_wall", "baskets_wall", "jars"], lane: ["reedstack", "eeltraps"], shop: ["fish_wall", "baskets_wall"] },
};
WAYS.centaur = { ...WAYS.steppe!, yard: ["trough", "trough", "haycock", "haycock", "hitchrail", "curdtable", "herb_bed"] };
WAYS.ogre = { ...WAYS.orc!, yard: ["midden", "hideframe", "woodstack", "heap"], lane: ["heap", "brazier"] };

interface LandWay {
  /** The land's own fence, where what is to hand beats custom. */
  fence?: PropId;
  /** What the land adds to a yard and to a wall, and how much of the yard it is (0..1). */
  yard: readonly PropId[];
  wall: readonly PropId[];
  lane: readonly PropId[];
  share: number;
  /** What runs down the middle of a lane, and what is hung over a narrow one. */
  middle?: PropId;
  over?: PropId;
  /** Nothing green is grown in yards here. */
  barren?: boolean;
}

/** What each kind of land asks of the people who live on it. A land this doesn't know adds nothing. */
const LANDS: Record<string, LandWay> = {
  valley: { yard: ["veg_bed", "haycock"], wall: ["baskets_wall"], lane: ["handcart"], share: 0.15 },
  plains: { yard: ["haycock", "haycock", "coop", "dovecote"], wall: ["sacks_wall"], lane: ["trough"], share: 0.25 },
  hills: { fence: "wall_dry", yard: ["terrace", "terrace", "woodstack", "haycock"], wall: ["ladder_wall"], lane: ["steps", "cairn"], share: 0.35 },
  forest: { yard: ["woodstack", "chopblock", "beehives"], wall: ["herbs_wall"], lane: ["chopblock"], share: 0.3 },
  coast: { yard: ["netpoles", "fishrack", "creels", "boat"], wall: ["fish_wall"], lane: ["boat", "creels"], share: 0.4 },
  marsh: { fence: "fence_reed", yard: ["eeltraps", "reedstack", "peatstack", "punt", "eeltraps"], wall: ["fish_wall"], lane: ["punt", "reedstack"], share: 0.5, middle: "boardwalk" },
  desert: { fence: "wall_mud", yard: ["jars", "oven", "cistern", "shademats", "jars", "shademats"], wall: ["jars", "carpet"], lane: ["cistern", "jars"], share: 0.75, over: "shademats", barren: true },
  snow: { fence: "fence_logs", yard: ["woodstack", "woodstack", "sledge", "fishrack", "stabbur"], wall: ["fish_wall", "tools_wall"], lane: ["sledge", "brazier"], share: 0.7, barren: true },
  mountain: { fence: "wall_dry", yard: ["terrace", "terrace", "hayrack", "hayrack", "woodstack"], wall: ["ladder_wall", "herbs_wall"], lane: ["steps", "cairn", "prayerpole"], share: 0.6 },
  steppe: { fence: "fence_rail", yard: ["hitchrail", "dungbricks", "wagon", "haycock"], wall: ["sacks_wall"], lane: ["hitchrail", "prayerpole"], share: 0.4 },
  moor: { fence: "wall_dry", yard: ["peatstack", "peatstack", "peatstack", "haycock"], wall: ["rainbutt"], lane: ["cairn", "peatstack"], share: 0.55 },
  jungle: { fence: "fence_cane", yard: ["leafshelter", "leafshelter", "bean_rows", "herb_bed", "jars"], wall: ["baskets_wall", "rainbutt"], lane: ["leafshelter"], share: 0.65, middle: "boardwalk" },
  volcanic: { fence: "wall_lava", yard: ["terrace", "hotpool", "pergola", "oven"], wall: ["jars"], lane: ["hotpool", "cairn"], share: 0.5 },
  badlands: { fence: "wall_red", yard: ["cliffstore", "cistern", "jars", "oven", "shademats"], wall: ["ladder_wall", "jars", "ladder_wall"], lane: ["cistern", "cairn"], share: 0.65, over: "shademats", barren: true },
  lakeland: { fence: "fence_reed", yard: ["fishrack", "netpoles", "boat", "eeltraps"], wall: ["fish_wall"], lane: ["boat", "jetty"], share: 0.45 },
};
const NO_LAND: LandWay = { yard: [], wall: [], lane: [], share: 0 };

interface Size {
  /** How deep a yard may be, and the share of homes that have one. */
  deep: number;
  yards: number;
  /** How many sides of a house may have one. */
  each: number;
  /** The share of wall tiles with something on them, front and back. */
  wall: number;
  /** One thing by the lanes for so many tiles of lane. */
  lane: number;
  /** The share of homes near the middle that keep a shop, and goods set out on the market's ground. */
  shops: number;
  goods: number;
}
const SIZES: Record<string, Size> = {
  hamlet: { deep: 6, yards: 1, each: 3, wall: 0.34, lane: 60, shops: 0, goods: 0 },
  village: { deep: 6, yards: 0.95, each: 3, wall: 0.36, lane: 55, shops: 0, goods: 5 },
  town: { deep: 5, yards: 0.85, each: 2, wall: 0.42, lane: 50, shops: 0.5, goods: 10 },
  city: { deep: 4, yards: 0.65, each: 1, wall: 0.5, lane: 55, shops: 0.75, goods: 16 },
  capital: { deep: 4, yards: 0.6, each: 1, wall: 0.52, lane: 50, shops: 0.85, goods: 20 },
};

const wayOf = (p: PlaceKind): Way => WAYS[p.culture] ?? WAYS[({ hills: "highland", forest: "forest", coast: "coastal", marsh: "coastal" } as Record<string, string>)[p.terrain] ?? "river"]!;
const landOf = (p: PlaceKind): LandWay => LANDS[p.terrain] ?? NO_LAND;
const sizeOf = (p: PlaceKind): Size => SIZES[p.size] ?? SIZES.village!;

const HOMES = new Set(["house", "hut", "farm", "manor", undefined]);
/** What is not laid out on grass that people stand about on. */
const KEPT_ZONES = new Set(["square", "market", "plaza", "fields", "gate", "yard", "exit_road", "exit_woods"]);
const GREEN = new Set<PropId>(["veg_bed", "bean_rows", "herb_bed", "terrace", "pergola", "beehives"]);
/** Beds lie side by side; the rest want a little room. */
const BEDS = new Set<PropId>(["veg_bed", "bean_rows", "herb_bed", "bed_bare"]);

/** 0..1, the same for the same numbers. */
function roll(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = <T>(xs: readonly T[], r: number): T => xs[Math.min(xs.length - 1, Math.floor(r * xs.length))]!;

/** South, east, north, west: a step that way, and the turn of a thing that faces it. */
const SIDES = [
  { dx: 0, dy: 1, turn: 0 },
  { dx: 1, dy: 0, turn: Math.PI / 2 },
  { dx: 0, dy: -1, turn: Math.PI },
  { dx: -1, dy: 0, turn: -Math.PI / 2 },
] as const;

type Built = StageMap["buildings"][number];
/** The side a building's door is on. */
function frontSide(b: Built): number {
  if (!b.front) return 0;
  return b.front.y >= b.y + b.h ? 0 : b.front.x >= b.x + b.w ? 1 : b.front.y < b.y ? 2 : 3;
}

class Ground {
  /** 0 open grass, 1 a way or other ground people walk, 2 something in the way. */
  readonly kind: Uint8Array;
  /** Kept clear: before a door, a scene's own ground, a zone. */
  readonly kept: Uint8Array;
  constructor(readonly m: StageMap, stage: Stage) {
    const { w, h } = m;
    this.kind = new Uint8Array(w * h);
    this.kept = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = m.tiles[y]![x]!;
      this.kind[y * w + x] = t === "grass" ? 0 : t === "path" || t === "field" || t === "bridge" || t === "ford" || t === "gate" ? 1 : 2;
    }
    const keep = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) this.kept[y * w + x] = 1;
    };
    for (const b of m.buildings) {
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (this.in(x, y)) this.kind[y * w + x] = 2;
      if (b.front) {
        const s = SIDES[frontSide(b)]!;
        for (let k = 0; k < 4; k++) keep(b.front.x + s.dx * k - 1, b.front.y + s.dy * k - 1, b.front.x + s.dx * k + 1, b.front.y + s.dy * k + 1);
      }
      if (b.kind === "temple") keep(b.x + b.w, b.y - 1, b.x + b.w + 9, b.y + 6);
    }
    for (const z of m.zones) if (KEPT_ZONES.has(z.kind)) keep(z.x0, z.y0, z.x1, z.y1);
    for (const [id, s] of Object.entries(stage.spots)) if (STANDING.has(id) || LASTING.includes(id)) keep(s.x, s.y, s.x + s.w - 1, s.y + s.h - 1);
    for (const r of stage.ring) keep(Math.min(r.x0, r.x1), Math.min(r.y0, r.y1), Math.max(r.x0, r.x1), Math.max(r.y0, r.y1));
    keep(0, 0, w - 1, 1);
    keep(0, h - 2, w - 1, h - 1);
    keep(0, 0, 1, h - 1);
    keep(w - 2, 0, w - 1, h - 1);
  }
  in(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.m.w && y < this.m.h;
  }
  /** Open grass nobody has a use for. */
  open(x: number, y: number): boolean {
    return this.in(x, y) && this.kind[y * this.m.w + x] === 0 && this.kept[y * this.m.w + x] === 0;
  }
  way(x: number, y: number): boolean {
    return this.in(x, y) && this.m.tiles[y]![x] === "path";
  }
  shut(x: number, y: number): boolean {
    return !this.in(x, y) || this.kind[y * this.m.w + x] === 2;
  }
}

interface Yard {
  props: Prop[];
  blocked: number[];
  box: { x0: number; y0: number; x1: number; y1: number };
}

/** The yard on one side of a house: fenced on its three outer sides with a gap by the wall, and filled from the people's and the land's lists; a few things in the open where there is little room, and null where there is none. */
function yardOf(g: Ground, taken: Set<number>, b: Built, n: number, side: number, p: PlaceKind): Yard | null {
  const { w } = g.m;
  const s = SIDES[side]!;
  const along = s.dx === 0;
  const wide = along ? b.w : b.h;
  // (a, d): `a` along the wall from one tile before its start, `d` away from it from 1.
  const at = (a: number, d: number) =>
    along ? { x: b.x + a, y: s.dy > 0 ? b.y + b.h - 1 + d : b.y - d } : { x: s.dx > 0 ? b.x + b.w - 1 + d : b.x - d, y: b.y + a };
  const free = (a: number, d: number) => {
    const q = at(a, d);
    return g.open(q.x, q.y) && !taken.has(q.y * w + q.x);
  };
  const size = sizeOf(p);
  // The roomiest stretch along this wall: from column `a0`, `span` wide and `deep` deep.
  let a0 = 0;
  let span = 0;
  let deep = 0;
  let most = 0;
  for (let from = -2; from < wide; from++) {
    let reach = size.deep;
    for (let a = from; a <= wide + 1 && a < from + 9; a++) {
      let d = 0;
      while (d < reach && free(a, d + 1)) d++;
      reach = d;
      const n = a - from + 1;
      if (reach < 2) break;
      // A yard against the house, not off its corner.
      if (n < 3 || Math.min(a, wide - 1) - Math.max(from, 0) < 1) continue;
      const room = (n - 1) * (reach >= 3 ? reach : 1);
      if (room > most) (most = room), (a0 = from), (span = n), (deep = reach);
    }
  }
  if (most === 0) return null;
  const a1 = a0 + span - 1;
  const fenced = deep >= 3 && span >= 3;
  if (deep > 4) deep -= Math.floor(roll(n, side, 5) * 2);
  // The gap in the fence is beside the wall, on whichever side leads somewhere.
  const leads = (a: number) => {
    const q = at(a, 1);
    return !g.shut(q.x, q.y) && !taken.has(q.y * w + q.x);
  };
  const first = roll(n, side, 6) < 0.5 ? -1 : 1;
  const gap = leads(first < 0 ? a0 - 1 : a1 + 1) ? first : leads(first < 0 ? a1 + 1 : a0 - 1) ? -first : 0;
  if (fenced && gap === 0) return null;
  const way = wayOf(p);
  const land = landOf(p);
  const props: Prop[] = [];
  const blocked: number[] = [];
  const put = (k: PropId, a: number, d: number, turn: number, solid: boolean, size_ = 1) => {
    const q = at(a, d);
    props.push({ k, x: q.x + 0.5, y: q.y + 0.5, turn, size: size_ });
    if (solid) blocked.push(q.y * w + q.x);
  };
  const fence = land.fence ?? way.fence[0];
  const cross = along ? 0 : Math.PI / 2;
  const down = along ? Math.PI / 2 : 0;
  if (fenced) {
    for (let a = a0; a <= a1; a++) put(fence, a, deep, cross, true);
    for (const a of [a0, a1]) for (let d = 1; d < deep; d++) if (!(d === 1 && a === (gap < 0 ? a0 : a1))) put(fence, a, d, down, true);
  }
  // Worn bare by the household's feet, along the wall and between the beds.
  for (let a = a0; a <= a1; a++) for (let d = 1; d < Math.max(2, deep); d += 2) if (free(a, d) && roll(n + 7, a, d) < 0.7) put("trodden", a, d, roll(n, a, d + 80) * 6.28, false, 0.9 + 0.35 * roll(n, d, a + 90));
  // Inside: the row by the wall is left to walk in.
  const mine = land.barren ? way.yard.filter((k) => !GREEN.has(k)) : way.yard;
  const used = new Set<string>();
  const had = new Map<PropId, number>();
  const [i0, i1, top] = fenced ? [a0 + 1, a1 - 1, deep - 1] : [a0, a1, 2];
  for (let d = top; d >= 2; d--) for (let a = i0; a <= i1; a++) {
    if (used.has(`${a},${d}`)) continue;
    const r = roll(n * 31 + side, a, d);
    if (r > 0.86) continue;
    const list = roll(n, a * 7 + d, 11) < land.share && land.yard.length > 0 ? land.yard : mine.length > 0 ? mine : land.yard;
    let k = pick(list, roll(n * 17 + a, d, 3));
    // One of a kind to a yard, but beds and firewood.
    if ((had.get(k) ?? 0) >= (BEDS.has(k) ? 6 : k === "woodstack" || k === "terrace" ? 2 : 1)) k = land.barren ? "chopblock" : "veg_bed";
    if (land.barren && (had.get(k) ?? 0) >= 1) continue;
    had.set(k, (had.get(k) ?? 0) + 1);
    const round = PROPS[k].round;
    if (round > 0.6) {
      // Wider than a tile: the next one along is its too.
      if (a + 1 > i1 || used.has(`${a + 1},${d}`)) continue;
      used.add(`${a + 1},${d}`);
      const q = at(a, d);
      const q2 = at(a + 1, d);
      props.push({ k, x: (q.x + q2.x) / 2 + 0.5, y: (q.y + q2.y) / 2 + 0.5, turn: cross, size: 1 });
      blocked.push(q.y * w + q.x, q2.y * w + q2.x);
    } else put(k, a, d, BEDS.has(k) ? cross : SIDES[(side + 2) % 4]!.turn + (roll(n, a, d + 40) - 0.5) * 0.3, round > 0.3 || BEDS.has(k));
  }
  const c0 = at(a0, 1);
  const c1 = at(a1, deep);
  return { props, blocked, box: { x0: Math.min(c0.x, c1.x), y0: Math.min(c0.y, c1.y), x1: Math.max(c0.x, c1.x), y1: Math.max(c0.y, c1.y) } };
}

/** Every tile that can be walked to from the middle of the ways. */
function reached(g: Ground, blocked: ReadonlySet<number>): Uint8Array {
  const { w, h } = g.m;
  const seen = new Uint8Array(w * h);
  const queue: number[] = [];
  const mid = g.m.zones.find((z) => z.kind === "square");
  const sx = mid ? Math.round((mid.x0 + mid.x1) / 2) : w >> 1;
  const sy = mid ? Math.round((mid.y0 + mid.y1) / 2) : h >> 1;
  let best = -1;
  let far = Infinity;
  for (let i = 0; i < w * h; i++) {
    if (g.kind[i] !== 1 || blocked.has(i)) continue;
    const d = Math.abs((i % w) - sx) + Math.abs(Math.floor(i / w) - sy);
    if (d < far) (far = d), (best = i);
  }
  if (best < 0) return seen;
  seen[best] = 1;
  queue.push(best);
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    const x = i % w;
    const y = (i - x) / w;
    for (const s of SIDES) {
      const nx = x + s.dx;
      const ny = y + s.dy;
      const k = ny * w + nx;
      if (g.shut(nx, ny) || seen[k] || blocked.has(k)) continue;
      seen[k] = 1;
      queue.push(k);
    }
  }
  return seen;
}

/** What stands for good. */
export function layYards(m: StageMap, stage: Stage, p: PlaceKind): Yards {
  const g = new Ground(m, stage);
  const { w } = m;
  const size = sizeOf(p);
  const taken = new Set<number>();
  let yards: Yard[] = [];
  m.buildings.forEach((b, n) => {
    if (!HOMES.has(b.kind) || roll(n, 1, 1) > size.yards) return;
    const front = frontSide(b);
    // Behind the house for choice, else beside it; in the country, behind and beside.
    let more = size.each;
    for (const k of roll(n, 2, 2) < 0.5 ? [2, 1, 3] : [2, 3, 1]) {
      const y = yardOf(g, taken, b, n, (front + k) % 4, p);
      if (!y) continue;
      yards.push(y);
      // A step of clear ground is left all round.
      for (let j = y.box.y0 - 1; j <= y.box.y1 + 1; j++) for (let i = y.box.x0 - 1; i <= y.box.x1 + 1; i++) taken.add(j * w + i);
      if (--more === 0) return;
    }
  });
  // By the lanes and on the market's ground, a thing here and there on the grass beside a way.
  const lane: Yard[] = [];
  const single = (k: PropId, x: number, y: number, turn: number) => {
    const wide = PROPS[k].round > 0.6;
    const flat = Math.abs(Math.sin(turn)) < 0.5;
    const tiles = wide ? [[x, y], flat ? [x + 1, y] : [x, y + 1]] : [[x, y]];
    if (tiles.some(([i, j]) => g.shut(i!, j!) || taken.has(j! * w + i!))) return;
    if (wide && !tiles.every(([i, j]) => g.open(i!, j!))) return;
    for (const [i, j] of tiles) taken.add(j! * w + i!);
    lane.push({ props: [{ k, x: x + (wide && flat ? 1 : 0.5), y: y + (wide && !flat ? 1 : 0.5), turn, size: 1 }], blocked: PROPS[k].round > 0.2 ? tiles.map(([i, j]) => j! * w + i!) : [], box: { x0: x, y0: y, x1: x, y1: y } });
  };
  for (const t of squareThings(m, p.size, p.calling)) single(t.k, t.x, t.y, 0);
  const things = [...wayOf(p).lane, ...landOf(p).lane];
  for (let y = 2; y < m.h - 2; y++) for (let x = 2; x < w - 2; x++) {
    if (!g.open(x, y) || taken.has(y * w + x) || roll(x, y, 21) > 6 / size.lane) continue;
    const s = SIDES.find((q) => g.way(x + q.dx, y + q.dy));
    // Only where people live: a house within a few steps.
    if (s && m.buildings.some((b) => x > b.x - 7 && x < b.x + b.w + 7 && y > b.y - 7 && y < b.y + b.h + 7)) single(pick(things, roll(x, y, 22)), x, y, s.turn);
  }
  const market = m.zones.find((z) => z.kind === "market");
  if (market) {
    const spots = Object.values(stage.spots);
    const names: PropId[] = p.culture === "coastal" || p.terrain === "coast" || p.terrain === "lakeland" ? ["goods_baskets", "goods_cloth", "creels", "jars"] : ["goods_baskets", "goods_cloth", "clothrack", "jars", "handcart"];
    let left = size.goods;
    for (let q = 0; q < 160 && left > 0; q++) {
      const x = market.x0 - 1 + Math.floor(roll(q, 5, 31) * (market.x1 - market.x0 + 3));
      const y = market.y0 - 1 + Math.floor(roll(q, 6, 32) * (market.y1 - market.y0 + 3));
      if (spots.some((r) => x >= r.x - 1 && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h)) continue;
      if (g.shut(x, y) || m.buildings.some((b) => b.front && Math.abs(b.front.x - x) < 3 && Math.abs(b.front.y - y) < 3)) continue;
      const was = lane.length;
      single(pick(names, roll(q, 7, 33)), x, y, roll(q, 8, 34) < 0.5 ? 0 : Math.PI);
      if (lane.length > was) left--;
    }
  }
  // Nobody shut in and nowhere shut off: a yard that would do that is not there.
  const before = reached(g, new Set());
  yards = [...yards, ...lane];
  for (let guard = 0; guard < 40; guard++) {
    const blocked = new Set(yards.flatMap((y) => y.blocked));
    const now = reached(g, blocked);
    const lost: number[] = [];
    for (let i = 0; i < before.length; i++) if (before[i] && !now[i] && !blocked.has(i)) lost.push(i);
    if (lost.length === 0) return { props: yards.flatMap((y) => y.props), blocked, taken };
    const kept = yards.filter((y) => !lost.some((i) => i % w >= y.box.x0 - 1 && i % w <= y.box.x1 + 1 && Math.floor(i / w) >= y.box.y0 - 1 && Math.floor(i / w) <= y.box.y1 + 1));
    if (kept.length === yards.length) break;
    yards = kept;
  }
  return { props: [], blocked: new Set(), taken: new Set() };
}

/** Everything that stands about in a place today, the yards with it. */
export function layDressing(m: StageMap, stage: Stage, yards: Yards, p: PlaceNow): Prop[] {
  const g = new Ground(m, stage);
  const { w, h } = m;
  const way = wayOf(p);
  const land = landOf(p);
  const size = sizeOf(p);
  const winter = p.season === "winter";
  const bloom = !winter && !land.barren;
  /** 0 kept, 1 filthy (as upkeep/model.ts `squalorOf`). */
  const squalor = Math.max(0, Math.min(1, (0.5 - p.care) * 2));
  const worn = 1 - Math.max(0, Math.min(1, p.care));
  const neat = Math.max(0, Math.min(1, (p.care - 0.6) / 0.3));
  const rich = p.wealth > 0.6;
  const out: Prop[] = [];
  const add = (k: PropId, x: number, y: number, turn = 0, sz = 1) => out.push({ k, x, y, turn, size: sz });

  const paved = p.size === "city" || p.size === "capital" || (p.size === "town" && p.wealth > 0.45);
  // The drain runs down stone streets only: on an earth street it reads as a very narrow paved road.
  const stone = pavedTiles(m, p.size);

  // The yards as they are today: a better fence where people can pay for one, bare beds in winter.
  for (const q of yards.props) {
    let k = q.k;
    if (k === way.fence[0] && rich) k = way.fence[1];
    if (winter && (k === "veg_bed" || k === "bean_rows" || k === "herb_bed")) k = "bed_bare";
    if (winter && k === "washline") continue;
    out.push(k === q.k ? q : { ...q, k });
  }

  // ---- walls ----
  const market = m.zones.find((z) => z.kind === "market") ?? m.zones.find((z) => z.kind === "square");
  const mx = market ? (market.x0 + market.x1) / 2 : w / 2;
  const my = market ? (market.y0 + market.y1) / 2 : h / 2;
  const reach = p.size === "capital" ? 75 : p.size === "city" ? 60 : 32;
  const walls = [...way.wall, ...(land.share > 0.3 ? [...land.wall, ...land.wall] : land.wall)];
  m.buildings.forEach((b, n) => {
    if (b.kind === "castle" || b.kind === "palace" || b.kind === "market" || b.kind === "camp") return;
    const home = HOMES.has(b.kind);
    const front = frontSide(b);
    const fine = !!p.city && (p.city.coffee.includes(n) || p.city.shops.some((x) => x.b === n));
    const shop = home && !fine && b.kind !== "manor" && Math.hypot(b.x - mx, b.y - my) < reach && roll(n, 3, 51) < size.shops;
    const door = b.front ?? { x: b.x + (b.w >> 1), y: b.y + b.h };
    if (b.front && !paved) add("trodden", b.front.x + 0.5, b.front.y + 0.5, roll(n, 9, 71) * 6.28, 1.15);
    SIDES.forEach((s, side) => {
      const along = s.dx === 0;
      const len = along ? b.w : b.h;
      for (let a = 0; a < len; a++) {
        const tx = along ? b.x + a : s.dx > 0 ? b.x + b.w : b.x - 1;
        const ty = along ? (s.dy > 0 ? b.y + b.h : b.y - 1) : b.y + a;
        if (g.shut(tx, ty) || yards.blocked.has(ty * w + tx)) continue;
        // The foot of the wall, in the middle of this tile of it.
        const fx = along ? tx + 0.5 : s.dx > 0 ? tx : tx + 1;
        const fy = along ? (s.dy > 0 ? ty : ty + 1) : ty + 0.5;
        const off = side === front ? Math.abs(along ? tx - door.x : ty - door.y) : 99;
        const r = roll(n, side * 40 + a, 52);
        const one = roll(n, side * 40 + a, 53);
        if (off === 0 || (fine && side === front && off <= 3)) continue;
        if (off === 1) {
          // Beside the door: a broom where people sweep, a shop's sign, flowers.
          const right = (along ? tx > door.x : ty > door.y) === (roll(n, 9, 54) < 0.5);
          if (right && shop && size.shops > 0) add("sign", fx, fy, s.turn);
          else if (right && r < 0.12 + 0.5 * neat) add(bloom && p.wealth > 0.4 && one < 0.55 ? "pots_wall" : "broom", fx, fy, s.turn, 0.9);
          continue;
        }
        if (shop && side === front && off <= 3) {
          if (off === 2) add(pick(way.shop.filter((k) => k !== "sign"), one), fx, fy, s.turn);
          continue;
        }
        if (squalor > 0 && r < squalor * 0.5) {
          add(one < 0.4 ? "stain" : one < 0.68 ? "rubbish" : one < 0.86 ? "broken" : "weeds", fx + s.dx * (one < 0.4 ? 0 : 0.3), fy + s.dy * (one < 0.4 ? 0 : 0.3), s.turn, 0.9 + 0.3 * one);
          if (one > 0.4) continue;
        } else if (p.snow && r < 0.34) {
          add("snowbank", fx, fy, s.turn, 0.85 + 0.35 * one);
          continue;
        } else if (bloom && r > 1 - worn * 0.22) {
          add("weeds", fx, fy, s.turn);
          continue;
        }
        const chance = size.wall * (side === front ? 1 : 0.6);
        if (r > 0.34 && r < 0.34 + chance * 0.62) {
          const list: readonly PropId[] = b.kind === "smithy" ? ["tools_wall", "wheel_wall", "crates_wall", "rainbutt"] : b.kind === "inn" ? ["barrels_wall", "bench_wall", "barrels_wall", "sacks_wall"] : b.kind === "hall" || b.kind === "temple" ? ["bench_wall", "torch", "hanging"] : walls;
          const k = pick(list, one);
          add(!bloom && (k === "pots_wall" || k === "flowerbox") ? "bench_wall" : k, fx, fy, s.turn);
        } else if (bloom && home && p.wealth > 0.45 && p.care > 0.5 && one < (p.wealth - 0.3) * 0.5) add("flowerbox", fx, fy, s.turn);
      }
    });
  });

  // ---- the lanes ----
  // A town that can pay lays its square with flags.
  if (paved && !land.middle) for (const z of m.zones) if (z.kind === "square" || z.kind === "market" || z.kind === "plaza")
    for (let y = z.y0; y < z.y1; y += 2) for (let x = z.x0; x < z.x1; x += 2)
      if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([i, j]) => !g.shut(x + i!, y + j!)) && roll(x, y, 66) > worn * 0.35) add("paving", x + 1, y + 1);
  const off = (x: number, y: number) => m.zones.some((z) => (z.kind === "square" || z.kind === "market" || z.kind === "plaza") && x >= z.x0 - 1 && x <= z.x1 + 1 && y >= z.y0 - 1 && y <= z.y1 + 1);
  const run = (x: number, y: number, dx: number, dy: number) => {
    let n = 0;
    while (n < 9 && g.way(x + dx * (n + 1), y + dy * (n + 1))) n++;
    return n;
  };
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    if (!g.way(x, y) || off(x, y)) continue;
    const i = y * w + x;
    if (yards.blocked.has(i)) continue;
    const r = roll(x, y, 61);
    const near = m.buildings.some((b) => x >= b.x - 5 && x < b.x + b.w + 5 && y >= b.y - 5 && y < b.y + b.h + 5);
    // Droppings lie wherever beasts pass, and are taken up where the streets are swept.
    if (r < 0.004 + 0.02 * worn + 0.03 * squalor) {
      add("dung", x + 0.2 + 0.6 * roll(x, y, 62), y + 0.2 + 0.6 * roll(x, y, 63), r * 900);
      continue;
    }
    if (!near) continue;
    if (squalor > 0 && r > 1 - squalor * 0.16) {
      const one = roll(x, y, 64);
      const edge = !g.way(x + 1, y) || !g.way(x - 1, y) || !g.way(x, y + 1) || !g.way(x, y - 1);
      add(edge && one < 0.25 && squalor > 0.4 ? "heap" : one < 0.5 ? "slops" : one < 0.78 ? "mudpatch" : "rubbish", x + 0.5, y + 0.5, one * 6.28, 0.8 + 0.5 * one);
      continue;
    }
    // Along the middle of a straight lane, and over a narrow one.
    const [e, we, s, n] = [run(x, y, 1, 0), run(x, y, -1, 0), run(x, y, 0, 1), run(x, y, 0, -1)];
    const flat = e >= 4 && we >= 4 && s + n <= 6 && (s === n || s === n + 1);
    const tall = s >= 4 && n >= 4 && e + we <= 6 && (e === we || e === we + 1);
    if (flat === tall) continue;
    const turn = flat ? 0 : Math.PI / 2;
    if (land.middle) add(land.middle, x + 0.5, y + 0.5, turn);
    else if (paved && way.fence[1] === "wall_white" && (flat ? x : y) % 14 === 0) add("crossing", x + 0.5, y + 0.5, turn);
    else if (paved && stone.has(y * m.w + x)) add("gutter", x + 0.5, y + 0.5, turn);
    if (land.over && (flat ? s + n : e + we) <= 3 && (flat ? x : y) % 4 === 0 && roll(x, y, 65) < 0.75) add(land.over, x + 0.5, y + 0.5, turn);
  }
  if (p.city) out.push(...layCity(m, p.size, p.wealth, p.city, new Set([...yards.blocked, ...yards.taken])));
  return out;
}

/** As it is sent: the names once, then a row of numbers for each thing (which name, x, y, turn, size), x and y to a hundredth of a tile. */
export interface PackedDressing {
  kinds: string[];
  at: number[][];
}
export function packDressing(props: readonly Prop[]): PackedDressing {
  const kinds = [...new Set(props.map((p) => p.k))].sort();
  const ix = new Map(kinds.map((k, i) => [k, i]));
  const n = (v: number) => Math.round(v * 100) / 100;
  return { kinds, at: props.map((p) => [ix.get(p.k)!, n(p.x), n(p.y), n(p.turn), n(p.size)]) };
}
