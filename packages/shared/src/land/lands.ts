/**
 * The lands of the realm (N131): every kind of country a place can lie in, and what is true of each. Six are as old as the realm; nine more
 * came later and are given only to worlds made since (server: game/realm/lands.ts), so a saved world keeps the lands it was made with.
 *
 * Anything that asks "what country is this?" asks a trait here, or keeps a table of its own by land and reads it with `forLand`: a land with
 * no row there goes by the old land it is most like. The old lands' numbers are what they always were.
 */
import type { SeasonName } from "../calendar.js";
import type { WeatherKind } from "../weather.js";

export const OLD_LANDS = ["valley", "hills", "forest", "plains", "coast", "marsh"] as const;
export type OldLand = (typeof OLD_LANDS)[number];
export const NEW_LANDS = ["desert", "snow", "mountain", "steppe", "moor", "jungle", "volcanic", "badlands", "lakeland"] as const;
export type NewLand = (typeof NEW_LANDS)[number];
export const TERRAINS = [...OLD_LANDS, ...NEW_LANDS] as const;
export type Terrain = (typeof TERRAINS)[number];

/** A day's weather that this land makes something else of: rain that never reaches the desert, rain that falls as snow in the heights. */
export interface WeatherTurn {
  from: WeatherKind;
  to: WeatherKind;
  /** Of so many such days, out of 1. */
  chance: number;
  /** Only in these seasons; without it, all year. */
  in?: readonly SeasonName[];
}

export interface Land {
  /** The old land it is most like: whatever has no word of its own for it goes by that one. */
  like: OldLand;
  /** Added to the cold of where it lies on the map (0..1; the hills' 0.25 is the yardstick). */
  cold: number;
  /** 0 (dry) to 1 (wet). */
  wet: number;
  /** Fog lies here in the cold months. */
  foggy?: true;
  /** Added to how warm plants find it (0..1). */
  warm: number;
  turns?: readonly WeatherTurn[];
  /** Hill country: high roads, passes, peaks, quarries. */
  high?: true;
  /** Ore in the ground, so a place digs for it. */
  ore?: true;
  /** Mostly dry: water is drawn and led to the fields, thirst comes sooner, and little rain is no drought. */
  dry?: true;
  /** Water all about: boats, docks, fishers, a pond in the village. */
  watery?: true;
  /** Wet air: roofs rot, stores spoil. */
  damp?: true;
  /** Mostly under trees. */
  wooded?: true;
  /** Rough going, where a crown's word carries less far. */
  rough?: true;
  /** Where a place in it lies: "in the desert". */
  where: string;
  /** What people call those who live there. */
  folk: string;
}

const COLD_MONTHS = ["autumn", "winter", "spring"] as const;

