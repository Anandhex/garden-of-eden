/**
 * Which plant stands on which tile (N129), and how it looks on a day of the year. Both are pure functions: placing depends only on the seed,
 * the tile and what the caller knows of the country, so a tree is the same tree each time its patch is sent; the look depends on the day and
 * the tile, so a client works it out itself and nothing is sent when the season turns.
 *
 * Plants keep company: a wood is mostly two or three sorts of tree that change from stand to stand, and flowers come in drifts.
 */
import { landOfKind } from "../land/lands.js";
import { hash2, valueNoise } from "../road/noise.js";
import { FLORA, floraIndex, type FloraKind, type FloraLand, type FloraSpot } from "./floraKinds.js";

/** What the caller knows of the land a patch lies on. */
export interface FloraAsk {
  seed: number;
  /** Its corner and size, in the map's tiles. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** What each tile is, row by row, as the plants see it. */
  tiles: ReadonlyArray<FloraTile>;
  /** The country here, and how warm it is (0 the far north, 1 the far south). */
  land: FloraLand;
  warm: number;
  /** The way of the people nearest (a culture template), for what they plant. */
  folk?: string;
  /** What is sown on a tile, as a kind of `crop` (index), or 0 for a bare one; undefined: not a kept field. */
  crop?: (x: number, y: number) => number | undefined;
}

/** `town`: grass inside a settlement; `house`: a building or its yard. */
export type FloraTile = "grass" | "town" | "hill" | "snow" | "scree" | "ash" | "heath" | "dry" | "red" | "marsh" | "sand" | "water" | "field" | "way" | "house" | "tree" | "towntree" | "rock" | "reeds" | "none";

const u01 = (h: number) => h / 4294967296;
/** How well a warmth suits a kind: 1 inside its range, fading to 0 just outside it. */
export function warmFit(k: FloraKind, warm: number, slack = 0.05): number {
  const [lo, hi] = k.warm;
  return Math.max(0, Math.min(1, (warm - lo) / slack + 1, (hi - warm) / slack + 1));
}

/** The kinds for a spot, with their weights. */
type Pool = Array<{ i: number; w: number }>;
const pools = new Map<string, Pool>();
function poolOf(spot: FloraSpot, land: FloraLand, warm: number, folk: string | undefined): Pool {
  // Warmth in sixtieths, so a pool is made once for a stretch of country.
  const t = Math.round(warm * 60) / 60;
  const key = `${spot}|${land}|${t}|${folk ?? ""}`;
  let p = pools.get(key);
  if (!p) {
    if (pools.size > 4000) pools.clear();
    p = [];
    for (let i = 0; i < FLORA.length; i++) {
      const k = FLORA[i]!;
      if (!k.on.includes(spot)) continue;
      // A planted tree or flower is looked after: it stands a colder or hotter place than it would by itself.
      const planted = spot === "yard" || spot === "bed";
      const w = planted ? ((folk && k.folk?.[folk]) || 0) * warmFit(k, t, 0.22) : (k.land[land] ?? 0) * warmFit(k, t);
      if (w > 0.02) p.push({ i: i + 1, w });
    }
    pools.set(key, p);
  }
  return p;
}

/** One of a pool by weight, 0 when it is empty. */
function pick(p: Pool, u: number): number {
  let sum = 0;
  for (const e of p) sum += e.w;
  let at = u * sum;
  for (const e of p) if ((at -= e.w) < 0) return e.i;
  return p.length ? p[p.length - 1]!.i : 0;
}

/** The stand or drift a tile is in: a patchwork of cells `size` tiles wide with wandering edges. */
function cellAt(seed: number, x: number, y: number, size: number): number {
  const wx = x + ((valueNoise(seed + 5, x, y, size) - 512) * size) / 700;
  const wy = y + ((valueNoise(seed + 6, x, y, size) - 512) * size) / 700;
  return hash2(seed, Math.floor(wx / size), Math.floor(wy / size));
}

/** One of a pool where kinds keep together: mostly the cell's own two, now and then any. */
function inDrift(p: Pool, cell: number, h: number, own: number, second: number): number {
  const u = u01(h);
  if (u < own) return pick(p, u01(cell));
  if (u < own + second) return pick(p, u01(hash2(cell, 1, 2)));
  return pick(p, u01(hash2(h, 3, 4)));
}

