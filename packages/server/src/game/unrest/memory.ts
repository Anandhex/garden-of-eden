import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { seededRng, unitFor } from "../dice.js";
import type { CaseData } from "../law/trial.js";
import { sign } from "../realm/diplomacy.js";
import { foundFaction, join } from "../realm/factions.js";
import { crowdHands, crowdStore } from "../realm/crowd.js";
import { addDeed, titled } from "../realm/figures.js";
import { sink } from "../realm/ledger.js";
import { reachesAt, realmNews } from "../realm/log.js";
import { decidePolicy, policyOf, rulerLean, setPolicy } from "../realm/policy.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Kingdoms react to unrest (N58). A kingdom's **unrest memory** is worked out, not stored: every rising, band found out, escape and
 * liberation raid in the realm's news that **has reached its capital** (N26 Part E: a traveller or a courier brought it), weighted by kind,
 * by how long ago (half a season's half-life) and by how near (its own places count in full, a neighbouring kingdom's half, the rest a
 * fifth). The contributing news is kept for the why.
 *
 * Past `UNREST_AT` the ruler weighs the `unrest` law (realm/policy.ts) under the pressure of their own nature, the court's mood and (in a
 * slave kingdom) escapes and raids, and acts on what it comes to:
 * - **repress**: a curfew from dusk and a crackdown, for two to four weeks, renewed while unrest stays high. Play follows them: the
 *   townsfolk's day (shared/crowd.ts) empties the streets at dusk, smugglers find the place dear (N47), and every curfew night and
 *   crackdown is a grievance against the head who enforces it (unrest/day.ts), which N56 counts.
 * - **concede**: lighter taxes for a while and pardons for those held for sedition; the nobles who lose by it resent the crown, and once
 *   two do, they found a faction against it (an `association`).
 * - **ignore** (fear without action): no law, but the nobles hire their own guards, and the crown seeks a `revolt_pact` with a friend.
 * Every temporary law runs out unless renewed (policyRealmDay); a curfew lifted and taxes restored are news.
 */
export const UNREST_KINDS: Record<string, number> = { revolt: 5, band: 2, escape: 1, liberation: 5 };
/** A slave kingdom fears its slaves most: escapes and raids weigh this much more there (decision 1, N59's ripples). */
export const SLAVE_FEAR = knob("unrest.slave_fear", 1.6, [0, 6.4], "A slave kingdom fears its slaves most: escapes and raids weigh this much more there (decision 1, N59's ripples).");
/** The memory a kingdom must reach before the ruler acts. */
export const UNREST_AT = knob("unrest.unrest_at", 4, [0, 16], "The memory a kingdom must reach before the ruler acts.", { int: true });
/** Days for a piece of news to weigh half as much. */
export const UNREST_HALF_LIFE = knob("unrest.unrest_half_life", 6, [0, 24], "Days for a piece of news to weigh half as much.", { int: true });
/** The kingdoms check their unrest every few days, offset from the places' counts. */
export const RESPOND_EVERY = knob("unrest.respond_every", 4, [0, 16], "The kingdoms check their unrest every few days, offset from the places' counts.", { int: true });

export interface UnrestState {
  /** Temporary laws a response put in force, so their lapse can be told: kingdom → law → until. */
  inForce?: Record<string, Record<string, number>>;
  /** Taxes before a concession lowered them: place → rate. */
  taxBefore?: Record<string, number>;
  /** Nobles who resent a concession: figure → how many times. */
  resent?: Record<string, number>;
  /** The nobles' faction against each crown. */
  nobles?: Record<string, string>;
  /** Serfs freed as a concession (N58): kingdom → the day the crown granted it; place → the day its serfs were freed, and how many. */
  manumit?: Record<string, number>;
  /** N77: a revolution that set up a council of all the free frees every serf and slave of the kingdom, not a share (kingdom → true). */
  manumitAll?: Record<string, boolean>;
  freed?: Record<string, { day: number; n: number }>;
  /** The nobles' private guards (N58 "ignore"): noble figure → the townsfolk they hired (row ids) and since when. */
  privateGuards?: Record<string, Array<{ person: string; since: number }>>;
  /** Each kingdom's last response, for the admin and the `policies-swing` bound. */
  responses?: Array<{ kingdom: string; day: number; response: string; unrest: number; why: string; refs: string[] }>;
}

export function unrestState(realm: Realm): UnrestState {
  const soc = (realm.society ??= {});
  return (soc.unrest ??= {}) as UnrestState;
}

/** Kingdoms whose places share a road with this one's. */
export function neighbourKingdoms(realm: Realm, k: string): Set<string> {
  const out = new Set<string>();
  for (const s of Object.values(realm.settlements)) {
    if (s.kingdom !== k) continue;
    for (const r of s.roads) {
      const o = realm.settlements[r]?.kingdom;
      if (o && o !== k) out.add(o);
    }
  }
  return out;
}

