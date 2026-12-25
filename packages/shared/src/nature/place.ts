import { hash2, seedOf } from "../road/noise.js";
import { CHUNK } from "../road/scale.js";

/**
 * Fauna and flora (N28): where the realm's light animals and plants are, as pure functions of the seed, the chunk, the
 * day and the minute, so the server (which draws them into the frame and checks every hunt and gathering) gets the same
 * answer every time and nothing per animal or plant is saved. Species are data (server/src/data/species); these
 * functions take the parts of a species they need. Realm packs (wolves, bears, boars in packs, spiders) are never light.
 */

export type Stage = "bud" | "flower" | "fruit" | "dormant";

export interface AnimalSpec {
  id: string;
  name: string;
  plural: string;
  biomes: Record<string, number>;
  seasons: Record<string, number>;
  abundance: number;
  group: { min: number; max: number };
  /** day, night, dawn, dawn-dusk, always. */
  active: string;
  /** Tiles at which it runs from the player (0: it doesn't). */
  flees: number;
  /** Needs water near (herons, ducks, otters). */
  water?: boolean;
  /** A small creature (songbirds, mice): falls quiet near a predator. */
  small?: boolean;
  /** Worth hunting (N125): what the land's extra groups are drawn from. */
  game?: boolean;
}

export interface PlantSpec {
  id: string;
  name: string;
  biomes: Record<string, number>;
  /** Stages as shares of the year [from, to); a range past 1 runs into the next year. */
  calendar: Record<Stage, [number, number]>;
  /** How thickly it grows (0..1). */
  cover: number;
  /** Grows low and is worth picking (N125): herbs, berries, mushrooms. */
  low?: boolean;
}

/** A group of animals now. */
export interface AnimalGroup {
  /** `n:<cx>:<cy>:<k>:<day>`: stable through the day. */
  id: string;
  species: string;
  n: number;
  x: number;
  y: number;
  /** Where it ranges about (its home), for signs and tracking. */
  home: { x: number; y: number };
}

/** A patch of a plant. */
export interface PlantPatch {
  /** `f:<x>:<y>`: a patch stays where it is year after year. */
  id: string;
  species: string;
  x: number;
  y: number;
  stage: Stage;
}

/** What the caller knows of the place. */
export interface NatureCtx {
  /** The country here (the terrain of the nearest place). */
  terrain: string;
  season: string;
  /** Share of the year (0..1). */
  frac: number;
  /** Is there water within a few tiles of a tile? */
  water?: (x: number, y: number) => boolean;
}

/** Is a species about at a minute of the day? */
export function activeAt(active: string, minute: number): number {
  const h = minute / 60;
  const dawn = h >= 4.5 && h < 8;
  const dusk = h >= 18 && h < 21;
  const night = h >= 21 || h < 4.5;
  switch (active) {
    case "night":
      return night ? 1 : dusk || dawn ? 0.4 : 0;
    case "dawn":
      // Songbirds: loud at dawn, about all day.
      return dawn ? 2 : night ? 0 : 0.6;
    case "dawn-dusk":
      return dawn || dusk ? 1.5 : night ? 0.2 : 0.5;
    case "always":
      return 1;
    default:
      return night ? 0 : 1;
  }
}

/** The stage of a plant at a share of the year. */
export function stageOf(cal: PlantSpec["calendar"], frac: number): Stage {
  const f = ((frac % 1) + 1) % 1;
  for (const s of ["fruit", "flower", "bud", "dormant"] as const) {
    const [a, b] = cal[s];
    if ((f >= a && f < b) || (f + 1 >= a && f + 1 < b)) return s;
  }
  return "dormant";
}

/**
 * Chance in a hundred of each group a chunk may hold: two of anything, two more of game only (N125), so there is something to go after, then
 * four of the rest (birds, squirrels, frogs), so that there is always some life in sight.
 */