/** How thickly small plants grow on a ground, out of 1. */
const THICK: Partial<Record<FloraTile, number>> = { grass: 0.6, town: 0.26, hill: 0.6, marsh: 0.66, sand: 0.3, field: 0.1, snow: 0.2, scree: 0.36, ash: 0.32, heath: 0.78, dry: 0.62, red: 0.36 };
const SPOT_OF: Partial<Record<FloraTile, FloraSpot>> = { grass: "open", town: "open", hill: "hill", marsh: "bog", sand: "sand", field: "weed", snow: "hill", scree: "rock", ash: "rock", heath: "hill", dry: "open", red: "rock" };

/** Ground with earth enough that a wood's floor lies on it under trees, and a bank's plants beside water. */
const SOIL: ReadonlySet<FloraTile> = new Set<FloraTile>(["grass", "hill", "heath", "dry", "snow", "ash"]);

/** The plant on each tile of a patch: a kind's place in the list, from 1, or 0. */
export function floraFor(a: FloraAsk): number[] {
  const { x0, y0, w, h, tiles, land, warm, folk } = a;
  const seed = (a.seed ^ 0x5f10a) | 0;
  const at = (i: number, j: number): FloraTile => (i < 0 || j < 0 || i >= w || j >= h ? "none" : tiles[j * w + i]!);
  const near = (i: number, j: number, r: number, is: (t: FloraTile) => boolean): boolean => {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((di || dj) && is(at(i + di, j + dj))) return true;
    return false;
  };
  const pool = (s: FloraSpot) => poolOf(s, land, warm, folk);
  const out: number[] = new Array(w * h).fill(0);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const t = at(i, j);
      if (t === "none" || t === "way" || t === "house") continue;
      const x = x0 + i;
      const y = y0 + j;
      const n = j * w + i;
      const roll = hash2(seed, x, y);
      const sort = hash2(seed + 1, x, y);
      if (t === "tree") {
        out[n] = inDrift(pool("tree"), cellAt(seed + 11, x, y, 26), sort, 0.52, 0.24);
        continue;
      }
      if (t === "towntree") {
        const yard = pool("yard");
        out[n] = yard.length > 0 && u01(roll) < 0.72 ? inDrift(yard, cellAt(seed + 12, x, y, 9), sort, 0.45, 0.25) : pick(pool("tree"), u01(sort));
        continue;
      }
      if (t === "reeds") {
        const sown = a.crop?.(x, y);
        out[n] = sown ?? (inDrift(pool("reeds"), cellAt(seed + 13, x, y, 7), sort, 0.6, 0.25) || floraIndex("reed"));
        continue;
      }
      if (t === "field") {
        const sown = a.crop?.(x, y);
        if (sown !== undefined) {
          // A flower of the cornfield among the corn.
          out[n] = sown && u01(roll) < 0.05 ? pick(pool("weed"), u01(sort)) || sown : sown;
          continue;
        }
      }
      if (t === "water") {
        if (near(i, j, 2, (q) => q !== "water" && q !== "none" && q !== "way") && valueNoise(seed + 21, x, y, 6) > 560 && u01(roll) < 0.55) out[n] = inDrift(pool("water"), cellAt(seed + 14, x, y, 8), sort, 0.7, 0.2);
        continue;
      }
      if (t === "rock") {
        if (u01(roll) < 0.6) out[n] = pick(pool("rock"), u01(sort));
        continue;
      }
      // A garden against a house wall.
      if (t === "town" && near(i, j, 1, (q) => q === "house")) {
        if (u01(roll) < 0.3) out[n] = inDrift(pool("bed"), cellAt(seed + 15, x, y, 4), sort, 0.4, 0.3);
        continue;
      }
      let spot = SPOT_OF[t]!;
      let thick = THICK[t]!;
      if (t === "town" || SOIL.has(t)) {
        if (near(i, j, 1, (q) => q === "tree")) (spot = "wood"), (thick = Math.max(thick, 0.7));
        else if (near(i, j, 2, (q) => q === "water" || q === "marsh" || q === "reeds")) (spot = "bank"), (thick = Math.max(thick, 0.7));
        else if (near(i, j, 1, (q) => q === "way") && (t === "grass" || t === "dry")) (spot = "verge"), (thick = 0.6);
      }
      if (t === "marsh" && near(i, j, 1, (q) => q === "water" || q === "reeds")) spot = "bank";
      // Drifts: thick here, bare there.
      const lush = valueNoise(seed + 31, x, y, 9) / 1024;
      if (u01(roll) >= thick * (0.35 + 1.5 * lush * lush + 0.35 * lush)) continue;
      out[n] = inDrift(pool(spot), cellAt(seed + 16, x, y, 7), sort, 0.55, 0.22) || pick(pool("open"), u01(sort));
    }
  }
  return out;
}

