import { cultureAt } from "../culture/model.js";
import type { Good } from "../trade/goods.js";
import type { Realm, Settlement } from "../realm/types.js";
import { NE, PARTS, type Home, type Material, type PlaceNeeds } from "./state.js";

/**
 * Everything needs something (N105): what a home is built of, how fast each stuff wears, and the words for it.
 *
 * A home's stuff follows its land and people (G8/G10: a highland house is stone under slate, a marsh house wattle under reed thatch, a
 * forest house timber under shingles), and how well off its household is: a rich family in an imperial town builds in brick under tile.
 * Every frame is timber.
 */

/** How fast each stuff wears, against sound timber (1). */
export const WEARS: Record<Material, number> = { thatch: 2, wattle: 1.4, timber: 1, shingle: 1, brick: 0.35, tile: 0.4, slate: 0.25, stone: 0.2, cloth: 1.6, iron: 0.5 };

/** What a part's counted stuff is called (one, many). */
export const UNIT: Record<Material, [string, string]> = {
  timber: ["board", "boards"],
  wattle: ["panel", "panels"],
  stone: ["course", "courses"],
  brick: ["course", "courses"],
  thatch: ["bundle", "bundles"],
  shingle: ["shingle", "shingles"],
  slate: ["slate", "slates"],
  tile: ["tile", "tiles"],
  cloth: ["ell of sailcloth and rope", "ells of sailcloth and rope"],
  iron: ["iron band", "iron bands"],
};

/** The good of the market (N94) a mend of this stuff takes, and how many units for each piece put back. */
export const MEND_GOOD: Record<Material, { good: Good | null; per: number }> = {
  timber: { good: "timber", per: 0.1 },
  wattle: { good: "timber", per: 0.05 },
  shingle: { good: "timber", per: 0.005 },
  stone: { good: "stone", per: 0.08 },
  brick: { good: "stone", per: 0.08 },
  slate: { good: "stone", per: 0.004 },
  tile: { good: "stone", per: 0.004 },
  cloth: { good: "cloth", per: 0.25 },
  iron: { good: "iron", per: 0.1 },
  // Thatch is cut from the place's own reed beds and straw: it costs hay-time labour, not the market.
  thatch: { good: null, per: 0 },
};

/** The trade that mends a stuff. */
export const MENDER: Record<Material, string> = { timber: "carpenter", wattle: "carpenter", shingle: "carpenter", thatch: "labourer", stone: "labourer", brick: "labourer", slate: "labourer", tile: "labourer", cloth: "weaver", iron: "smith" };

const pick = <T>(u: number, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(u * xs.length))]!;

/** Where stone is what lies to hand; where a poor wall is reed and earth; where a good roof is slate. */
const STONE_LANDS: ReadonlySet<string> = new Set(["hills", "mountain", "moor", "volcanic", "badlands"]);
const EARTH_LANDS: ReadonlySet<string> = new Set(["marsh", "desert", "steppe", "jungle", "lakeland"]);
const SLATE_LANDS: ReadonlySet<string> = new Set(["hills", "mountain", "moor"]);

/** A new home's stuff, for a household at a place: its land and culture first, then what it can afford (`rich`, 0..1). */
export function buildHome(realm: Realm, s: Settlement, rich: number, u: number): Home {
  const culture = cultureAt(realm, s.id)?.template ?? "";
  const land = s.terrain;
  let walls: Material;
  if (rich > 0.7 && (culture === "imperial" || culture === "river")) walls = "brick";
  else if (STONE_LANDS.has(land) || culture === "highland" || (culture === "imperial" && rich > 0.4)) walls = rich > 0.25 ? "stone" : "wattle";
  else if (land === "forest" || land === "snow" || culture === "forest") walls = "timber";
  else if (EARTH_LANDS.has(land) || culture === "steppe") walls = "wattle";
  else walls = rich > 0.5 ? "timber" : pick(u, ["wattle", "timber"] as const);
  let roof: Material;
  if (SLATE_LANDS.has(land) || culture === "highland") roof = rich > 0.3 ? "slate" : "thatch";
  else if (culture === "imperial" || culture === "coastal") roof = rich > 0.5 ? "tile" : "thatch";
  else if (land === "forest" || land === "snow" || culture === "forest") roof = "shingle";
  else roof = rich > 0.75 ? "tile" : "thatch";
  const size = 0.8 + rich * 0.6;
  const n = (m: Material, base: number) => Math.round(base * size * (m === "shingle" || m === "slate" || m === "tile" ? 10 : 1));
  const wallBase = walls === "wattle" ? 12 : walls === "timber" ? 40 : 30;
  const roofBase = roof === "thatch" ? 30 : 36;
  // Old houses are not new: a home first counted is somewhere between tired and freshly mended.
  const start = (k: number) => Math.round(60 + ((u * 97 + k * 31) % 1) * 35);
  return { mat: ["timber", walls, roof], n: [n("timber", 12), n(walls, wallBase), n(roof, roofBase)], c: [start(1), start(2), start(3)] };
}

/** How sound a part is, in a band: 0 sound, 1 worn, 2 failing, 3 fallen. */
export function band(c: number): 0 | 1 | 2 | 3 {
  if (c < NE.fall()) return 3;
  if (c < 40) return 2;
  if (c < 70) return 1;
  return 0;
}

export const BAND_WORDS = ["sound", "worn", "failing", "fallen in"] as const;

/** Pieces of a part's stuff gone (rotten, cracked, blown off): the share it has lost of its count. */
export const missing = (h: { n: readonly number[]; c: readonly number[] }, k: number): number => Math.round((h.n[k]! * (100 - h.c[k]!)) / 100 * 0.6);

/** A home's state in words, for the hover tip and talk: "the roof leaks, 9 bundles of thatch gone", or null when all is sound. */
export function homeWords(h: Home): string | null {
  const bits: string[] = [];
  PARTS.forEach((p, k) => {
    const b = band(h.c[k]!);
    if (b === 0) return;
    const m = h.mat[k]!;
    const gone = missing(h, k);
    const what =
      p === "roof" ? (b >= 2 && h.c[k]! < NE.leak() ? "the roof leaks" : `the ${m} roof ${b === 3 ? "has fallen in" : `is ${BAND_WORDS[b]}`}`) : p === "frame" ? `the frame ${b === 3 ? "has fallen in" : `is ${BAND_WORDS[b]}`}` : `the ${m} walls ${b === 3 ? "have fallen in" : `are ${BAND_WORDS[b]}`}`;
    const unit = p === "frame" ? (["beam", "beams"] as const) : UNIT[m];
    bits.push(gone > 0 ? `${what}, ${gone} ${unit[gone === 1 ? 0 : 1]} gone` : what);
  });
  return bits.length ? bits.join("; ") : null;
}

/** Street lamps a place keeps lit, by its size. */
export const LAMPS: Record<Settlement["kind"], number> = { hamlet: 0, village: 2, town: 6, city: 14, capital: 20 };

/** A place's stores and last week, in words for the admin page and talk. */
export function storesWords(pl: PlaceNeeds): string {
  return `wood ${Math.round(pl.wood)}, charcoal ${Math.round(pl.charcoal)}, oil ${Math.round(pl.oil)}, tallow ${Math.round(pl.tallow)}, hay ${Math.round(pl.hay)}; warm ${Math.round(pl.warm * 100)}%, lit ${Math.round(pl.lit * 100)}%, fed ${Math.round(pl.fed * 100)}%, forge ${pl.forge ? "hot" : "cold"}`;
}
