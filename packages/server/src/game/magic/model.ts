import { landLike } from "@garden-of-eden/shared";
import { z } from "zod";
import { catalogJson, memoCatalog } from "../../catalog/catalog.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { unitFor } from "../dice.js";
import type { Realm } from "../realm/types.js";
import { policyAt } from "../realm/policy.js";
import { placeMagic } from "./places.js";

/**
 * Magic (N51) as data and rules. A person's **gift** (0 none, 1 faint, 2 real, 3 strong, 4 great) is on their row (`people.gift`, JSON
 * with the schools they've learned to a rank, who taught them, whether it has shown, whether they hide it, and corruption from forbidden
 * schools); most are 0 and never know. Schools and spells are `data/magic/*.json`. Each kingdom has a law per school (`magic:<school>`:
 * licensed, taxed, crown, banned, burned); a school's spells share its policy key (all four elements are `elemental`).
 */
/** `people`: a school that is another people's own (N54): only one of them teaches it (runes, elven songs, shamans' spirit-calling, dragon magic). */
const SchoolSchema = z.object({ id: z.string(), words: z.string(), forbidden: z.boolean(), policy: z.string(), strongAt: z.array(z.string()), people: z.string().optional() });
const SpellSchema = z.object({
  id: z.string(),
  name: z.string(),
  school: z.string(),
  rank: z.number().int().min(1).max(4),
  cost: z.object({ mp: z.number().min(0), minutes: z.number().min(0), risk: z.number().min(0).max(1), reagents: z.array(z.object({ item: z.string(), qty: z.number().int().min(1) })).optional() }),
  effect: z.object({ kind: z.enum(["heal", "cure", "damage", "shield", "reveal", "charm", "scry", "grow", "calm_beast", "raise_dead", "curse", "ward_place", "illusion"]), magnitude: z.number(), duration: z.number().optional() }),
});
export type School = z.infer<typeof SchoolSchema>;
export type Spell = z.infer<typeof SpellSchema>;

// N95: the catalog's "magic" entries (schools, spells), parsed again only when the catalog changes.
const load = <T>(id: string, schema: z.ZodType<T>): T => schema.parse(catalogJson("magic", id));
const SCHOOLS = memoCatalog((): School[] => load("schools", z.object({ schools: z.array(SchoolSchema) })).schools);
const SPELLS = memoCatalog((): Spell[] => {
  const list = load("spells", z.object({ spells: z.array(SpellSchema) })).spells;
  const known = new Set(schools().map((s) => s.id));
  for (const sp of list) if (!known.has(sp.school)) throw new Error(`spell ${sp.id}: no school "${sp.school}"`);
  return list;
});
export const schools = (): School[] => SCHOOLS();
export function spells(): Spell[] {
  return SPELLS();
}
export const schoolById = (id: string): School | undefined => schools().find((s) => s.id === id);
export const spellById = (id: string): Spell | undefined => spells().find((s) => s.id === id);
/** A people's own school (N51 peoples' magic): the dwarves' runes, the elves' songs, the orc shamans', dragon magic. */
export const schoolOfPeople = (species: string | null | undefined): School | undefined => (species ? schools().find((s) => s.people === species) : undefined);

/** Check spell data (check-npcs): every spell's school exists and its numbers are in range. Returns problems. */
export function checkSpells(raw: unknown): string[] {
  const r = z.object({ spells: z.array(SpellSchema) }).safeParse(raw);
  if (!r.success) return r.error.issues.map((i) => `spells.${i.path.join(".")}: ${i.message}`);
  const known = new Set(schools().map((s) => s.id));
  return r.data.spells.filter((s) => !known.has(s.school)).map((s) => `spell ${s.id}: no school "${s.school}"`);
}

export interface Gift {
  gift: number;
  schools: Record<string, number>;
  shown?: number;
  teacher?: string;
  hidden?: boolean;
  corruption?: number;
  /** A hedge witch, a court wizard, a battle mage: what they are to their place. */
  role?: MageRole;
  /** The day they last read a forbidden book (N51 rogues): a rank a year comes of it, as far as their gift goes. */
  book?: number;
  /** The coven they are sworn to (N51 cults), if any. */
  coven?: string;
}
/** What a mage is to their place: a village's hedge witch (or a people's wise one), a crown's court wizard, a battle mage, a mages' guild member, or a rogue who works a forbidden art in secret (N51 rogues: game/magic/rogue.ts). */
export type MageRole = "hedge" | "court" | "battle" | "guild" | "rogue";

export function giftOf(r: Pick<PersonRow, "gift">): Gift | null {
  if (!r.gift) return null;
  try {
    return JSON.parse(r.gift) as Gift;
  } catch {
    return null;
  }
}
export const giftCell = (g: Gift): string => JSON.stringify(g);

/** The gift someone is born with: rare, likelier for a gifted parent's child. About 1 in 30 has some, 1 in 2,000 a great one. */
export function rollGift(seed: number, id: string, parentGift = 0): number {
  const u = unitFor(seed, "gift", id) / (1 + parentGift * 1.5);
  return u < 0.0005 ? 4 : u < 0.003 ? 3 : u < 0.01 ? 2 : u < 0.035 ? 1 : 0;
}