/** The second layer on a ground: how thickly, and which shares of it are things lying about and thickets; the rest is more of what grows there. */
const UNDER: Partial<Record<FloraTile | "wood", [thick: number, litter: number, shrub: number]>> = {
  tree: [0.95, 0.3, 0.12], wood: [0.85, 0.26, 0.3], grass: [0.52, 0.12, 0.13], hill: [0.6, 0.3, 0.2], marsh: [0.62, 0.2, 0.14], sand: [0.34, 0.5, 0.12], town: [0.1, 0.1, 0],
  snow: [0.26, 0.5, 0.2], scree: [0.55, 0.55, 0.12], ash: [0.45, 0.5, 0.16], heath: [0.66, 0.16, 0.2], dry: [0.55, 0.16, 0.18], red: [0.46, 0.46, 0.22],
};

/**
 * A second plant or thing on a tile, beside the first (`main`, from `floraFor`): what makes a wood a thicket and a meadow deep. Ferns and
 * fallen boughs under trees, saplings at a wood's edge, long grass, stones, driftwood. It stops nobody: no rule knows of it.
 */
export function underFor(a: FloraAsk, main: readonly number[]): number[] {
  const { x0, y0, w, h, tiles, land, warm } = a;
  const seed = (a.seed ^ 0x5f10a) | 0;
  const at = (i: number, j: number): FloraTile => (i < 0 || j < 0 || i >= w || j >= h ? "none" : tiles[j * w + i]!);
  const near = (i: number, j: number, r: number, is: (t: FloraTile) => boolean): boolean => {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((di || dj) && is(at(i + di, j + dj))) return true;
    return false;
  };
  const pool = (s: FloraSpot) => poolOf(s, land, warm, undefined);
  const out: number[] = new Array(w * h).fill(0);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const t = at(i, j);
      const wood = t === "tree" || (SOIL.has(t) && near(i, j, 1, (q) => q === "tree"));
      const how = UNDER[t !== "tree" && wood ? "wood" : t];
      if (!how) continue;
      const x = x0 + i;
      const y = y0 + j;
      const lush = valueNoise(seed + 33, x, y, 13) / 1024;
      if (u01(hash2(seed + 2, x, y)) >= how[0] * (0.45 + 1.1 * lush)) continue;
      const u = u01(hash2(seed + 3, x, y));
      const sort = hash2(seed + 4, x, y);
      const n = j * w + i;
      if (u < how[1]) {
        out[n] = inDrift(pool("litter"), cellAt(seed + 18, x, y, 11), sort, 0.35, 0.25);
        continue;
      }
      // A thicket keeps clear of the road and of walls, so nothing hides a way or a door.
      if (u < how[1] + how[2] && !near(i, j, 1, (q) => q === "way" || q === "house" || q === "field")) {
        out[n] = inDrift(pool("shrub"), cellAt(seed + 19, x, y, 12), sort, 0.5, 0.25);
        if (out[n]) continue;
      }
      const wet = t !== "marsh" && t !== "tree" && near(i, j, 2, (q) => q === "water" || q === "marsh" || q === "reeds");
      const spot: FloraSpot = wood ? "wood" : wet ? "bank" : t === "grass" && near(i, j, 1, (q) => q === "way") ? "verge" : (SPOT_OF[t] ?? "open");
      out[n] = inDrift(pool(spot), cellAt(seed + 17, x, y, 6), sort, 0.45, 0.25) || (t === "sand" ? 0 : pick(pool("open"), u01(sort)));
      // Not the same plant twice on one tile while there is another to be had.
      if (out[n] === main[n]) out[n] = pick(pool(spot), u01(hash2(sort, 5, 6)));
    }
  }
  return out;
}

/** A crop as a kind, by how it stands: shoots, green, ripe (farm/types.ts STAGE); 0 for a bare, reaped or spoiled tile. */
export function cropFlora(crop: string | null | undefined, stage: number): number {
  if (stage < 2 || stage > 5) return 0;
  if (stage === 2) return floraIndex("shoots");
  return (stage === 5 && floraIndex(`${crop}_ripe`)) || floraIndex(crop ?? "wheat") || floraIndex("wheat");
}

