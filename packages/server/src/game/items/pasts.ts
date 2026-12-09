import { config } from "../../config.js";
import type { NotableRow } from "../../store/notableStore.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import type { Dungeon, Realm, Settlement } from "../realm/types.js";

/**
 * Hoards and ruins with histories (N43 rest). Each dungeon and each fallen or abandoned place carries a past made once and kept in
 * `realm.pasts`: who built it, what it was, how it fell and when, tied to the realm's own record where there is one (the war that
 * sacked it, the news that emptied a place, the kingdom whose crown raised it), and what was laid by in it (its hoard, and notable items
 * lost there, found by `relicsAt`). Made by hashed dice from the seed and the place, so a replay tells the same story.
 */
export interface PlacePast {
  key: string;
  /** What it was: a mine, a temple, a stronghold, a tomb, a vault, or the village it was. */
  was: string;
  builtBy: string;
  builtAt: number;
  /** How it came to its end, the day, and the war or settlement the realm's record ties it to. */
  fell: string;
  fellAt: number;
  war?: string;
  kingdom?: string;
  /** What was laid by there: its worth in copper and what it was. */
  hoard?: { what: string; worth: number };
  made: number;
}

export const PAST = { sweepEvery: 7, yearsMin: 25, yearsSpan: 260 } as const;

export const pastsOf = (realm: Realm): Record<string, PlacePast> => ((realm.pasts ??= {}) as Record<string, PlacePast>);

const WAS = ["mine", "temple", "stronghold", "tomb", "vault", "watchtower"] as const;
const HOARDS = ["a founder's strongbox and plate", "the tithes of a hundred harvests", "a cache of coin and old coin-moulds", "the plunder of a long-ago raid", "relics gathered from the temple's dead", "a lord's war-chest, never spent"];
const FALLS = ["the seam ran dry and it was left", "a plague emptied it", "an earth-shaking closed its upper halls", "raiders put its keepers to the sword", "its own guardians turned on the builders", "it was cursed after a broken oath, and abandoned"];

const pickOf = <T>(realm: Realm, list: readonly T[], ...keys: Array<string | number>): T => list[Math.floor(unitFor(realm.seed, ...keys) * list.length)]!;
const kingdomOfPlace = (realm: Realm, s: Settlement | undefined) => (s?.kingdom ? realm.kingdoms[s.kingdom] : undefined);

/** A war that ended, of this kingdom, with a battle at `at` (a sacking) if there was one, else the latest of its ended wars. */
function warOf(realm: Realm, kingdom: string | undefined, at?: string) {
  const mine = realm.wars.filter((w) => w.end !== undefined && (w.attackers.includes(`k:${kingdom}`) || w.defenders.includes(`k:${kingdom}`)));
  return (at ? mine.find((w) => w.battles.some((b) => b.at === at)) : undefined) ?? [...mine].sort((a, b) => (b.end ?? 0) - (a.end ?? 0))[0];
}

function dungeonPast(realm: Realm, d: Dungeon, day: number): PlacePast {
  const s = realm.settlements[d.near];
  const k = kingdomOfPlace(realm, s);
  const was = pickOf(realm, WAS, "past-was", d.id);
  const ago = PAST.yearsMin + Math.floor(unitFor(realm.seed, "past-ago", d.id) * PAST.yearsSpan);
  const builders = [...(k ? [`the old crown of ${k.name}`, `a lord of ${k.name} whose line is long gone`] : []), "dwarves, before the kingdoms", "a sorcerer nobody now names", "an order of monks"];
  const war = k && unitFor(realm.seed, "past-war", d.id) < 0.5 ? warOf(realm, k.id, d.near) : undefined;
  return {
    key: `dungeon:${d.id}`,
    was,
    builtBy: pickOf(realm, builders, "past-by", d.id),
    builtAt: day - ago * config.daysPerYear,
    fell: war ? `it was stormed in the war over ${war.cause}` : pickOf(realm, FALLS, "past-fell", d.id),
    fellAt: war ? (war.end ?? war.start) : day - Math.floor(unitFor(realm.seed, "past-fell-at", d.id) * (ago - 5) * config.daysPerYear),
    ...(war ? { war: war.id } : {}),
    ...(k ? { kingdom: k.id } : {}),
    hoard: { what: pickOf(realm, HOARDS, "past-hoard", d.id), worth: d.treasure },
    made: day,
  };
}

