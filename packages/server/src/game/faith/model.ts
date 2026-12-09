import { fromCrowd } from "../realm/crowd.js";
import { readFileSync } from "node:fs";
import { z } from "zod";
import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { seededRng, unitFor } from "../dice.js";
import { cultureOfKingdom } from "../culture/model.js";
import { foundFaction, join } from "../realm/factions.js";
import type { Figure, Kingdom, Realm, RealmFaction } from "../realm/types.js";
import { bornPiety } from "./piety.js";

/**
 * Belief (N50). A faith is a realm faction of kind `order` (an established church, one a kingdom) or `cult` (a small, often secret faith),
 * with a **creed** of tenets (`data/tenets/tenets.json`: each a few small score parts on the action menu, how its seers read an omen, and who
 * listens to its preachers), a deity, a holy site (the temple at its seat) and its festival (the season's festival day there). Kept in
 * `realm.society.faith`. Every person has a faith and a devotion (`people.faith`: `{ faith, devotion }`), from their place at first, from
 * their mother at birth, and by conversion after.
 */
const TenetSchema = z.object({ id: z.string(), words: z.string(), parts: z.record(z.string(), z.number().min(-0.3).max(0.3)), reading: z.string(), listens: z.string() });
export type Tenet = z.infer<typeof TenetSchema>;
let TENETS: Tenet[] | null = null;
export function tenets(): Tenet[] {
  return (TENETS ??= z.object({ tenets: z.array(TenetSchema) }).parse(JSON.parse(readFileSync(new URL("../../data/tenets/tenets.json", import.meta.url), "utf8"))).tenets);
}
export const tenetById = (id: string): Tenet | undefined => tenets().find((t) => t.id === id);

export interface Faith {
  id: string;
  tenets: string[];
  deity: string;
  /** The holy site (its seat). */
  holy: string | null;
  founded: number;
  /** A great church (N76 step 5): seated at a holy city, with a branch (a bishop) at each other crown's capital: the kingdoms it was made for. */
  great?: string[];
  /** A faith that split from another (N76 step 5): the church it broke from, the tenet it dropped and the one it took. */
  reformOf?: { from: string; dropped: string; took: string };
}

export interface Omen {
  id: string;
  day: number;
  kind: string;
  at: string | null;
  text: string;
}

export interface Reading {
  omen: string;
  /** What the seer says it means: "war", "peace", "purge", "repent", "order", "uprising", "harvest". */
  means: string;
  seer: string;
  faith: string | null;
  kingdom: string;
  day: number;
}

export interface FaithState {
  faiths: Record<string, Faith>;
  omens: Omen[];
  readings: Reading[];
  /** Missionaries on their way: a cult's member bound for another place, and when they get there. */
  missions: Array<{ faith: string; who: string; from: string; to: string; arrives: number; done?: boolean }>;
  next: number;
  /** The player's standing with each faith and the last day of their acts (game/faith/player.ts). */
  player?: import("./player.js").PlayerFaith;
}

export function faithOf(realm: Realm): FaithState {
  const soc = (realm.society ??= {});
  return (soc.faith ??= { faiths: {}, omens: [], readings: [], missions: [], next: 0 }) as FaithState;
}
export const peekFaith = (realm: Realm): FaithState | undefined => realm.society?.faith as FaithState | undefined;

const DEITIES = ["the Lantern", "the Mother of Wells", "the Grey Judge", "the Sower", "the Hollow King", "the Twin Flames", "the Old Oak", "the Quiet Star"];

/** A person's faith and devotion (0..1), or null before their place gives them one. */
/** Cells read before (there are few: a faith and a devotion in hundredths), so a place's faith day does not parse every believer's. */
const beliefs = new Map<string, { faith: string; devotion: number } | null>();
export function beliefOf(r: Pick<PersonRow, "faith">): { faith: string; devotion: number } | null {
  if (!r.faith) return null;
  let b = beliefs.get(r.faith);
  if (b === undefined) {
    try {
      b = JSON.parse(r.faith) as { faith: string; devotion: number };
    } catch {
      b = null;
    }
    if (beliefs.size > 20_000) beliefs.clear();
    beliefs.set(r.faith, b);
  }
  // A copy: callers may change it.
  return b && { ...b };
}
export const beliefCell = (faith: string, devotion: number): string => JSON.stringify({ faith, devotion: Math.round(Math.max(0, Math.min(1, devotion)) * 100) / 100 });

/** Faith factions living now. */
export const faithFactions = (realm: Realm): RealmFaction[] => Object.values(realm.factions).filter((f) => (f.kind === "order" || f.kind === "cult") && f.dissolved === undefined).sort((a, b) => a.id.localeCompare(b.id));

/**
 * The realm's faiths, made on its first day of them: each kingdom's church (an `order` seated at its capital, founded by a priest there or
 * the kingdom's most devout figure), and a cult or two in the towns, besides any order or cult the realm already had. Each gets its creed.
 */
