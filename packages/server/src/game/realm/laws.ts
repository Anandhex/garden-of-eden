import { peekFaith } from "../faith/model.js";
import { LIVING_PEOPLES, MAGIC_SCHOOLS, policyDef, policyKeysOf, policyOf } from "./policy.js";
import type { Kingdom, Realm } from "./types.js";
import { realmNews, tally } from "./log.js";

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
  clergy_tax: "The clergy's coffer",
  investiture: "The bishops",
  hoarding: "Hoarding",
  wage_cap: "Wages",
  usury: "Lending",
  debt_bondage: "Debt",
  forest_law: "The woods",
  granary_law: "Granaries",
  stone_roofs: "Roofs",
  quarantine_law: "Quarantine",
  sumptuary: "Dress",
};

/** A faith's name for the state-faith law, or "none". */
function stateFaithWords(realm: Realm, value: string): string {
  if (!value || value === "none") return "keeps no state faith";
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

// ---- Laws proclaimed and known (N74 step 2) ----

/** Places a proclamation is read out in at once: the kingdom's capital and its towns and cities (the rest hear it by the road). */
const HERALD_KINDS = new Set(["capital", "city", "town"]);

/**
 * A kingdom's new laws are proclaimed on market day (N74 decision 7): every law set since the last proclamation is read out in the
 * squares of the capital, cities and towns (news there, carried on by travellers like all news). The first time, the laws as they stand
 * are taken as known. Returns the proclamations made.
 */
export function proclaimDay(realm: Realm, day: number): Array<{ kingdom: string; key: string; at: string[] }> {
  const out: Array<{ kingdom: string; key: string; at: string[] }> = [];
  if (day % 7 !== 0) return out;
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    const last = k.proclaimed;
    k.proclaimed = day;
    if (last === undefined) continue;
    const fresh = Object.entries(k.policy ?? {}).filter(([, e]) => e.since > last && e.since <= day && (e.until === undefined || e.until > day));
    if (fresh.length === 0) continue;
    const squares = Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.abandoned && !s.fallen && HERALD_KINDS.has(s.kind)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, 4);
    for (const [key, e] of fresh.sort((a, b) => a[0].localeCompare(b[0]))) {
      const words = key.startsWith("magic:") ? `${key.slice(6)} magic is ${lawValueWords(realm, key, e.value)}` : key.startsWith("runaways:") ? `runaways from ${realm.kingdoms[key.slice(9)]?.name ?? "abroad"}: ${lawValueWords(realm, key, e.value)}` : lawValueWords(realm, key, e.value);
      for (const s of squares) realmNews(realm, day, s.id, "proclamation", `The herald read out in ${s.name}'s square: by order of the crown of ${k.name}, ${words}${e.until !== undefined ? ` until day ${e.until}` : ""}.`, 3, [s.name, k.name], { why: e.why });
      out.push({ kingdom: k.id, key, at: squares.map((s) => s.id) });
      tally(realm, "proclamations");
    }
  }
  return out;
}

/**
 * The laws that touch a talker (N74 decision 7, §26), in one line for their prompt: the curfew and a crackdown for everyone, the runaway
 * law for the unfree, the heresy law for one who keeps a faith that isn't the crown's, and the crown's faith itself for the devout.
 */
export function lawsTouching(realm: Realm, row: { site: string; cls: string; faith?: string | null } | null, day = realm.day): string | null {
  if (!row) return null;
  const s = realm.settlements[row.site];
  const k = s?.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (!s || !k || k.fallen) return null;
  const parts: string[] = [];
  const at = (key: string) => policyOf(realm, k.id, key, day);
  if (at("curfew") !== "none" && at("curfew") !== "off") parts.push(lawValueWords(realm, "curfew", at("curfew")));
  if (at("crackdown") === "on") parts.push(lawValueWords(realm, "crackdown", "on"));
  if (row.cls === "serf" || row.cls === "slave") {
    const run = policyKeysOf(realm, k).filter((x) => x.startsWith("runaways:"));
    if (run.length > 0) parts.push(`runaways ${[...new Set(run.map((x) => lawValueWords(realm, x, at(x)).replace(/^runaways are /, "are ")))].join(" or ")}`);
  }
  const faith = row.faith ? (JSON.parse(row.faith) as { faith?: string; devotion?: number }) : null;
  const state = at("state_faith");
  if (faith?.faith && state && state !== "none" && faith.faith !== state) parts.push(`heresy: ${lawValueWords(realm, "heresy", at("heresy"))} (your faith is not the crown's)`);
  else if (faith?.faith && faith.faith === state && (faith.devotion ?? 0) >= 0.6) parts.push(stateFaithWords(realm, state));
  return parts.length ? `The laws of ${k.name} that touch you: ${parts.join("; ")}.` : null;
}
