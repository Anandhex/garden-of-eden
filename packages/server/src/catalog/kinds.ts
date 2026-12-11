import { z } from "zod";
import { MOODS } from "../npc/types.js";
import { catalogEntries, memoCatalog } from "./catalog.js";

/**
 * Emotions and traits as kinds of the catalog (N95 step 3). The starting pack has the seven lasting emotions and the ten traits the game
 * was built with (`data/emotions`, `data/traits`); a world can gain more (the director, N95 step 4), and code reads them all from here
 * instead of from lists in the code.
 *
 * What a kind does is said in the **effects** code knows, never in new code:
 * - an emotion's `valence`, how it `fade`s each night (a base share, plus the holder's forgiveness times `forgiveness`), the `mood` it pulls
 *   toward once it is `moodFrom` strong, the words of its situation line (`how`), the `colour` of its mark over a head in the game view;
 * - `parts`, for emotions and traits alike: what it adds to the score of each action on the choice menu (game/choice/registry.ts), times
 *   the strength of the feeling or the trait's value. The core traits have none: the menu's own weights already read them.
 */

/** Where a made kind came from (N95 step 4): the director's budgets count by kingdom and season. */
export const FromSchema = z.object({ kingdom: z.string().nullable(), place: z.string().nullable() }).strict();

/** What a kind adds to an action of the choice menu (by action id), at full strength. */
export const PartsSchema = z.record(z.string().regex(/^[a-z_]+$/), z.number().min(-1).max(1));

export const EmotionDefSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
    name: z.string().min(1).max(40),
    valence: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
    fade: z.object({ base: z.number().min(0.01).max(0.9), forgiveness: z.number().min(0).max(0.8) }),
    mood: z.enum(MOODS),
    moodFrom: z.number().min(0).max(1),
    how: z.string().min(3).max(60),
    colour: z.string().regex(/^#[0-9a-f]{6}$/i),
    parts: PartsSchema.default({}),
    /** What it is, in a line, for /admin and the director (made kinds say where they came from). */
    about: z.string().max(200).optional(),
    from: FromSchema.optional(),
  })
  .strict();
export type EmotionDef = z.infer<typeof EmotionDefSchema>;

export const TraitDefSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
    name: z.string().min(1).max(40),
    /** One of the traits the game's own code reads (temper, bravery...). A made trait is never core. */
    core: z.boolean().default(false),
    /** Words for the two ends: "calm" .. "quick to anger". */
    low: z.string().min(1).max(40),
    high: z.string().min(1).max(40),
    about: z.string().max(200),
    parts: PartsSchema.default({}),
    from: FromSchema.optional(),
  })
  .strict();
export type TraitDef = z.infer<typeof TraitDefSchema>;

const EMOTIONS = memoCatalog((): Map<string, EmotionDef> => {
  const out = new Map<string, EmotionDef>();
  for (const { id, text } of catalogEntries("emotions")) {
    const r = EmotionDefSchema.safeParse(JSON.parse(text));
    if (!r.success) throw new Error(`emotions/${id} is invalid: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    out.set(r.data.id, r.data);
  }
  return out;
});

const TRAITS = memoCatalog((): Map<string, TraitDef> => {
  const out = new Map<string, TraitDef>();
  for (const { id, text } of catalogEntries("traits")) {
    const r = TraitDefSchema.safeParse(JSON.parse(text));
    if (!r.success) throw new Error(`traits/${id} is invalid: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    out.set(r.data.id, r.data);
  }
  return out;
});

export const emotionDef = (id: string): EmotionDef | undefined => EMOTIONS().get(id);
export const emotionDefs = (): EmotionDef[] => [...EMOTIONS().values()];
export const traitDef = (id: string): TraitDef | undefined => TRAITS().get(id);
export const traitDefs = (): TraitDef[] => [...TRAITS().values()];
