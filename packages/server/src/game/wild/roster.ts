import { readdirSync, readFileSync } from "node:fs";
import { z } from "zod";
import { ITEMS } from "../items.js";
import { QUEST_TIERS } from "../levels.js";
import { GROUPS } from "../ecology/model.js";
import { peopleOf } from "../../world/species.js";

/**
 * The wild's roster (N79 decision 4): every kind that lives out in the land, one file each in `data/wild/kinds/`. A kind says
 * what it is (game, predator, fish, serpent, monster, undead, mystical), how it is tracked (a **herd** of named counts, a
 * **band** of beast rows, a **water**'s shoal), where it lives (terrains, and features it can't do without), how many a cell
 * that suits it holds, and what it leaves. Herds and waters share out an N60 stock (`stock`), so the ecology's tuned numbers
 * stay the truth and the roster says which named herd they are. Adding a kind is adding a file.
 */
const TERRAINS = ["valley", "hills", "forest", "plains", "coast", "marsh"] as const;
export const FEATURES = ["river", "stream", "lake", "marsh", "coast", "water", "peaks", "caves", "oldwood", "barrow", "deep"] as const;
export type Feature = (typeof FEATURES)[number];
export const WATER_KINDS = ["river", "stream", "lake", "marsh", "coast"] as const;
export type WaterKind = (typeof WATER_KINDS)[number];
export const KIND_GROUPS = ["game", "predator", "fish", "serpent", "monster", "undead", "mystical"] as const;

export const KindSchema = z
  .object({
    id: z.string().regex(/^[a-z_]+$/),
    name: z.string().min(1),
    plural: z.string().min(1),
    group: z.enum(KIND_GROUPS),
    /** herd: named counts (game that is hunted but doesn't act); band: beast rows with ids (anything that hunts or raids); water: a shoal in a water. */
    tracked: z.enum(["herd", "band", "water"]),
    /** The people (data/peoples) its members are, when one becomes a row. Required for a band. */
    species: z.string().optional(),
    /** The fight template (data/creatures) for when one is met. */
    creature: z.string().optional(),
    /** The N60 stock it is part of (its herds share that stock out). */
    stock: z.enum(GROUPS as unknown as [string, ...string[]]).optional(),
    /** How well each terrain suits it, 0..1 (missing: 0). */
    terrains: z.partialRecord(z.enum(TERRAINS), z.number().min(0).max(1)),
    /** The waters it lives in (fish, seals). */
    waters: z.array(z.enum(WATER_KINDS)).optional(),
    /** Features a cell must have for it to live there. */
    needs: z.array(z.enum(FEATURES)).optional(),
    /** 0..1: how far it keeps from people (1: never in land a place works). */
    avoidsPeople: z.number().min(0).max(1),
    /** Herds, bands or shoals a cell that suits it fully holds, on average. */
    perCell: z.number().min(0),
    /** Members of one herd, band or shoal at its making. */
    size: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
    tier: z.enum(QUEST_TIERS),
    /** At most this many in the realm (the rare ones). */
    realmMax: z.number().int().min(1).optional(),
    /** It hunts or raids people, flocks and roads. */
    raids: z.boolean(),
    /** The people whose homes send it out (a goblin warband from the goblin warrens). */
    source: z.string().optional(),
    /** Members who stand out: the share of bands with a shaman, and the people its chief is (a hobgoblin over goblins). */
    roles: z.object({ shaman: z.number().min(0).max(1).optional(), chief: z.string().optional() }).strict().optional(),
    products: z.array(z.string()),
    lore: z.string(),
  })
  .strict();
export type WildKind = z.infer<typeof KindSchema>;

const DIR = new URL("../../data/wild/kinds/", import.meta.url);
let cached: Record<string, WildKind> | null = null;

/** Every kind, by id (sorted by file name, so the order never depends on the disk). */
export function roster(dir: URL = DIR): Record<string, WildKind> {
  if (cached && dir === DIR) return cached;
  const out: Record<string, WildKind> = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const r = KindSchema.safeParse(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
    if (!r.success) throw new Error(`data/wild/kinds/${f}: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    if (`${r.data.id}.json` !== f) throw new Error(`data/wild/kinds/${f}: id "${r.data.id}" doesn't match the file name`);
    out[r.data.id] = r.data;
  }
  if (dir === DIR) cached = out;
  return out;
}

export const kindOf = (id: string): WildKind | undefined => roster()[id];
export const kindsList = (): WildKind[] => Object.values(roster());

/** What is wrong with the roster, as lines (empty: all good). `creatures`: the fight template ids. */
export function checkRoster(kinds: Record<string, WildKind>, creatures: string[]): string[] {
  const bad: string[] = [];
  for (const k of Object.values(kinds)) {
    const at = `data/wild/kinds/${k.id}.json`;
    if (k.species && !peopleOf(k.species)) bad.push(`${at}: no people "${k.species}" in data/peoples/`);
    if (k.creature && !creatures.includes(k.creature)) bad.push(`${at}: no fight template "${k.creature}"`);
    if (k.tracked === "band" && !k.species) bad.push(`${at}: a band needs a species (its members are rows)`);
    if (k.tracked === "water" && !(k.waters && k.waters.length > 0)) bad.push(`${at}: a fish needs waters`);
    if (k.tracked !== "band" && !k.stock) bad.push(`${at}: a herd or shoal shares out an N60 stock`);
    if (k.source && !peopleOf(k.source)) bad.push(`${at}: source "${k.source}" is not a people`);
    if (k.roles?.chief && !peopleOf(k.roles.chief)) bad.push(`${at}: chief "${k.roles.chief}" is not a people`);
    if (k.size[1] < k.size[0]) bad.push(`${at}: size max below min`);
    if (Object.values(k.terrains).every((v) => !v)) bad.push(`${at}: lives nowhere`);
    for (const p of k.products) if (!ITEMS[p]) bad.push(`${at}: "${p}" is not an item (game/items.ts)`);
  }
  return bad;
}