function ruinPast(realm: Realm, s: Settlement, day: number): PlacePast {
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const why = [...realm.news].reverse().find((n) => n.at === s.id && ["retaken", "fell", "abandoned", "sacked", "raid", "siege"].includes(n.kind)) ?? [...realm.news].reverse().find((n) => n.at === s.id);
  const war = warOf(realm, k?.id, s.id);
  const sacked = war?.battles.some((b) => b.at === s.id) ? war : undefined;
  const fell = s.fallen ? `overrun by a ${s.fallen.to}: ${s.fallen.how}` : sacked ? `sacked in the war over ${sacked.cause}` : why ? why.text : "its people drifted away";
  return {
    key: `ruin:${s.id}`,
    was: `the ${s.kind} of ${s.name}`,
    builtBy: s.founded?.by ? `${s.founded.by}, who founded it` : k ? `the people of ${k.name}` : "its first settlers",
    builtAt: s.founded?.day ?? day - (PAST.yearsMin + Math.floor(unitFor(realm.seed, "past-ago", s.id) * PAST.yearsSpan)) * config.daysPerYear,
    fell,
    fellAt: s.fallen?.day ?? s.ruinSince ?? why?.day ?? day,
    ...(sacked ? { war: sacked.id } : {}),
    ...(k ? { kingdom: k.id } : {}),
    ...(s.stores && s.stores.coin > 0 ? { hoard: { what: "the stores of the gang that held it", worth: s.stores.coin } } : {}),
    made: day,
  };
}

/** A dungeon's or a ruin's past (`dungeon:<id>` or `ruin:<id>`): kept once made. Null for a key with no such place, or a place that is no ruin. */
export function pastOf(realm: Realm, key: string, day: number): PlacePast | null {
  const kept = pastsOf(realm)[key];
  if (kept) return kept;
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  const made = kind === "dungeon" ? (realm.dungeons[id] ? dungeonPast(realm, realm.dungeons[id]!, day) : null) : kind === "ruin" ? (isRuin(realm.settlements[id]) ? ruinPast(realm, realm.settlements[id]!, day) : null) : null;
  if (made) pastsOf(realm)[key] = made;
  return made;
}

export const isRuin = (s: Settlement | undefined): s is Settlement => !!s && (!!s.abandoned || !!s.fallen || s.ruinSince !== undefined);

/** The realm's day, weekly: every dungeon and every ruin that has no past yet is given one. */
export function pastsDay(realm: Realm, day: number): void {
  if (day % PAST.sweepEvery !== 3) return;
  for (const id of Object.keys(realm.dungeons).sort()) pastOf(realm, `dungeon:${id}`, day);
  for (const id of Object.keys(realm.settlements).sort()) if (isRuin(realm.settlements[id])) pastOf(realm, `ruin:${id}`, day);
}

/** Notable items lying at a place (lost there), for the finder (N43): what the place's past says was laid by, and what was lost since. */
export function relicsAt(store: Pick<WorldStore, "notables">, site: string): NotableRow[] {
  return store.notables.list((r) => {
    if (!r.lost) return false;
    const l = JSON.parse(r.lost) as { where?: string | null };
    return l.where === site && (r.holder === null || (r.holder ?? "").startsWith("site:"));
  });
}

const dayWords = (realm: Realm, day: number, now: number): string => {
  const years = Math.max(0, Math.round((now - day) / config.daysPerYear));
  return years <= 1 ? "within the year" : `${years} years ago`;
};

/** What a visitor learns, in a few lines (the wilds' descriptions and the admin use it). */
export function pastWords(realm: Realm, p: PlacePast, now: number): string[] {
  const out = [`Built by ${p.builtBy}${p.was.startsWith("the ") ? "" : ` as a ${p.was}`}, ${dayWords(realm, p.builtAt, now)}.`, `It came to its end ${dayWords(realm, p.fellAt, now)}: ${p.fell}.`];
  if (p.hoard && p.hoard.worth > 0) out.push(`Said to hold ${p.hoard.what}.`);
  return out;
}