/** How a plant looks on a day. */
export interface FloraLook {
  /** `young`: leaves just out; `leaf`: summer; `turned`: autumn colour, or dead straw; `bare`: no leaves. */
  state: "young" | "leaf" | "turned" | "bare";
  leaf: string;
  flower: string | null;
  fruit: string | null;
}

/** Is a time of year within a stretch that may run over the new year? */
export const during = ([from, to]: [number, number], at: number): boolean => (at >= from && at < to) || (at + 1 >= from && at + 1 < to) || (at - 1 >= from && at - 1 < to);

const hex = (c: string) => parseInt(c.slice(1), 16);
/** A colour part of the way to another. */
export function mixHex(a: string, b: string, k: number): string {
  const x = hex(a);
  const y = hex(b);
  const ch = (s: number) => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** When what dies back is up: its own stretch, or from the last days of winter to the end of autumn, and always while it flowers. */
const UP: [number, number] = [0.97, 1.72];
const TURNED = ["#d2a634", "#c98f2c"];
const STRAW = "#b8a468";

/**
 * A plant on a day of the year (`at`, 0 the first day of spring to 1), or null while it is under the ground. `u` and `v` (0..1) are the plant's
 * own: each comes out, flowers and turns in its own time, and has one of its kind's colours.
 */
export function floraLook(k: FloraKind, at: number, u: number, v: number): FloraLook | null {
  // Up to nine days of a hundred-day season early or late.
  const t = at + (u - 0.5) * 0.045;
  const one = (s: FloraKind["flower"]) => (s && during(s.at, t) ? s.c[Math.min(s.c.length - 1, Math.floor(v * s.c.length))]! : null);
  const flower = one(k.flower);
  const fruit = one(k.fruit);
  const look = (state: FloraLook["state"], leaf: string): FloraLook => ({ state, leaf, flower, fruit });
  const young = k.young ?? mixHex(k.leaf, "#c0d860", 0.3);
  const turned = k.autumn?.length ? k.autumn[Math.min(k.autumn.length - 1, Math.floor(v * k.autumn.length))]! : null;
  const year = ((t % 1) + 1) % 1;
  if (k.on.includes("crop")) return look("leaf", k.leaf);
  switch (k.winter) {
    case "ever":
      return look(year < 0.14 && k.young ? "young" : "leaf", year < 0.14 ? (k.young ?? k.leaf) : year > 0.55 && turned ? turned : k.leaf);
    case "bare":
      // The buds break as spring begins, so the first morning of a new world is already green.
      if (year > 0.71 && year < 0.985) return look("bare", k.leaf);
      if (year < 0.16 || year >= 0.985) return look("young", young);
      if (year > 0.54) return look("turned", turned ?? TURNED[Math.floor(v * 2)]!);
      return look("leaf", k.leaf);
    case "dry":
      if (year > 0.7 && year < 0.985) return look("turned", mixHex(turned ?? STRAW, "#a89878", 0.35));
      if (year < 0.16 || year >= 0.985) return look("young", young);
      if (year > 0.5) return look("turned", turned ?? STRAW);
      return look("leaf", k.leaf);
    default:
      if (!during(k.up ?? UP, t) && !flower) return null;
      if (k.up) return look("leaf", k.leaf);
      return year < 0.12 || year >= 0.97 ? look("young", young) : year > 0.58 ? look("turned", turned ?? mixHex(k.leaf, STRAW, 0.6)) : look("leaf", k.leaf);
  }
}

/** The people's own corner of the climate: the ways of the north and of the south lean the country round them that way. */
export const FOLK_WARMTH: Record<string, number> = { highland: -0.12, forest: -0.14, river: 0, steppe: 0.02, imperial: 0.16, coastal: 0.18 };

/** The warmth of a place: from the realm's north edge (0) to its south (`span` tiles), leaning to its people's own climate, and the land's (the hills are colder, the desert hotter). */
export function warmthAt(y: number, span: number, land: FloraLand, folk?: string): number {
  const base = 0.06 + (0.88 * y) / Math.max(1, span) + (FOLK_WARMTH[folk ?? ""] ?? 0) + landOfKind(land).warm;
  return Math.max(0, Math.min(1, base));
}
