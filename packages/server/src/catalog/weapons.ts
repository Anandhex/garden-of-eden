import { z } from "zod";
import { WEAPON_SKILLS } from "../npc/skills.js";
import { catalog, memoCatalog } from "./catalog.js";

/**
 * Types of weapon smiths have invented (N130), as kinds of the catalog (`weapons/<id>`). The game's own weapons are items in the code
 * (game/items.ts ITEMS); an invented one is a base type made of a material under a new name, and everything about it (what it hits for,
 * how long it lasts, what it costs to make) was worked out when it was invented (game/arms/design.ts) and is kept here whole. The starting pack has
 * none: only a world that has lived has any. `parseItem` and the recipes read them from here, so an invented type is an item like any other.
 */
export const WeaponKindSchema = z
  .object({
    id: z.string().regex(/^[\p{L}\d][\p{L}\d_]{1,39}$/u),
    /** The item's name, lower case: what its inventory keys start with ("moon glaive [B]"). */
    name: z.string().min(3).max(30),
    base: z.string(),
    material: z.string(),
    /** How good the design is: 0 sound, 1 fine, 2 a stroke of genius. */
    finish: z.number().int().min(0).max(2),
    /** The base item it was made from ("spear"): how it is held and drawn, and who buys it. */
    like: z.string(),
    /** Its metal's colour. */
    metal: z.string().regex(/^#[0-9a-f]{6}$/),
    value: z.number().int().positive(),
    tier: z.string(),
    die: z.number().int().min(3).max(12),
    skill: z.enum(WEAPON_SKILLS),
    durability: z.number().int().positive(),
    inputs: z.record(z.string(), z.number().int().positive()),
    minLevel: z.number().int().min(1).max(5),
    hours: z.number().int().positive(),
    /** Who came up with it: a person's id, or "player". */
    by: z.object({ id: z.string(), name: z.string() }),
    from: z.object({ kingdom: z.string().nullable(), place: z.string().nullable() }),
    about: z.string().max(200),
  })
  .strict();
export type WeaponKind = z.infer<typeof WeaponKindSchema>;
export interface MadeWeapon extends WeaponKind {
  /** Retired in /admin: copies of it are still what they were, but nobody makes more. */
  retired: boolean;
  born: number;
}

export const WEAPON_TYPE = "weapons";

const MADE = memoCatalog((): Map<string, MadeWeapon> => {
  const out = new Map<string, MadeWeapon>();
  for (const d of catalog.all(WEAPON_TYPE)) {
    const r = WeaponKindSchema.safeParse(JSON.parse(d.text));
    if (r.success) out.set(r.data.name, { ...r.data, retired: d.status !== "active", born: d.born });
  }
  return out;
});

/** An invented type by its item name, retired ones too. */
export const madeWeapon = (name: string): MadeWeapon | undefined => MADE().get(name);
/** Every invented type still made, by id. */
export const madeWeapons = (): MadeWeapon[] => [...MADE().values()].filter((w) => !w.retired);