/** Whose a place counts as for unrest: its kingdom now, or the crown it broke away from. */
function ownerOf(realm: Realm, site: string): string | null {
  const s = realm.settlements[site];
  if (!s) return null;
  if (s.kingdom) return s.kingdom;
  for (const k of Object.values(realm.kingdoms)) if (k.opinion[`free:${site}`] !== undefined) return k.id;
  return null;
}

export interface Unrest {
  score: number;
  refs: Array<{ id: string; weight: number; text: string }>;
}

/** A kingdom's unrest on a day: the news of unrest its capital has heard, weighted (decision 1). */
export function unrestOf(realm: Realm, kingdomId: string, day: number): Unrest {
  const k = realm.kingdoms[kingdomId];
  if (!k) return { score: 0, refs: [] };
  const near = neighbourKingdoms(realm, kingdomId);
  const refs: Unrest["refs"] = [];
  for (const n of realm.news) {
    const w0 = UNREST_KINDS[n.kind];
    if (!w0 || n.day > day) continue;
    const heard = reachesAt(realm, n, k.capital);
    if (heard === null || heard > day) continue;
    const owner = n.at ? ownerOf(realm, n.at) : null;
    const dist = owner === kingdomId ? 1 : owner && near.has(owner) ? 0.5 : 0.2;
    const fear = k.laws.slavery && (n.kind === "escape" || n.kind === "liberation") ? SLAVE_FEAR() : 1;
    const w = w0 * fear * dist * Math.pow(0.5, (day - n.day) / UNREST_HALF_LIFE());
    if (w >= 0.05) refs.push({ id: n.id, weight: Math.round(w * 100) / 100, text: n.text });
  }
  refs.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  return { score: Math.round(refs.reduce((a, r) => a + r.weight, 0) * 100) / 100, refs };
}

/** The realm's day of unrest for the kingdoms: lapses told, and every few days each kingdom weighs its unrest. */
export function kingdomsUnrestDay(realm: Realm, day: number, store?: WorldStore): void {
  if (!config.society.unrest) return;
  lapses(realm, day);
  if (day % RESPOND_EVERY() !== 2) return;
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    const u = unrestOf(realm, k.id, day);
    if (u.score < UNREST_AT()) continue;
    respond(realm, k, u, day, store);
  }
}

/** What the ruler does about it (decisions 2–5). Exported for scenarios. Returns the response. */
export function respond(realm: Realm, k: Kingdom, u: Unrest, day: number, store?: WorldStore): "repress" | "concede" | "ignore" {
  const lean = rulerLean(realm, k);
  const mood = (realm.settlements[k.capital]?.mood ?? {}) as Record<string, number>;
  const slaveUnrest = k.laws.slavery && u.refs.some((r) => /escape|freed|liberat|runaway/i.test(r.text));
  const pressures = {
    repress: 0.6 * lean.harsh + (slaveUnrest ? 0.5 : 0) + 0.004 * (mood.fear ?? 0),
    concede: 0.7 * (1 - lean.harsh) * (lean.bold >= 0.3 ? 1 : 0.5) + 0.003 * (mood.anger ?? 0) - (slaveUnrest ? 0.3 : 0),
    ignore: 0.5 * (1 - lean.bold) * (1 - lean.proud),
  };
  const top = u.refs[0];
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  const why = `${ruler ? ruler.name : "the crown"} heard of unrest (${u.refs.length} reports, the worst: ${top ? top.text.replace(/\.$/, "") : "none"})`;
  decidePolicy(realm, k.id, "unrest", day, `unrest:${day}`, pressures, why);
  const response = policyOf(realm, k.id, "unrest", day) as "repress" | "concede" | "ignore";
  const until = day + Math.min(16, 8 + 2 * Math.floor(u.score / UNREST_AT()));
  const st = unrestState(realm);
  const force = ((st.inForce ??= {})[k.id] ??= {});
  if (response === "repress") {
    setPolicy(realm, k.id, "curfew", "dusk", day, why, until);
    setPolicy(realm, k.id, "crackdown", "on", day, why, until);
    force.curfew = until;
    force.crackdown = until;
  } else if (response === "concede") {
    concede(realm, k, day, until, why, store);
    force.tax_relief = until;
  } else fearWithoutAction(realm, k, day, why);
  (st.responses ??= []).push({ kingdom: k.id, day, response, unrest: u.score, why, refs: u.refs.slice(0, 5).map((r) => r.id) });
  if (st.responses.length > 60) st.responses.splice(0, st.responses.length - 60);
  return response;
}