export function ensureFaiths(realm: Realm, day: number): FaithState {
  const st = faithOf(realm);
  if (!config.society.belief) return st;
  // Cults are founded with the realm, not kept up by quota (N75 step 0, A6): one town had thirteen founded and dissolved in twenty years.
  const firstDay = Object.keys(st.faiths).length === 0;
  const used = new Set(Object.values(realm.factions).map((f) => f.leader));
  const founderAt = (site: string) =>
    Object.values(realm.figures)
      .filter((f) => f.alive && f.home === site && !f.talks && !f.away && !used.has(f.id) && Object.values(realm.settlements).every((s) => s.leader !== f.id))
      .sort((a, b) => Number(b.role === "priest") - Number(a.role === "priest") || a.id.localeCompare(b.id))[0];
  // N76 step 5: at the realm's making, human kingdoms of one culture family share a great church (the rest keep their own, below).
  const great = firstDay ? greatChurches(realm, day, used, founderAt) : new Map<string, string[]>();
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    // A kingdom born in play keeps its old kingdom's faith: it founds no church of its own while that one stands.
    if (churchOfKingdom(realm, k)) continue;
    // A crown whose capital an enemy holds founds no church there (it would found one every time it looked, its church's seat being the
    // enemy's now) until it has its capital back.
    if (realm.settlements[k.capital]?.kingdom !== k.id) continue;
    // A capital with nobody free to found it (a new people's kingdom has only its ruler) gets a priest of its own people.
    const founder =
      founderAt(k.capital) ??
      fromCrowd(realm, seededRng(Math.floor(unitFor(realm.seed, "church-founder", k.id) * 2 ** 31)), { role: "priest", home: k.capital, tier: "C", age: 45, species: k.species ?? "human" }, day, { site: k.capital, jobs: ["priest"], why: `founded the faith of ${k.name}`, ref: `church:${k.id}` });
    if (!founder) continue;
    used.add(founder.id);
    const fac = foundFaction(realm, seededRng(Math.floor(unitFor(realm.seed, "church", k.id) * 2 ** 31)), { kind: "order", founder, seat: k.capital, creed: "", why: `the faith of ${k.name}` }, day);
    delete fac.charter;
  }
  // A cult or two, in towns away from the capitals.
  const towns = Object.values(realm.settlements).filter((s) => !s.way && !s.abandoned && (s.kind === "town" || s.kind === "village") && !Object.values(realm.kingdoms).some((k) => k.capital === s.id)).sort((a, b) => a.id.localeCompare(b.id));
  const cults = faithFactions(realm).filter((f) => f.kind === "cult").length;
  for (let i = cults; firstDay && i < 2 && towns.length > 0; i++) {
    const s = towns[Math.floor(unitFor(realm.seed, "cult-town", i) * towns.length)]!;
    const founder = founderAt(s.id);
    if (!founder) continue;
    used.add(founder.id);
    const fac = foundFaction(realm, seededRng(Math.floor(unitFor(realm.seed, "cult", i) * 2 ** 31)), { kind: "cult", founder, seat: s.id, creed: "", why: "a revelation" }, day);
    delete fac.charter;
  }
  // Creeds for every faith without one: two tenets, an order leaning to obedience or charity, a cult to purity, liberation or ascetic ways.
  const all = tenets().map((t) => t.id);
  for (const f of faithFactions(realm)) {
    if (st.faiths[f.id]) continue;
    const lean = f.kind === "order" ? ["obedience", "charity", "mercy", "prosperity", "martial"] : ["purity", "liberation", "ascetic", "martial", "charity"];
    const first = lean[Math.floor(unitFor(realm.seed, "tenet1", f.id) * lean.length)]!;
    const rest = all.filter((t) => t !== first && !(first === "mercy" && t === "martial") && !(first === "martial" && t === "mercy"));
    const second = rest[Math.floor(unitFor(realm.seed, "tenet2", f.id) * rest.length)]!;
    const deity = DEITIES[Math.floor(unitFor(realm.seed, "deity", f.id) * DEITIES.length)]!;
    st.faiths[f.id] = { id: f.id, tenets: [first, second], deity, holy: f.seat, founded: day, ...(great.has(f.id) ? { great: great.get(f.id)! } : {}) };
    f.creed = `${tenetById(first)!.words}; ${tenetById(second)!.words}`;
  }
  return st;
}

/**
 * The church a kingdom has: an order seated in it or with a branch at its capital (a great church's bishop), else, for a kingdom born in
 * play (N64), the church of the kingdom it broke from (N76 step 5: it keeps that faith rather than founding one). Undefined when it has none.
 */
