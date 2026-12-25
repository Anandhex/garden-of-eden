import { catalog } from "../../catalog/catalog.js";
import { madeWeapons, WEAPON_TYPE, WeaponKindSchema, type WeaponKind } from "../../catalog/weapons.js";
import { knob } from "../../catalog/tuning.js";
import { rollDie, type Rng } from "../dice.js";
import { nameLikeness, NAME_CLONE } from "../invent/gate.js";
import { ITEM_TIERS, ITEMS } from "../items.js";

/**
 * Inventing a type of weapon (N130): a smith takes a **base type** (sword, dagger, spear, club, hammer), a **material** and a **name**, and
 * the game works out the rest. The base gives how it is held and what it hits for; the material moves its edge, its usual tier, how long it
 * lasts and its price; the smith's own roll (d20 + twice their smithing) says whether the design is sound, fine or a stroke of genius, or comes
 * to nothing. No one can type in a strength.
 */

export interface Base {
  id: string;
  label: string;
  /** The game's own weapon of this type (game/items.ts). */
  like: string;
  /** Loads of metal in one, smithing to make it, and the hours. */
  parts: number;
  level: number;
  hours: number;
  /** What smiths call their own kinds of it. */
  nouns: readonly string[];
}

export const BASES: readonly Base[] = [
  { id: "dagger", label: "Dagger", like: "dagger", parts: 2, level: 2, hours: 2, nouns: ["dirk", "poniard", "long knife"] },
  { id: "sword", label: "Sword", like: "iron sword", parts: 4, level: 3, hours: 4, nouns: ["falchion", "broadsword", "backsword"] },
  { id: "spear", label: "Spear", like: "spear", parts: 2, level: 2, hours: 3, nouns: ["glaive", "partisan", "boar spear"] },
  { id: "club", label: "Club", like: "cudgel", parts: 2, level: 2, hours: 2, nouns: ["mace", "morning star", "war club"] },
  { id: "hammer", label: "Hammer", like: "forge hammer", parts: 5, level: 4, hours: 5, nouns: ["war hammer", "maul", "pole hammer"] },
];

export interface Material {
  id: string;
  label: string;
  /** What goes into a piece of `parts` loads. */
  inputs(parts: number): Record<string, number>;
  /** Added to the damage die and to the usual tier. */
  edge: number;
  step: number;
  /** Times the base's hits before it breaks, and its value. */
  lasts: number;
  worth: number;
  /** Smithing above the base's. */
  level: number;
  metal: string;
  words: string;
}

const half = (n: number) => Math.max(1, Math.round(n / 2));

export const MATERIALS: readonly Material[] = [
  { id: "iron", label: "Iron", inputs: (p) => ({ "iron ore": p }), edge: 0, step: 0, lasts: 1, worth: 1, level: 0, metal: "#7f868d", words: "plain and sound" },
  { id: "bronze", label: "Bronze", inputs: (p) => ({ "copper ore": half(p), "tin ore": Math.max(1, p - half(p)) }), edge: 0, step: -1, lasts: 1.5, worth: 1.05, level: 0, metal: "#a8763e", words: "a lower grade, but it lasts" },
  { id: "steel", label: "Steel", inputs: (p) => ({ "iron ore": p, coal: half(p) }), edge: 1, step: 1, lasts: 1.2, worth: 1.7, level: 1, metal: "#bcc4cc", words: "a keener edge" },
  { id: "silver", label: "Silver", inputs: (p) => ({ "iron ore": half(p), "silver ore": half(p) }), edge: -1, step: 2, lasts: 0.6, worth: 2.2, level: 1, metal: "#dde1e6", words: "high and handsome, but soft" },
  { id: "wyvern", label: "Wyvern scale", inputs: (p) => ({ "iron ore": p, "wyvern scale": 1 }), edge: 2, step: 2, lasts: 1.6, worth: 3.5, level: 1, metal: "#4c6152", words: "nothing cuts like it" },
];

export const baseById = (id: string): Base | undefined => BASES.find((b) => b.id === id);
export const materialById = (id: string): Material | undefined => MATERIALS.find((m) => m.id === id);

/** Smithing it takes to work a base in a material. */
export const levelFor = (b: Base, m: Material): number => Math.min(5, b.level + m.level);

