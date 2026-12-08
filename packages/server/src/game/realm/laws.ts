import { peekFaith } from "../faith/model.js";
import { LIVING_PEOPLES, MAGIC_SCHOOLS, policyDef, policyKeysOf, policyOf } from "./policy.js";
import type { Kingdom, Realm } from "./types.js";

/**
 * A kingdom's laws in words (N74 step 1), for the admin's "Laws of the realm" and for what the player reads posted in a kingdom's places.
 * Every key of `policyKeysOf` is covered: the per-school magic laws, the runaway law toward each neighbour and the law on each living people
 * are folded into one line each, so a kingdom's laws read as a short list.
 */
export interface LawLine {
  /** What the law is about: "Inheritance", "Magic", "Other peoples". */
  label: string;
  /** The law in words: "the eldest child inherits". */
  words: string;
  /** The keys the line covers. */
  keys: string[];
  /** For a single key: since when, until when (a temporary law) and why, as written down. */
  since?: number;
  until?: number;
  why?: string;
}

const LABELS: Record<string, string> = {
  inheritance: "Inheritance",
  divorce: "Divorce",
  marriage_by: "Marriage",
  punishments: "Punishments",
  class_weight: "Rank in court",
  heresy: "Heresy",
  peoples: "Other peoples, in general",
  levy: "The levy",
  war_pensions: "War pensions",
  unrest: "Unrest",
  curfew: "Curfew",
  crackdown: "The watch",
  tax_relief: "Taxes",
};

/** A faith's name for the state-faith law, or "none". */
function stateFaithWords(realm: Realm, value: string): string {
  if (!value || value === "none") return "no faith is the crown's";
  const name = realm.factions[value]?.name ?? value;
  const deity = peekFaith(realm)?.faiths[value]?.deity;
  return `${name}${deity ? `, of ${deity},` : ""} is the crown's faith`;
}

/** The words for one key's value (any key of `policyKeysOf`). */
export function lawValueWords(realm: Realm, key: string, value: string): string {
  if (key === "state_faith") return stateFaithWords(realm, value);
  return policyDef(key)?.words[value] ?? value.replace(/_/g, " ");
}

/** A kingdom's laws as lines, in the order of `policyKeysOf`, grouped where a key has one per school, neighbour or people. */
export function lawLines(realm: Realm, k: Kingdom, day = realm.day): LawLine[] {
  const keys = policyKeysOf(realm, k);
  const entry = (key: string) => {
    const e = k.policy?.[key];
    return e && (e.until === undefined || e.until > day) ? e : undefined;
  };
  const single = (key: string, label: string): LawLine => {
    const e = entry(key);
    return { label, words: lawValueWords(realm, key, policyOf(realm, k.id, key, day)), keys: [key], ...(e ? { since: e.since, why: e.why, ...(e.until !== undefined ? { until: e.until } : {}) } : {}) };
  };
  const out: LawLine[] = [];
  for (const key of keys) if (LABELS[key]) out.push(single(key, LABELS[key]!));
  out.push(single("state_faith", "The crown's faith"));
  // Magic: schools that share a law are named together ("healing, warding: licensed; necromancy, blood: banned").
  const bySchool = new Map<string, string[]>();
  for (const s of MAGIC_SCHOOLS) {
    const v = policyOf(realm, k.id, `magic:${s}`, day);
    bySchool.set(v, [...(bySchool.get(v) ?? []), s]);
  }
  out.push({ label: "Magic", words: [...bySchool].map(([v, ss]) => `${ss.join(", ")}: ${lawValueWords(realm, "magic:healing", v)}`).join("; "), keys: MAGIC_SCHOOLS.map((s) => `magic:${s}`) });
  // Runaways from each neighbour.
  const run = keys.filter((x) => x.startsWith("runaways:"));
  if (run.length > 0) out.push({ label: "Runaways", words: run.map((x) => `from ${realm.kingdoms[x.slice(9)]?.name ?? x.slice(9)}: ${lawValueWords(realm, x, policyOf(realm, k.id, x, day)).replace(/^runaways are /, "")}`).join("; "), keys: run });
  // Each living people: the ones not at the default named, the rest summed up.
  const set = LIVING_PEOPLES.map((sp) => [sp, policyOf(realm, k.id, `species:${sp}`, day)] as const);
  const odd = set.filter(([, v]) => v !== "limited");
  out.push({ label: "Other peoples, each", words: `${odd.map(([sp, v]) => lawValueWords(realm, `species:${sp}`, v)).join("; ")}${odd.length > 0 ? "; " : ""}${odd.length < set.length ? `${odd.length > 0 ? "the rest" : "every other people"} may live in the outer quarters, unarmed and taxed` : ""}`, keys: LIVING_PEOPLES.map((sp) => `species:${sp}`) });
  return out;
}