/** A school's law where someone stands. */
export const lawOfSchool = (realm: Realm, site: string, school: string, day: number): string => policyAt(realm, site, `magic:${schoolById(school)?.policy ?? school}`, day);
/** Is casting a school a crime here (banned, or burned)? */
export const forbiddenHere = (realm: Realm, site: string, school: string, day: number): boolean => {
  const law = lawOfSchool(realm, site, school, day);
  return law === "banned" || law === "burned";
};

/** How strong magic is at a place, 0.5..2: its buildings and land for the school, a dungeon near, and its ley stones and cursed ruins. */
export function magicAt(realm: Realm, site: string, school: string): number {
  const s = realm.settlements[site];
  if (!s) return 1;
  const sc = schoolById(school);
  let m = 1;
  for (const k of sc?.strongAt ?? []) if ((s.buildings as Record<string, number>)[k] || s.terrain === k || landLike(s.terrain) === k) m += 0.3;
  if (Object.values(realm.dungeons).some((d) => d.near === site)) m += 0.2;
  m += placeMagic(realm, site, school);
  return Math.max(0.5, Math.min(2, m));
}

export interface MagicState {
  /** Figures who are mages: their schools and what they are (court wizard, battle mage). */
  mages: Record<string, { schools: Record<string, number>; role: MageRole; kingdom?: string }>;
  /** The court wizards' divinations: what they foresaw, for whom, when. */
  divinations: Array<{ kingdom: string; wizard: string; means: string; why: string; day: number }>;
  /** Enchanted items by notable id (N51 magical things: game/magic/enchant.ts). */
  enchanted?: Record<string, { kind: string; school: string; power: number; by: string; byName: string; day: number; site?: string }>;
  /** Guild mages hired by a crown for its war (N51 hiring: game/magic/hire.ts): townsfolk by row id, paid to the guild, serving until a day. */
  hired?: Hire[];
  /** Rogue mages by row id (N51 rogues: game/magic/rogue.ts): where, the forbidden school, since when, and whether they're known. */
  rogues?: Record<string, Rogue>;
  /** Covens: the cults a rogue gathers round a forbidden art (N51 cults). */
  covens?: Coven[];
  /** The last few casts townsfolk chose through the action menu (N38 `cast`), for the admin page. */
  casts?: NpcCastLog[];
}

export interface Rogue {
  name: string;
  site: string;
  school: string;
  since: number;
  /** How they came to it: a forbidden book, or forbidden casting that took them over (corruption). */
  how: "book" | "corruption";
  /** The day it came out (a rite seen, a cast witnessed), if it has. */
  known?: number;
  /** Dead, gone, or burned: the day, and how. */
  ended?: { day: number; how: string };
}

export interface Coven {
  id: string;
  name: string;
  site: string;
  /** The rogue who leads it (a row id) and the art it works. */
  leader: string;
  leaderName: string;
  school: string;
  /** Sworn townsfolk (row ids, the leader first). */
  members: string[];
  founded: number;
  rites: number;
  /** The day a rite was seen and the coven came out. */
  found?: number;
  ended?: { day: number; how: string };
}

export interface NpcCastLog {
  who: string;
  name: string;
  spell: string;
  site: string;
  day: number;
  target?: string;
  ok: boolean;
  /** It was seen where the art is a crime: a sorcery case. */
  seen?: boolean;
}

/** The forbidden schools (necromancy and blood): a lasting price, and a rogue's art. */
export const isForbiddenSchool = (school: string): boolean => schoolById(school)?.forbidden === true;

export interface Hire {
  /** The party that pays ("k:<kingdom>"), the war, the guild that sent them. */
  party: string;
  war: string;
  guild: string;
  /** The guild members who went (row ids), their names for the page. */
  rows: string[];
  names: string[];
  wage: number;
  day: number;
  until: number;
}

/** Guild mages serving a party in a war today. */
export function hiredMagesFor(realm: Realm, party: string, day: number): number {
  return (peekMagic(realm)?.hired ?? []).filter((h) => h.party === party && h.until >= day).reduce((a, h) => a + h.rows.length, 0);
}
export function magicOf(realm: Realm): MagicState {
  const soc = (realm.society ??= {});
  return (soc.magic ??= { mages: {}, divinations: [] }) as MagicState;
}
export const peekMagic = (realm: Realm): MagicState | undefined => realm.society?.magic as MagicState | undefined;

/** A battle mage's worth to a side (N51 decision 9): +8% each, never more than +15% in all. `hired`: guild mages paid to fight with it. */
export function mageBonus(realm: Realm, fighters: ReadonlyArray<{ id: string; items?: string[] | undefined }>, hired = 0): number {
  const st = peekMagic(realm);
  const m = st?.mages ?? {};
  const n = fighters.filter((f) => m[f.id]?.role === "battle").length;
  // A fighter bearing something enchanted counts half a battle mage (N51 magical things), inside the same cap.
  const ench = st?.enchanted ?? {};
  const e = fighters.filter((f) => m[f.id]?.role !== "battle" && (f.items ?? []).some((id) => !!ench[id])).length;
  return 1 + Math.min(0.15, 0.08 * (n + hired) + 0.04 * e);
}