/** d20 + 2 × smithing: under this a design comes to nothing; at these it is fine, or a stroke of genius. */
export const SOUND_AT = knob("arms.sound_at", 12, [0, 30], "A new weapon type's roll (d20 + twice the smith's smithing) under this comes to nothing.", { int: true });
export const FINE_AT = knob("arms.fine_at", 22, [0, 40], "A new weapon type's roll at which the design is fine.", { int: true });
export const GENIUS_AT = knob("arms.genius_at", 28, [0, 40], "A new weapon type's roll at which the design is a stroke of genius.", { int: true });

/** How a design comes out: null when it comes to nothing. */
export function rollDesign(level: number, rng: Rng): 0 | 1 | 2 | null {
  const roll = rollDie(rng, 20) + 2 * level;
  return roll < SOUND_AT() ? null : roll >= GENIUS_AT() ? 2 : roll >= FINE_AT() ? 1 : 0;
}

export const FINISH_WORDS = ["sound", "fine", "a stroke of genius"] as const;
const FINISH = [
  { edge: 0, lasts: 1, worth: 1 },
  { edge: 0, lasts: 1.2, worth: 1.2 },
  { edge: 1, lasts: 1.4, worth: 1.5 },
] as const;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export type Strength = Pick<WeaponKind, "value" | "tier" | "die" | "skill" | "durability" | "inputs" | "minLevel" | "hours" | "like" | "metal">;

/** What a base in a material comes to. Never worth less than a quarter over what goes into it, so the work is always paid. */
export function strengthOf(b: Base, m: Material, finish: 0 | 1 | 2 = 0): Strength {
  const def = ITEMS[b.like]!;
  const f = FINISH[finish];
  const inputs = m.inputs(b.parts);
  const cost = Object.entries(inputs).reduce((n, [item, q]) => n + ITEMS[item]!.value * q, 0);
  return {
    like: b.like,
    metal: m.metal,
    value: Math.max(Math.round(def.value * m.worth * f.worth), Math.ceil(cost * 1.25)),
    tier: ITEM_TIERS[clamp(ITEM_TIERS.indexOf(def.tier) + m.step, 0, ITEM_TIERS.length - 1)]!,
    die: clamp(def.weapon!.die + m.edge + f.edge, 3, 12),
    skill: def.weapon!.skill,
    durability: Math.round(def.durability! * m.lasts * f.lasts),
    inputs,
    minLevel: levelFor(b, m),
    hours: b.hours,
  };
}

/** A name as the item keys want it: lower case, single spaces. */
export const tidyName = (name: string): string => name.trim().toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ");
export const idOf = (name: string): string => name.replace(/[^\p{L}\d]+/gu, "_").replace(/^_+|_+$/g, "");

/** Why a name can't be used, or null when it can. */
export function badName(name: string): string | null {
  if (name.length < 3 || name.length > 30) return "A name is 3 to 30 letters long.";
  if (!/^\p{L}[\p{L}' -]*\p{L}$/u.test(name)) return "A name is letters, spaces, hyphens and apostrophes only.";
  if (ITEMS[name]) return `There is already such a thing as "${name}".`;
  if (catalog.any(WEAPON_TYPE, idOf(name))) return `Somebody has already made a "${name}".`;
  const near = [...Object.keys(ITEMS).filter((n) => ITEMS[n]!.weapon), ...madeWeapons().map((w) => w.name)].find((n) => nameLikeness(n, name) >= NAME_CLONE());
  return near ? `"${name}" is too like "${near}", which people already know.` : null;
}

export interface Invention {
  base: Base;
  material: Material;
  name: string;
  finish: 0 | 1 | 2;
  by: { id: string; name: string };
  from: { kingdom: string | null; place: string | null; placeName: string };
  /** What it came from, in words. */
  cause: string;
}

/** Put a new type in the world's catalog. The name has passed `badName`. */
export function addWeapon(v: Invention, day: number): WeaponKind {
  const s = strengthOf(v.base, v.material, v.finish);
  const kind = WeaponKindSchema.parse({
    id: idOf(v.name),
    name: v.name,
    base: v.base.id,
    material: v.material.id,
    finish: v.finish,
    ...s,
    by: v.by,
    from: { kingdom: v.from.kingdom, place: v.from.place },
    about: `A ${v.base.label.toLowerCase()} of ${v.material.label.toLowerCase()}, ${v.by.name}'s design, first made in ${v.from.placeName} on day ${day}.`.slice(0, 200),
  } satisfies WeaponKind);
  catalog.put({ type: WEAPON_TYPE, id: kind.id, data: kind, origin: "derived", parent: `item:${kind.like}`, cause: v.cause }, day, v.by.id === "player" ? "player" : "smith", `invented by ${v.by.name}`);
  return kind;
}