const NOBLE_ROLES = new Set(["noble", "lord"]);
const noblesOf = (realm: Realm, k: Kingdom): Figure[] =>
  Object.values(realm.figures)
    .filter((f) => f.alive && NOBLE_ROLES.has(f.role) && f.home && realm.settlements[f.home]?.kingdom === k.id && f.id !== k.ruler)
    .sort((a, b) => a.id.localeCompare(b.id));

function concede(realm: Realm, k: Kingdom, day: number, until: number, why: string, store?: WorldStore): void {
  const st = unrestState(realm);
  const first = policyOf(realm, k.id, "tax_relief", day) !== "lowered";
  setPolicy(realm, k.id, "tax_relief", "lowered", day, why, until);
  if (first) {
    const before = (st.taxBefore ??= {});
    for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
      if (s.kingdom !== k.id || before[s.id] !== undefined) continue;
      before[s.id] = s.taxRate;
      s.taxRate = Math.round(s.taxRate * 0.6 * 100) / 100;
    }
  }
  // Freed serfs (N58): a crown with serfs that gives way frees some of them; each place's own day frees its own (unrest/freed.ts).
  if (k.laws.serfdom && (st.manumit?.[k.id] === undefined || day - st.manumit[k.id]! >= config.daysPerYear)) {
    (st.manumit ??= {})[k.id] = day;
    realmNews(realm, day, k.capital, "policy", `${k.name} frees a share of its serfs.`, 6, [k.name], { why });
  }
  // Pardons for those held for sedition.
  if (store) {
    for (const c of store.records.open<CaseData>("case", (x) => x.data.crime === "sedition" && !!x.site && realm.settlements[x.site]?.kingdom === k.id)) store.records.end(c.id, day, "pardoned", { verdict: "dropped" });
  }
  // The nobles lose by it, and some resent the crown; two who do make a faction of it.
  const resent = (st.resent ??= {});
  const nobles = noblesOf(realm, k);
  for (const n of nobles) if (n.loyalty < 0.6 || n.ambition > 0.6 || unitFor(realm.seed, "resent", n.id, day) < 0.4) resent[n.id] = (resent[n.id] ?? 0) + 1;
  const angry = nobles.filter((n) => (resent[n.id] ?? 0) > 0);
  const nobleFac = st.nobles?.[k.id] ? realm.factions[st.nobles[k.id]!] : undefined;
  if ((!nobleFac || nobleFac.dissolved !== undefined) && angry.length >= 2) {
    const founder = [...angry].sort((a, b) => b.ambition - a.ambition || a.id.localeCompare(b.id))[0]!;
    const rng = seededRng(Math.floor(unitFor(realm.seed, "nobles", k.id, day) * 2 ** 31));
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    const fac = foundFaction(realm, rng, { kind: "association", founder, seat: founder.home, creed: `the old rights of the nobles of ${k.name}`, why: `${ruler ? titled(ruler) : "the crown"} gave away what was theirs to quiet the commons` }, day);
    for (const n of angry) if (n.id !== founder.id) join(realm, n, fac);
    const crown = realm.factions[k.crown];
    if (crown) {
      fac.stances[crown.id] = -50;
      crown.stances[fac.id] = -50;
    }
    (st.nobles ??= {})[k.id] = fac.id;
  }
}

function fearWithoutAction(realm: Realm, k: Kingdom, day: number, why: string): void {
  const hired: string[] = [];
  for (const n of noblesOf(realm, k)) {
    if (n.wealth < 120) continue;
    // The guards are people of the noble's own place, by id (user rule 2026-12-01: every NPC tracked); coin alone where people are a number.
    const men = hireGuards(realm, n, day);
    if (men?.length === 0) continue;
    sink(realm, `p:${n.id}`, 60, "private guards", undefined, day);
    addDeed(n, men ? `hired ${men.join(" and ")} to guard their house` : "hired guards for their house");
    hired.push(n.name);
  }
  if (hired.length > 0) realmNews(realm, day, k.capital, "court", `In ${k.name} the crown does nothing, and the nobles hire their own guards: ${hired.slice(0, 3).join(", ")}${hired.length > 3 ? " and others" : ""}.`, 4, hired.slice(0, 3), { why });
  // A pact with a friendly crown to put down each other's risings.
  const pact = realm.treaties.find((t) => t.kind === "revolt_pact" && t.until > day && (t.a === `k:${k.id}` || t.b === `k:${k.id}`));
  if (pact) return;
  const friend = Object.values(realm.kingdoms)
    .filter((o) => o.id !== k.id && !o.fallen && !atWarWith(realm, k.id, o.id))
    .sort((a, b) => (k.opinion[b.id] ?? 0) - (k.opinion[a.id] ?? 0) || a.id.localeCompare(b.id))[0];
  if (friend && (k.opinion[friend.id] ?? 0) > -30) sign(realm, "revolt_pact", `k:${k.id}`, `k:${friend.id}`, day, config.daysPerYear, `${k.name} fears its own people`);
}