export const LANDS: Record<Terrain, Land> = {
  valley: { like: "valley", cold: 0, wet: 0.5, foggy: true, warm: 0, where: "in a valley", folk: "valley folk" },
  hills: { like: "hills", cold: 0.25, wet: 0.35, warm: -0.06, high: true, ore: true, rough: true, where: "in the hills", folk: "hill folk" },
  forest: { like: "forest", cold: 0, wet: 0.5, warm: 0, wooded: true, damp: true, rough: true, where: "by the forest", folk: "wood folk" },
  plains: { like: "plains", cold: 0, wet: 0.35, warm: 0, where: "on the plains", folk: "flatlanders" },
  coast: { like: "coast", cold: 0, wet: 0.8, foggy: true, warm: 0.03, watery: true, damp: true, where: "on the coast", folk: "fish-eaters" },
  marsh: { like: "marsh", cold: 0, wet: 0.8, foggy: true, warm: 0, watery: true, damp: true, rough: true, where: "by the marshes", folk: "marsh folk" },
  // Sand and stone, date gardens round the wells. Rain is a few days a year; what storms come are of sand.
  desert: {
    like: "plains", cold: -0.35, wet: 0.05, warm: 0.2, dry: true, where: "in the desert", folk: "sand folk",
    turns: [{ from: "rain", to: "clear", chance: 0.85 }, { from: "snow", to: "clear", chance: 0.95 }, { from: "storm", to: "clear", chance: 0.4 }],
  },
  // Snow from autumn to late spring, dark woods, a short green summer: barley in a good year, herds and furs in all of them.
  snow: {
    like: "forest", cold: 0.6, wet: 0.45, warm: -0.34, where: "in the snows", folk: "snow folk",
    turns: [{ from: "rain", to: "snow", chance: 1, in: COLD_MONTHS }, { from: "rain", to: "snow", chance: 0.15, in: ["summer"] }, { from: "clear", to: "snow", chance: 0.2, in: ["winter"] }, { from: "clear", to: "snow", chance: 0.1, in: ["autumn", "spring"] }],
  },
  // The high peaks, above the hills: bare rock and summer pasture, a few terraces, and ways shut by snow.
  mountain: {
    like: "hills", cold: 0.45, wet: 0.5, warm: -0.18, high: true, ore: true, rough: true, where: "in the high mountains", folk: "mountain folk",
    turns: [{ from: "rain", to: "snow", chance: 0.8, in: COLD_MONTHS }, { from: "rain", to: "snow", chance: 0.1, in: ["summer"] }, { from: "clear", to: "fog", chance: 0.08 }],
  },
  // Dry grass to the sky's edge: herds before fields, hot summers, hard winters.
  steppe: { like: "plains", cold: 0.1, wet: 0.2, warm: 0, dry: true, where: "on the open steppe", folk: "grass folk", turns: [{ from: "rain", to: "clear", chance: 0.5 }] },
  // Heather and peat, wind and rain: sheep, and not much corn.
  moor: { like: "hills", cold: 0.15, wet: 0.8, foggy: true, warm: -0.06, damp: true, rough: true, where: "on the moors", folk: "moor folk", turns: [{ from: "clear", to: "rain", chance: 0.18 }, { from: "clear", to: "fog", chance: 0.12 }] },
  // Trees over everything, warm rain most afternoons, no winter to speak of.
  jungle: {
    like: "forest", cold: -0.7, wet: 1, warm: 0.24, wooded: true, damp: true, rough: true, where: "in the jungle", folk: "green folk",
    turns: [{ from: "snow", to: "rain", chance: 1 }, { from: "clear", to: "rain", chance: 0.3 }, { from: "clear", to: "storm", chance: 0.07 }],
  },
  // Black ash and warm springs under a smoking hill: the best soil there is, and the worst neighbour.
  volcanic: { like: "hills", cold: 0.1, wet: 0.4, foggy: true, warm: 0.03, high: true, ore: true, where: "under the fire mountains", folk: "ash folk", turns: [{ from: "clear", to: "fog", chance: 0.07 }] },
  // Red cliffs and dry washes: little rain, and when it comes the gullies fill.
  badlands: { like: "hills", cold: -0.1, wet: 0.12, warm: 0.08, ore: true, dry: true, rough: true, where: "in the badlands", folk: "red-rock folk", turns: [{ from: "rain", to: "clear", chance: 0.6 }, { from: "snow", to: "clear", chance: 0.4 }] },
  // More water than land: islands, reed beds, boats at every door.
  lakeland: { like: "valley", cold: 0.05, wet: 0.7, foggy: true, warm: 0, watery: true, damp: true, where: "among the lakes", folk: "lake folk", turns: [{ from: "clear", to: "fog", chance: 0.06 }, { from: "clear", to: "rain", chance: 0.06 }] },
};

const isLand = (t: string): t is Terrain => Object.hasOwn(LANDS, t);
/** What is true of a land; an unknown one is plains. */
export const landOfKind = (terrain: string | undefined): Land => (terrain !== undefined && isLand(terrain) ? LANDS[terrain] : LANDS.plains);
/** The old land a land is most like (an old one is itself). */
export const landLike = (terrain: string): string => (isLand(terrain) ? LANDS[terrain].like : terrain);
/** A table's row for a land: its own, or the row of the old land it is most like. */
export const forLand = <T>(table: Partial<Record<string, T>>, terrain: string | undefined): T | undefined => (terrain === undefined ? undefined : (table[terrain] ?? table[landLike(terrain)]));
export const isNewLand = (terrain: string): boolean => (NEW_LANDS as readonly string[]).includes(terrain);