export function churchOfKingdom(realm: Realm, k: { id: string; capital: string; founded?: { from: string } | undefined }, depth = 0): RealmFaction | undefined {
  const own = faithFactions(realm).find((f) => f.kind === "order" && f.seat && (f.branches.includes(k.capital) || realm.settlements[f.seat]?.kingdom === k.id));
  if (own || depth >= 3 || !k.founded) return own;
  const from = realm.kingdoms[k.founded.from];
  return from && from.id !== k.id ? churchOfKingdom(realm, from, depth + 1) : undefined;
}

/** The faith a place's people are born into: the church of its kingdom, or a faith seated or with a branch there. */
export function faithOfPlace(realm: Realm, site: string): string | null {
  const s = realm.settlements[site];
  const here = faithFactions(realm).filter((f) => f.seat === site || f.branches.includes(site));
  const k = s?.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const church = k ? churchOfKingdom(realm, k) : faithFactions(realm).find((f) => f.kind === "order" && f.seat && realm.settlements[f.seat]?.kingdom === s?.kingdom);
  return (church ?? here.find((f) => f.kind === "order") ?? here[0] ?? faithFactions(realm).find((f) => f.kind === "order"))?.id ?? null;
}

/** Is this faith a great church: made for two or more kingdoms, seated in one with a branch at the others' capitals? */
export const isGreatChurch = (realm: Realm, faith: string): boolean => (peekFaith(realm)?.faiths[faith]?.great?.length ?? 0) >= 2;

/**
 * Great churches (N76 step 5, decision 6), made on the realm's first faith day: human kingdoms whose cultures share a tongue family share one
 * church, an `order` seated at the capital of the most devout of them (its holy city) with a branch, and a bishop (a priest of that capital),
 * at each of the others' capitals. Kingdoms of another family, and the other peoples', keep a church of their own (founded by the caller).
 * Returns each great church's kingdoms.
 */
function greatChurches(realm: Realm, day: number, used: Set<string | null>, founderAt: (site: string) => Figure | undefined): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const groups = new Map<string, Kingdom[]>();
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen || k.founded || (k.species && k.species !== "human") || realm.settlements[k.capital]?.kingdom !== k.id) continue;
    const family = cultureOfKingdom(realm, k.id)?.tongue.family;
    if (!family) continue;
    (groups.get(family) ?? groups.set(family, []).get(family)!).push(k);
  }
  for (const [family, ks] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (ks.length < 2 || ks.some((k) => churchOfKingdom(realm, k))) continue;
    // The holy city: the capital of the most devout of them.
    const holy = [...ks].sort((a, b) => bornPiety(realm, b) - bornPiety(realm, a) || a.id.localeCompare(b.id))[0]!;
    const founder = founderAt(holy.capital) ?? priestAt(realm, holy, day, `the great church of the ${family} kingdoms`);
    if (!founder) continue;
    used.add(founder.id);
    const fac = foundFaction(realm, seededRng(Math.floor(unitFor(realm.seed, "great-church", family) * 2 ** 31)), { kind: "order", founder, seat: holy.capital, creed: "", why: `the faith ${ks.map((k) => k.name).join(" and ")} share` }, day);
    delete fac.charter;
    for (const k of ks) {
      if (k.id === holy.id) continue;
      const bishop = priestOf(realm, k, used) ?? priestAt(realm, k, day, `a bishop of ${fac.name}`);
      if (bishop) {
        used.add(bishop.id);
        join(realm, bishop, fac);
        bishop.role = "priest";
      }
      fac.branches = [...new Set([...fac.branches, k.capital])];
    }
    out.set(fac.id, ks.map((k) => k.id));
  }
  return out;
}

/** A priest of a kingdom's capital who heads nothing yet. */
function priestOf(realm: Realm, k: Kingdom, used: Set<string | null>): Figure | undefined {
  return Object.values(realm.figures)
    .filter((f) => f.alive && f.home === k.capital && f.role === "priest" && !f.talks && !f.away && !used.has(f.id) && Object.values(realm.factions).every((x) => x.leader !== f.id))
    .sort((a, b) => a.id.localeCompare(b.id))[0];
}

/** A priest of the kingdom's capital raised from its people (everyone new is one of the place's own, never made for the scene). */
function priestAt(realm: Realm, k: Kingdom, day: number, why: string): Figure | undefined {
  return fromCrowd(realm, seededRng(Math.floor(unitFor(realm.seed, "priest-at", k.id, why) * 2 ** 31)), { role: "priest", home: k.capital, tier: "C", age: 45, species: k.species ?? "human" }, day, { site: k.capital, jobs: ["priest"], why, ref: `bishop:${k.id}:${why.length}` }) ?? undefined;
}

/** The tenets of a person's faith, with their devotion, for the menu. */
export function tenetsOf(realm: Realm, r: Pick<PersonRow, "faith">): { tenets: string[]; devotion: number; faith: string } | null {
  const b = beliefOf(r);
  const f = b ? peekFaith(realm)?.faiths[b.faith] : undefined;
  return b && f ? { tenets: f.tenets, devotion: b.devotion, faith: b.faith } : null;
}