/** How many guards a noble keeps. */
export const PRIVATE_GUARDS = knob("unrest.private_guards", 3, [0, 12], "How many guards a noble keeps.", { int: true });
/** Jobs a noble hires guards from, best first. */
const GUARD_JOBS = ["sellsword", "hunter", "labourer", "porter", "farmer"] as const;

/**
 * A noble tops up their own guards to PRIVATE_GUARDS from the people of their place (alive and at home; not the town's watch, not anyone
 * already guarding another house or hired to a mine watch). Returns the names of those newly hired; [] when the house is already
 * guarded or nobody can be had; null where the place's people are a number.
 */
export function hireGuards(realm: Realm, n: Figure, day: number): string[] | null {
  const store = crowdStore();
  if (!store || !n.home) return null;
  const st = unrestState(realm);
  const all = (st.privateGuards ??= {});
  const living = (all[n.id] ?? []).filter((g) => {
    const r = store.people.get(g.person);
    return !!r && r.death === null;
  });
  const want = PRIVATE_GUARDS() - living.length;
  if (want <= 0) return [];
  const taken = new Set([...Object.values(all).flat().map((g) => g.person), ...Object.values(realm.settlements).flatMap((s) => s.watch?.hired.map((h) => h.person) ?? [])]);
  if (n.person) taken.add(n.person);
  const rows = crowdHands(realm, day, { site: n.home, n: want, jobs: GUARD_JOBS, exclude: taken, ref: `guards:${n.id}` });
  if (!rows) return null;
  all[n.id] = [...living, ...rows.map((r) => ({ person: r.id, since: day }))];
  return rows.map((r) => r.name);
}

/** A noble's private guards on a day (row ids hired by then, still alive), for the force that stands against a band. */
export function privateGuardsOf(realm: Realm, noble: string, day: number): string[] {
  const st = realm.society?.unrest as UnrestState | undefined;
  return (st?.privateGuards?.[noble] ?? []).filter((g) => g.since <= day).map((g) => g.person);
}

const atWarWith = (realm: Realm, a: string, b: string): boolean =>
  realm.wars.some((w) => w.end === undefined && ((w.attackers.includes(`k:${a}`) && w.defenders.includes(`k:${b}`)) || (w.attackers.includes(`k:${b}`) && w.defenders.includes(`k:${a}`))));

/** Temporary laws that ran out: a curfew lifted, taxes restored. */
function lapses(realm: Realm, day: number): void {
  const st = realm.society?.unrest as UnrestState | undefined;
  if (!st?.inForce) return;
  for (const [kid, laws] of Object.entries(st.inForce).sort((a, b) => a[0].localeCompare(b[0]))) {
    const k = realm.kingdoms[kid];
    if (!k) continue;
    if (laws.curfew !== undefined && policyOf(realm, kid, "curfew", day) !== "dusk") {
      delete laws.curfew;
      delete laws.crackdown;
      realmNews(realm, day, k.capital, "policy", `The curfew in ${k.name} is lifted, and the watch keeps its usual round again.`, 3, [], { why: "the unrest had died down" });
    }
    if (laws.tax_relief !== undefined && policyOf(realm, kid, "tax_relief", day) !== "lowered") {
      delete laws.tax_relief;
      for (const [site, rate] of Object.entries(st.taxBefore ?? {})) {
        const s = realm.settlements[site];
        if (s?.kingdom !== kid) continue;
        s.taxRate = rate;
        delete st.taxBefore![site];
      }
      realmNews(realm, day, k.capital, "policy", `Taxes in ${k.name} are what they were before.`, 3, [], { why: "the relief ran out" });
    }
  }
}

/** For the admin and tests: every kingdom's unrest and its response laws now. */
export function unrestView(realm: Realm, day = realm.day): Array<{ kingdom: string; unrest: number; refs: string[]; curfew: string; crackdown: string; tax_relief: string; response: string }> {
  return Object.values(realm.kingdoms)
    .filter((k) => !k.fallen)
    .map((k) => {
      const u = unrestOf(realm, k.id, day);
      return { kingdom: k.id, unrest: u.score, refs: u.refs.map((r) => r.id), curfew: policyOf(realm, k.id, "curfew", day), crackdown: policyOf(realm, k.id, "crackdown", day), tax_relief: policyOf(realm, k.id, "tax_relief", day), response: policyOf(realm, k.id, "unrest", day) };
    });
}