const GROUPS = [60, 35, 55, 35, 75, 60, 45, 30] as const;
/** Which of them are what: game from the first of these, everything but game from the second. */
const GAME_FROM = 2;
const SMALL_FROM = 4;
/** How thick plants stand: the chance in a hundred that a cell of `step` tiles holds a patch. */
const LAYERS = [
  { step: 16, share: 34, salt: "flora", low: false },
  { step: 8, share: 50, salt: "flora|low", low: true },
] as const;

/** Groups of light animals in a chunk at a minute of a day (at most eight; most chunks three or four). */
export function animalsInChunk(seed: number, specs: AnimalSpec[], cx: number, cy: number, day: number, minute: number, ctx: NatureCtx): AnimalGroup[] {
  const out: AnimalGroup[] = [];
  const part = Math.floor(minute / 360);
  for (let k = 0; k < GROUPS.length; k++) {
    const h = hash2((seed ^ seedOf(`fauna|${day}|${part}|${k}`)) | 0, cx, cy);
    if (h % 100 >= GROUPS[k]!) continue;
    const hx = cx * CHUNK + 6 + ((h >>> 7) % (CHUNK - 12));
    const hy = cy * CHUNK + 6 + ((h >>> 14) % (CHUNK - 12));
    const nearWater = ctx.water?.(hx, hy) ?? false;
    const weights = specs.map((s) => ((s.water && !nearWater) || (k >= GAME_FROM && k < SMALL_FROM && !s.game) || (k >= SMALL_FROM && s.game) ? 0 : (s.biomes[ctx.terrain] ?? 0) * (s.seasons[ctx.season] ?? 1) * s.abundance * activeAt(s.active, minute)));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) continue;
    let r = ((h >>> 3) % 10000) / 10000 * total;
    let i = 0;
    for (; i < specs.length - 1; i++) {
      if (r < weights[i]!) break;
      r -= weights[i]!;
    }
    const s = specs[i]!;
    // It ranges round its home through the day: a slow loop, a different one for each group.
    const phase = ((h >>> 11) % 628) / 100;
    const radius = 4 + ((h >>> 19) % 9);
    const a = phase + (minute / 1440) * Math.PI * 4;
    const x = Math.round(hx + Math.cos(a) * radius);
    const y = Math.round(hy + Math.sin(a) * radius * 0.7);
    out.push({ id: `n:${cx}:${cy}:${k}:${day}:${part}`, species: s.id, n: s.group.min + ((h >>> 23) % (s.group.max - s.group.min + 1)), x, y, home: { x: hx, y: hy } });
  }
  return out;
}

/** Patches of plants in a chunk (`LAYERS`), at their stage on a share of the year. */
export function plantsInChunk(seed: number, specs: PlantSpec[], cx: number, cy: number, ctx: NatureCtx): PlantPatch[] {
  const out: PlantPatch[] = [];
  // Two layers: anything at all in cells of 16 tiles, and between them the low things a walker stoops for (N125: a few on every screen).
  for (const { step, share, salt, low } of LAYERS) {
    const weights = specs.map((s) => (low && !s.low ? 0 : (s.biomes[ctx.terrain] ?? 0) * s.cover));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) continue;
    for (let gy = 0; gy < CHUNK; gy += step) for (let gx = 0; gx < CHUNK; gx += step) {
      const x0 = cx * CHUNK + gx;
      const y0 = cy * CHUNK + gy;
      const h = hash2((seed ^ seedOf(salt)) | 0, x0, y0);
      if (h % 100 >= share) continue;
      let r = ((h >>> 7) % 10000) / 10000 * total;
      let i = 0;
      for (; i < specs.length - 1; i++) {
        if (r < weights[i]!) break;
        r -= weights[i]!;
      }
      const s = specs[i]!;
      if (!weights[i]) continue;
      const x = x0 + 2 + ((h >>> 13) % (step - 4));
      const y = y0 + 2 + ((h >>> 18) % (step - 4));
      const id = `f:${x}:${y}`;
      if (out.some((p) => p.id === id)) continue;
      out.push({ id, species: s.id, x, y, stage: stageOf(s.calendar, ctx.frac) });
    }
  }
  return out;
}
