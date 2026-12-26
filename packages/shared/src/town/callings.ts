/**
 * What a great place is known for (N135): each capital and city, and some towns, of a new world has a calling. It decides the great buildings
 * its map is laid out with, who works there, what the place does better than others, and which fine shops open in it. The dice that deal them
 * out are the server's (game/realm/callings.ts); a world made before has none, and its maps stay as they were.
 */
export const CALLINGS = ["court", "fortress", "academy", "arcane", "trade", "port", "pilgrim", "baths", "craft"] as const;
export type Calling = (typeof CALLINGS)[number];

/** A great building: what it is called over the door, its size in tiles, the quarters it wants to stand in, and whose work is in it. */
export interface Great {
  name: string;
  w: number;
  h: number;
  /** District kinds, best first. */
  at: readonly string[];
  jobs: readonly string[];
  color: string;
}
export const GREAT = {
  academy: { name: "Academy", w: 12, h: 8, at: ["guild", "temple_close", "high_street"], jobs: ["scholar", "clerk"], color: "#5a6f8a" },
  library: { name: "Library", w: 8, h: 6, at: ["guild", "temple_close", "high_street"], jobs: ["scholar"], color: "#6a5f4a" },
  college: { name: "Scholars' hall", w: 8, h: 6, at: ["guild", "high_street", "temple_close"], jobs: ["scholar"], color: "#6f6a5a" },
  magehall: { name: "Mages' hall", w: 10, h: 8, at: ["guild", "noble", "high_street"], jobs: ["scholar"], color: "#4a4f8a" },
  magetower: { name: "Mages' tower", w: 5, h: 5, at: ["guild", "noble", "high_street"], jobs: ["scholar"], color: "#5a4a8a" },
  exchange: { name: "Exchange", w: 12, h: 8, at: ["market", "high_street"], jobs: ["merchant", "clerk"], color: "#8a7a3a" },
  customs: { name: "Customs house", w: 8, h: 6, at: ["docks", "gate", "market"], jobs: ["clerk"], color: "#4a6f7a" },
  theatre: { name: "Theatre", w: 10, h: 8, at: ["high_street", "noble", "market"], jobs: [], color: "#8a3f4a" },
  arsenal: { name: "Arsenal", w: 10, h: 8, at: ["barracks", "gate", "craft"], jobs: ["knight"], color: "#5f5a55" },
  hospice: { name: "Hospice", w: 10, h: 8, at: ["temple_close", "cathedral", "gate"], jobs: ["acolyte"], color: "#9a8f7a" },
  baths: { name: "Baths", w: 12, h: 8, at: ["high_street", "market", "noble"], jobs: [], color: "#7a9a9a" },
  glasshouse: { name: "Glasshouse", w: 10, h: 8, at: ["craft", "guild"], jobs: ["carpenter", "potter"], color: "#9a5f3a" },
} as const satisfies Record<string, Great>;
export type GreatKind = keyof typeof GREAT;
export const isGreat = (kind: string | undefined): kind is GreatKind => kind !== undefined && Object.hasOwn(GREAT, kind);

/** The great buildings of each calling, in the order they are given ground. */
export const GREAT_OF: Record<Calling, readonly GreatKind[]> = {
  court: ["theatre", "exchange", "library"],
  fortress: ["arsenal"],
  academy: ["academy", "library", "college"],
  arcane: ["magehall", "magetower"],
  trade: ["exchange"],
  port: ["customs", "exchange"],
  pilgrim: ["hospice"],
  baths: ["baths"],
  craft: ["glasshouse"],
};

/** What people say the place is: "Ashford, a fortress town". */
export const CALLING_WORDS: Record<Calling, string> = {
  court: "seat of the court",
  fortress: "fortress",
  academy: "academy",
  arcane: "mages'",
  trade: "merchants'",
  port: "port",
  pilgrim: "pilgrims'",
  baths: "bathing",
  craft: "makers'",
};
export const callingLine = (c: Calling, kind: string): string => (c === "court" ? "the seat of the court" : `${/^[aeiou]/.test(CALLING_WORDS[c]) ? "an" : "a"} ${CALLING_WORDS[c]} ${kind}`);

/**
 * The quarters whose streets are paved, by the size of the place: all but the poorest in a city, the best few in a town, none in a village.
 * (Paris paved only its main ways in the 1180s and left the side streets to the mud.)
 */
const UNPAVED = new Set(["slums", "poor_end", "farmsteads"]);
const TOWN_PAVED = new Set(["gate", "market", "high_street", "castle", "temple_close"]);
export function pavedQuarter(size: string, district: string | null): boolean {
  if (size === "city" || size === "capital") return district !== null && !UNPAVED.has(district);
  return size === "town" && district !== null && TOWN_PAVED.has(district);
}
