/**
 * How each house of a place is built, in plain words (N133): what its walls and roof are of, how high, how steep, on what footing. The web
 * view works this out itself from the template and shapes.ts; this is the same answer without templates or tiles, for a client that builds
 * its own models (Unity), sent with the place's plan. Heights and lengths are in tiles.
 */
import { shapeFor, standingOf, type BuildShape, type Locale, type RoofForm } from "./shapes.js";
import { templateById } from "./styles.js";
import type { BuildingTemplate } from "./templates.js";

export const HOUSE_WALLS = ["plaster", "plank", "stone", "log", "white", "daub", "ochre", "brick", "sand", "darkstone", "skin", "felt"] as const;
export const HOUSE_ROOFS = ["thatch", "shingle", "reed", "slate", "tile", "turf", "bark", "felt", "hide"] as const;
export type HouseWall = (typeof HOUSE_WALLS)[number];
export type HouseRoof = (typeof HOUSE_ROOFS)[number];

export interface HouseLook {
  wall: HouseWall;
  roof: HouseRoof;
  form: RoofForm;
  /** The walls' height, the roof's rise over half the house's depth, and how far the eaves reach out. */
  h: number;
  pitch: number;
  eave: number;
  /** A footing showing under the walls, and the posts the floor stands on. */
  plinth: number;
  stilts: number;
  /** It has a second storey. */
  two?: true;
  /** The colour of the land's own earth or stone, and of what its roofs are laid with, where that is not the usual. */
  tint?: string;
  roofTint?: string;
}

/** Other peoples' holds, which shapes.ts leaves plain. */
const PEOPLES: Record<string, Partial<HouseLook>> = {
  dwarf: { h: 1.75, pitch: 0.6, eave: 0.04, plinth: 0.4 },
  orc: { h: 1.8, pitch: 1.2, eave: 0.35 },
  goblin: { form: "round", h: 1.3, pitch: 0.75, eave: 0.12 },
  elf: { h: 2.1, pitch: 1.35, eave: 0.4, plinth: 0.15 },
  centaur: { form: "round", h: 1.5, pitch: 0.55, eave: 0.08, wall: "felt", roof: "felt" },
  lizardfolk: { form: "hip", h: 1.6, pitch: 1.1, eave: 0.4, stilts: 0.6 },
  ogre: { h: 2.5, pitch: 0.9, eave: 0.25 },
};

const of = <T extends string>(names: readonly T[], frame: string | null | undefined): T | undefined => {
  const m = /^buildings\/([a-z]+)_/.exec(frame ?? "");
  return m && (names as readonly string[]).includes(m[1]!) ? (m[1] as T) : undefined;
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** In how many of a place's houses people live over one another. */
const STOREYS: Record<string, number> = { hamlet: 0, village: 0.12, town: 0.4, city: 0.62, capital: 0.72 };
/** Lands whose houses keep to the ground, or are too light to carry a floor. */
const LOW = new Set(["snow", "moor", "jungle", "marsh"]);

/** How a building is built, or null for what is no house (a stall, a cart, a fire). `key`: the map and the building's id, as shapeFor has it. */
export function houseLook(locale: Locale | null | undefined, b: { id: number | string; kind?: string; template?: string }, key = String(b.id)): HouseLook | null {
  if (!locale || !b.template || b.kind === "market") return null;
  const t: BuildingTemplate | undefined = templateById(b.template);
  const people = PEOPLES[b.template.split("~")[1] ?? ""];
  const s: BuildShape | null = shapeFor(locale, b, key);
  if (!t || t.roof.length === 0 || (!s && !people)) return null;
  const row = t.walls[t.walls.length - 1] ?? [];
  const wall = (s?.walls ?? row.map((f) => of(HOUSE_WALLS, f)).find(Boolean) ?? "plaster") as HouseWall;
  const roof = (s?.roof ?? t.roof.flat().map((f) => of(HOUSE_ROOFS, f)).find(Boolean) ?? "thatch") as HouseRoof;
  const round = s?.form === "round";
  const look: HouseLook = {
    wall: round ? "felt" : wall,
    roof: round ? "felt" : roof,
    form: s?.form ?? "gable",
    h: s?.wallH ?? 2,
    pitch: s?.pitch ?? 0.75,
    eave: s?.overhang ?? 0.18,
    plinth: s?.plinth ?? 0.1,
    stilts: s?.stilts ?? 0,
    ...people,
  };
  if (look.form !== "round" && look.stilts === 0 && !LOW.has(locale.terrain) && b.kind === "house" && hash(`${key}:storey`) < (STOREYS[locale.size] ?? 0) * (0.5 + standingOf(locale))) look.two = true;
  if (locale.terrain === "desert" && look.wall !== "felt") look.tint = "#dcae74";
  if (locale.terrain === "badlands" && look.wall !== "felt") look.tint = "#c98458";
  if (locale.terrain === "jungle" && (look.roof === "reed" || look.roof === "thatch")) look.roofTint = "#8f9a58";
  if (locale.terrain === "moor" && look.roof === "reed") look.roofTint = "#8d7a5e";
  // Stone under slate (N135), and always built up from its own look, not a timbered hall.
  if (b.kind === "castle" || b.kind === "palace") Object.assign(look, { wall: look.wall === "sand" ? "sand" : "stone", roof: "slate", h: 3.4, two: true, plinth: Math.max(0.4, look.plinth), stilts: 0, form: look.form === "round" ? "hip" : look.form });
  for (const k of ["h", "pitch", "eave", "plinth", "stilts"] as const) look[k] = Math.round(look[k] * 100) / 100;
  return look;
}
