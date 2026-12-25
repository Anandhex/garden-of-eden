/**
 * How each kind of land looks underfoot: the colours its grass and soil lean to, how tall and thick the grass stands, and what small life is in
 * the air. Drawing only, no rule reads it. Both views take it as data (`npm run flora` copies it to Unity), so a new land is a new line here;
 * one with no line looks like plains.
 */
export interface LandLook {
  /** What the grass is multiplied by (red, green, blue); 1 leaves it as painted. */
  grass: [number, number, number];
  /** The same for bare soil and paths. */
  soil: [number, number, number];
  /** The same for bare rock and cliffs. */
  rock: [number, number, number];
  /** How far the grass is gone to straw, 0 to 1. */
  dry: number;
  /** How tall the blades stand (1: to the shin) and how much of the ground they cover, 0 to 1. */
  tall: number;
  thick: number;
  /** Butterflies by day, dragonflies by water and fireflies on warm nights: how many, 0 to 1. */
  flutter: number;
  dragon: number;
  firefly: number;
}

const look = (grass: LandLook["grass"], soil: LandLook["soil"], rock: LandLook["rock"], dry: number, tall: number, thick: number, flutter: number, dragon: number, firefly: number): LandLook => ({ grass, soil, rock, dry, tall, thick, flutter, dragon, firefly });

export const LAND_LOOKS: Record<string, LandLook> = {
  valley: look([1, 1.06, 0.95], [1, 0.97, 0.92], [1, 1, 1], 0, 1.15, 1, 1, 0.5, 0.7),
  hills: look([0.98, 0.94, 0.94], [0.98, 0.98, 0.98], [1, 1, 1], 0.12, 0.85, 0.9, 0.6, 0.1, 0.1),
  forest: look([0.8, 0.95, 0.82], [0.84, 0.78, 0.7], [1, 1, 1], 0, 0.95, 0.85, 0.6, 0.2, 1),
  plains: look([1.12, 1.06, 0.88], [1.06, 1, 0.9], [1, 1, 1], 0.14, 1.45, 1, 1, 0.2, 0.4),
  coast: look([1.02, 1, 1.04], [1.3, 1.24, 1.12], [1.14, 1.1, 1.04], 0.18, 0.9, 0.8, 0.5, 0.1, 0),
  marsh: look([0.86, 0.94, 0.78], [0.62, 0.62, 0.58], [1, 1, 1], 0.08, 1.6, 1, 0.5, 1, 0.9),
  steppe: look([1.24, 1.08, 0.8], [1.14, 1.04, 0.88], [1, 1, 1], 0.45, 1.35, 0.9, 0.7, 0, 0),
  desert: look([1.35, 1.12, 0.8], [1.5, 1.22, 0.88], [1.35, 1.08, 0.76], 0.8, 0.7, 0.18, 0.15, 0, 0),
  snow: look([0.86, 0.98, 1.02], [0.92, 0.96, 1.02], [0.86, 0.94, 1.06], 0.15, 0.7, 0.5, 0.15, 0, 0),
  mountain: look([0.92, 0.96, 0.92], [1, 1, 1.02], [0.92, 0.96, 1.04], 0.2, 0.55, 0.6, 0.5, 0, 0),
  moor: look([0.92, 0.84, 0.8], [0.6, 0.55, 0.52], [0.8, 0.8, 0.8], 0.28, 1.1, 0.95, 0.4, 0.3, 0),
  jungle: look([0.72, 1.06, 0.7], [0.95, 0.7, 0.52], [0.7, 0.72, 0.62], 0, 1.6, 1, 1, 0.6, 1),
  volcanic: look([0.92, 1, 0.8], [0.42, 0.4, 0.42], [0.42, 0.4, 0.43], 0.1, 0.7, 0.4, 0.2, 0, 0),
  badlands: look([1.2, 1, 0.72], [1.5, 0.86, 0.62], [1.5, 0.84, 0.6], 0.6, 0.8, 0.35, 0.3, 0, 0),
  lakeland: look([0.92, 1.04, 0.94], [0.88, 0.88, 0.84], [1, 1, 1], 0, 1.1, 1, 0.8, 1, 0.7),
};

export const landLook = (land: string | undefined): LandLook => LAND_LOOKS[land ?? "plains"] ?? LAND_LOOKS.plains!;
