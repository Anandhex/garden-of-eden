import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import type { WorldStore } from "../db.js";
import { seededRng, unitFor } from "../dice.js";
import { fromCrowd } from "../realm/crowd.js";
import type { Candidate } from "../realm/director.js";
import { armyOf, declareWar, endWar, shiftOpinion, warOf } from "../realm/diplomacy.js";
import { atWar } from "../realm/economy.js";
import { split } from "../realm/factions.js";
import { addDeed } from "../realm/figures.js";
import { travelDays } from "../realm/generate.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyAt, policyOf, PRESSURES, setPolicy } from "../realm/policy.js";
import { TIE_SOURCES } from "../realm/ties.js";
import type { Figure, Kingdom, Realm, RealmFaction, War } from "../realm/types.js";
import { LEGIT_PARTS, legitOf } from "../rule/legitimacy.js";
import { seasonDays } from "../weather.js";
import { lawsAgainstFaith } from "./life.js";
import { beliefCell, beliefOf, churchOfKingdom, faithFactions, faithOfPlace, isGreatChurch, peekFaith, tenetById, tenets } from "./model.js";
import { pietyOf } from "./piety.js";
import { addPowerMod, dropPowerMods, powerEntry, refreshPower, statePower, syncFigureFaith } from "./power.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Churches with power over crowns (N76 steps 3-5, plans/n76-churches-with-power.md decisions 6-8).
 *
 * - **Crowning and refusal** (step 3): each new ruler is answered for once by the kingdom's state church on the day after they take the throne
 *   (`Rule.crownedFor` keeps the reign it answered). A church of power 30 or more crowns them (legitimacy +15, its own power +5 for the reign)
 *   or refuses (-15): a ruler of another faith, one who took the throne by force, one whose laws go against the church's tenets, one with no
 *   faith in a devout kingdom. A weaker church only blesses or grumbles, and nothing follows. Every answer is realm news with its why.
 * - **The quarrel** (step 4): a church of power 60 or more casts out a ruler it has rebuked three times, or who seized its goods
 *   (excommunication: support falls by power/10, devout nobles of the court lose loyalty, the devout hold it against the ruler, a neighbour of
 *   the same church has a grievance with them); lifted when the ruler gives in (a season's dice, likelier the more devout they are) or falls,
 *   and ended after two years by a failure that costs the church power. A greedy ruler of a weak church (under 40) with the crown in debt or at
 *   war seizes its coffer (by `transfer`; its power -20 for two years). Two laws: `clergy_tax` (a tenth or a third of the coffer to the crown
 *   each season) and `investiture` (who names the bishops: the crown's hand costs the church 8 power). A church mediates a peace between two
 *   crowns of its faith. The heavy acts are pushes behind N72's caps (`HEAVY`).
 * - **Great churches** (step 5): see `ensureFaiths` (model.ts). One with power 70 or more in two crowns may call a holy war (one at a time, two a
 *   decade; its cause starts "holy war:"); when its coffer is rich and its priests are caught in crimes, a reformer priest splits it and a
 *   crown at odds with the old church may take the reform as its state faith.
 */

export interface Quarrel {
  id: string;
  kind: "excommunication" | "seizure";
  faith: string;
  k: string;
  ruler: string;
  since: number;
  /** The church's power in the kingdom when it began. */
  power: number;
  why: string;
  ended?: number;
  /** lifted: the ruler gave in; fell: the ruler fell; failed: it came to nothing in two years; left: the crown left the church; lapsed: a seizure forgotten. */
  how?: "lifted" | "fell" | "failed" | "left" | "lapsed";
  /** Seizure: what was taken. Excommunication: the seizure it answers, if any. */
  seized?: number;
  answers?: string;
  /** The seizure has been answered by a ban. */
  answered?: boolean;
  /** Nobles whose service was refused, and what it cost their loyalty (given back when it is lifted). */
  refused?: string[];
  /** Rounds of grievances still to be held against the ruler (they need the people's rows, so they wait for the day a store is there). */
  owed?: number;
}

export interface HolyWar {
  war: string;
  faith: string;
  caller: string;
  target: string;
  day: number;
  joined: string[];
  refused: string[];
}

export interface CrownState {
  quarrels: Quarrel[];
  crownings: Array<{ day: number; k: string; ruler: string; faith: string; verdict: "crowned" | "refused" | "blessed" | "withheld"; why: string }>;
  holyWars: HolyWar[];
  schisms: Array<{ day: number; from: string; to: string; by: string; dropped: string; took: string; adopted: string[] }>;
  /** Priests' crimes brought to light, by faith (they fade). */
  scandal: Record<string, number>;
  /** Rebukes a ruler had heard when a ban over them was last passed, so the same rebukes are not counted twice. */
  counted: Record<string, number>;
  next: number;
}

export const crownOf = (realm: Realm): CrownState => {
  const soc = (realm.society ??= {}) as { crown?: CrownState };
  return (soc.crown ??= { quarrels: [], crownings: [], holyWars: [], schisms: [], scandal: {}, counted: {}, next: 0 });
};
export const peekCrown = (realm: Realm): CrownState | undefined => (realm.society as { crown?: CrownState } | undefined)?.crown;

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const year = () => config.daysPerYear;
/** Quarrels end within two years. */
export const QUARREL_DAYS = 2 * config.daysPerYear;
/** Power a church needs to cast out a crown. */
export const EXCOMMUNICATE_AT = knob("faith.excommunicate_at", 60, [0, 240], "Power a church needs to cast out a crown.", { int: true });
/** Power under which a church can be robbed. */
export const SEIZE_BELOW = knob("faith.seize_below", 40, [0, 160], "Power under which a church can be robbed.", { int: true });
/** Power a church needs in two crowns to call a holy war. */
export const HOLY_WAR_AT = knob("faith.holy_war_at", 70, [0, 280], "Power a church needs in two crowns to call a holy war.", { int: true });
/**
 * Power a great church needs in a second crown for the call to carry beyond one: the plan asked for 70 in two, but the realm spreads its
 * piety so a church spanning two crowns is rarely high in both (a realm-only run of seeds 1-5 over 20 years saw it never), so it is a hold at all.
 */
export const HOLY_WAR_ALLY_AT = knob("faith.holy_war_ally_at", 25, [0, 100], "Power a great church needs in a second crown for the call to carry beyond one: the plan asked for 70 in two, but the realm spreads its piety so a church spanning two crowns is rarely high in both (a realm-only run of seeds 1-5 over 20...", { int: true });

/** The state church of a kingdom (a living faction), or null: none, or its faith has gone. */
export function stateChurch(realm: Realm, k: Kingdom, day = realm.day): RealmFaction | null {
  const id = policyOf(realm, k.id, "state_faith", day);
  const f = id && id !== "none" ? realm.factions[id] : undefined;
  return f && f.dissolved === undefined && f.kind === "order" ? f : null;
}

const liveKingdoms = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
const rulerOf = (realm: Realm, k: Kingdom): Figure | undefined => (k.ruler ? realm.figures[k.ruler] : undefined);

/** A ruler's faith: written down, else their place's. Null: they have none. */
export function rulerFaith(realm: Realm, f: Figure): string | null {
  return f.faith ?? (f.home ? faithOfPlace(realm, f.home) : null);
}

// ---- Crowning and refusal (step 3) ----

/** What a church does at a crowning, by the form of rule. */
const VERB: Record<string, string> = { council: "blesses", chief: "anoints", church: "confirms" };

/**
 * Each day: a kingdom whose head took the throne since the church last answered is crowned or refused by its state church (decision 7).
 * The story's own rulers and the first ruler of a kingdom born in play are not answered for (nothing was succeeded).
 */
export function crowningsDay(realm: Realm, day: number, store?: Pick<WorldStore, "people">): void {
  const cs = crownOf(realm);
  for (const k of liveKingdoms(realm)) {
    const rule = k.rule;
    const head = rulerOf(realm, k);
    if (!rule || !head?.alive || rule.head !== head.id) continue;
    const key = `${head.id}:${rule.headSince ?? 0}`;
    if (rule.crownedFor === key) continue;
    rule.crownedFor = key;
    if ((rule.headSince ?? 0) <= (k.founded?.day ?? 0)) continue;
    // A new reign: the old reign's boost to the church is over.
    for (const f of faithFactions(realm)) dropPowerMods(realm, f.id, k.id, "crowned");
    const church = stateChurch(realm, k, day);
    if (!church) continue;
    syncFigureFaith(realm, head, store as Parameters<typeof syncFigureFaith>[2]);
    const power = statePower(realm, k.id, day);
    const own = rulerFaith(realm, head);
    const how = rule.how ?? "appointed";
    const against = lawsAgainstFaith(realm, k.id, day);
    const devotion = head.devotion ?? 0.5;
    let refuse: string | null = null;
    if (own !== church.id) refuse = own ? `${head.name} follows ${realm.factions[own]?.name ?? "another faith"}, not ${church.name}` : `${head.name} follows no faith`;
    else if ((how === "usurper" || how === "conqueror") && unitFor(realm.seed, "crown-force", k.id, head.id) < 0.7) refuse = `${head.name} took the throne by force`;
    else if (against.length > 0 && power >= 30) refuse = `the laws of ${k.name} go against ${against.map((b) => b.tenet).join(" and ")}, which ${church.name} teaches`;
    else if (devotion < 0.2 && pietyOf(realm, k.id) > 0.6) refuse = `${head.name} has no faith to speak of, and the people of ${k.name} are devout`;
    const verb = VERB[rule.form] ?? "crowns";
    const seat = k.capital;
    let verdict: CrownState["crownings"][number]["verdict"];
    let text: string;
    let why: string;
    if (power >= 30 && !refuse) {
      verdict = "crowned";
      rule.crowned = "crowned";
      why = `${head.name} is of the faith, ${how === "heir" ? "the heir by law" : `took the throne as ${how}`}, and ${church.name} has the standing to say so`;
      text = `${cap(church.name)} ${verb} ${head.name} as head of ${k.name}.`;
      addPowerMod(realm, church.id, k.id, { n: 5, why: "crowned the reign" });
      tally(realm, "crownings");
    } else if (power >= 30) {
      verdict = "refused";
      rule.crowned = "refused";
      why = refuse!;
      text = `${cap(church.name)} refuses to ${verb.replace(/s$/, "")} ${head.name}: ${refuse}.`;
      tally(realm, "crown_refusals");
    } else if (!refuse) {
      verdict = "blessed";
      delete rule.crowned;
      why = `${church.name} is too weak in ${k.name} to give a crown more than a blessing`;
      text = `${cap(church.name)} blesses ${head.name} as head of ${k.name}, without ceremony: its word counts for little there.`;
      tally(realm, "crownings");
    } else {
      verdict = "withheld";
      delete rule.crowned;
      why = `${refuse}, but ${church.name} is too weak in ${k.name} to refuse anyone`;
      text = `${cap(church.name)} grumbles at ${head.name} as head of ${k.name} (${refuse}) but cannot refuse them.`;
      tally(realm, "crown_refusals");
    }
    realmNews(realm, day, seat, "crowning", text, verdict === "refused" ? 8 : 7, [church.name, head.name, k.name], { why });
    cs.crownings.push({ day, k: k.id, ruler: head.id, faith: church.id, verdict, why });
    if (cs.crownings.length > 60) cs.crownings.splice(0, cs.crownings.length - 60);
    head.legit = legitOf(realm, k, head, day);
  }
}

// ---- Legitimacy and pressures that read the church (steps 3-5) ----

/** Is this kingdom's ruler under a ban now? */
export const excommunicated = (realm: Realm, kingdom: string): Quarrel | undefined => peekCrown(realm)?.quarrels.find((q) => q.kind === "excommunication" && q.k === kingdom && q.ended === undefined);

LEGIT_PARTS.push((realm, k, f, day) => {
  let n = 0;
  const church = stateChurch(realm, k, day);
  // A ruler of another faith than the state's, or of none, in a devout kingdom (decision 4).
  if (church && pietyOf(realm, k.id) > 0.6 && rulerFaith(realm, f) !== church.id) n -= 10;
  if (excommunicated(realm, k.id)?.ruler === f.id) n -= 10;
  for (const h of peekCrown(realm)?.holyWars ?? []) {
    const war = realm.wars.find((w) => w.id === h.war);
    if (!war || (war.end !== undefined && day - war.end > year())) continue;
    if (h.joined.includes(k.id)) n += 5;
    else if (h.refused.includes(k.id)) n -= 5;
  }
  return n;
});

// What a strong church wants of the two new laws: its bishops its own, the clergy untaxed.
PRESSURES.push((realm, kingdom, key, day) => {
  if (key !== "clergy_tax" && key !== "investiture") return null;
  const k = realm.kingdoms[kingdom];
  const church = k ? stateChurch(realm, k, day) : null;
  if (!k || !church) return null;
  const p = (statePower(realm, kingdom, day) / 50) * 0.25;
  return { pressures: (key === "clergy_tax" ? { none: p } : { church: p }) as Record<string, number>, why: `${church.name} is strong enough to ask it` };
});

// A neighbour of the same church has a reason to think the worse of a crown it has cast out (N78's ties).
TIE_SOURCES.push((realm, a, b, day) => {
  const ka = realm.kingdoms[a];
  const q = excommunicated(realm, b);
  if (!ka || !q) return [];
  const mine = policyOf(realm, a, "state_faith", day);
  return mine === q.faith ? [{ words: `${realm.kingdoms[b]?.name ?? b}'s ruler is cast out by our church`, n: -15 }] : [];
});

// ---- The quarrel (step 4) ----

function newQuarrel(realm: Realm, q: Omit<Quarrel, "id">): Quarrel {
  const cs = crownOf(realm);
  const out: Quarrel = { id: `q${cs.next++}`, ...q };
  cs.quarrels.push(out);
  if (cs.quarrels.length > 80) cs.quarrels.splice(0, cs.quarrels.length - 80);
  return out;
}

const rebukesOf = (realm: Realm, k: Kingdom, ruler: Figure): number => Object.entries(((realm.society ?? {}) as { rebukes?: Record<string, number> }).rebukes ?? {}).reduce((t, [key, n]) => t + (key.startsWith(`${k.id}:${ruler.id}:`) ? n : 0), 0);

/**
 * What the church counts against a ruler: each rebuke it has made, each law it rebuked twice that the ruler still keeps (the church makes no
 * more rebukes of one law, so a third is what defying two comes to), a crowning it refused, and the crown naming the bishops itself.
 */
export function offencesOf(realm: Realm, k: Kingdom, ruler: Figure, day: number): number {
  const rebuked = ((realm.society ?? {}) as { rebukes?: Record<string, number> }).rebukes ?? {};
  const defied = lawsAgainstFaith(realm, k.id, day).filter((b) => (rebuked[`${k.id}:${ruler.id}:${b.key}`] ?? 0) >= 2).length;
  return rebukesOf(realm, k, ruler) + defied + (k.rule?.head === ruler.id && k.rule.crowned === "refused" ? 1 : 0) + (policyOf(realm, k.id, "investiture", day) === "crown" ? 1 : 0);
}

/** The grounds on which a church may cast out this ruler now: three offences not yet counted, or a seizure not yet answered. */
export function groundsFor(realm: Realm, k: Kingdom, day: number): { church: RealmFaction; ruler: Figure; why: string; seizure?: Quarrel } | null {
  const church = stateChurch(realm, k, day);
  const ruler = rulerOf(realm, k);
  if (!church || !ruler?.alive || excommunicated(realm, k.id)) return null;
  const cs = crownOf(realm);
  const seizure = cs.quarrels.find((q) => q.kind === "seizure" && q.k === k.id && q.ruler === ruler.id && !q.answered && q.ended === undefined && q.faith === church.id);
  const power = statePower(realm, k.id, day);
  if (seizure) return power >= EXCOMMUNICATE_AT() || seizure.power >= EXCOMMUNICATE_AT() ? { church, ruler, why: `${ruler.name} seized the goods of ${church.name}`, seizure } : null;
  if (power < EXCOMMUNICATE_AT()) return null;
  if (offencesOf(realm, k, ruler, day) - (cs.counted[`${k.id}:${ruler.id}`] ?? 0) >= 3) return { church, ruler, why: `${ruler.name} has been rebuked and has not listened` };
  return null;
}

/** Cast a ruler out of the church. Support falls by power/10; devout nobles of the court refuse service; the devout hold it against the ruler. */
export function excommunicate(realm: Realm, k: Kingdom, g: NonNullable<ReturnType<typeof groundsFor>>, day: number): Quarrel {
  const { church, ruler } = g;
  const cs = crownOf(realm);
  const power = Math.max(statePower(realm, k.id, day), g.seizure?.power ?? 0);
  if (g.seizure) g.seizure.answered = true;
  else cs.counted[`${k.id}:${ruler.id}`] = offencesOf(realm, k, ruler, day);
  ruler.support = Math.max(-20, (ruler.support ?? 0) - power / 10);
  ruler.excommunicated = day;
  const refused = Object.values(realm.figures)
    .filter((f) => f.alive && f.id !== ruler.id && (f.role === "noble" || f.role === "lord") && (f.faction === k.crown || f.home === k.capital) && f.faith === church.id && (f.devotion ?? 0) > 0.6)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 8);
  for (const f of refused) f.loyalty = Math.max(0, f.loyalty - 0.2);
  const q = newQuarrel(realm, { kind: "excommunication", faith: church.id, k: k.id, ruler: ruler.id, since: day, power: Math.round(power), why: g.why, refused: refused.map((f) => f.id), owed: 2, ...(g.seizure ? { answers: g.seizure.id, seized: g.seizure.seized ?? 0 } : {}) });
  ruler.legit = legitOf(realm, k, ruler, day);
  tally(realm, "excommunications");
  realmNews(realm, day, k.capital, "quarrel", `${cap(church.name)} has cast out ${ruler.name}, ruler of ${k.name}: the devout are told to withhold their service${refused.length > 0 ? `, and ${refused.length} of the court's nobles do` : ""}.`, 9, [church.name, ruler.name, k.name], { why: g.why });
  return q;
}

/** The people's grievances against a ruler under a ban or who robbed the church, held when their rows are there (a few of the devout at the capital). */
function grievances(realm: Realm, q: Quarrel, day: number, store: Pick<WorldStore, "people" | "social">): void {
  if (!config.chatter) return;
  const ruler = realm.figures[q.ruler];
  const k = realm.kingdoms[q.k];
  if (!ruler || !k) return;
  const rows = (store.people.loadSite(k.capital, "full") as Array<import("../../store/peopleStore.js").PersonRow>)
    .filter((r) => r.death === null && !r.away && r.job !== "child" && beliefOf(r)?.faith === q.faith && (beliefOf(r)?.devotion ?? 0) >= 0.6)
    .sort((a, b) => unitFor(realm.seed, "q-grievance", q.id, a.id, day) - unitFor(realm.seed, "q-grievance", q.id, b.id, day))
    .slice(0, 6);
  for (const r of rows) addGrievance(store as Pick<WorldStore, "social">, { who: r.id, against: ruler.id, cause: `quarrel:${q.id}:${day}`, weight: q.kind === "seizure" ? 0.2 : 0.25, day });
}

/** Lift a ban, or let a quarrel end: give back the nobles' loyalty, and the church's goods where the ban answered a seizure. */
function endQuarrel(realm: Realm, q: Quarrel, how: NonNullable<Quarrel["how"]>, day: number, text?: string): void {
  q.ended = day;
  q.how = how;
  const banned = realm.figures[q.ruler];
  if (banned && q.kind === "excommunication") delete banned.excommunicated;
  const church = realm.factions[q.faith];
  const k = realm.kingdoms[q.k];
  for (const id of q.refused ?? []) {
    const f = realm.figures[id];
    if (f?.alive) f.loyalty = Math.min(1, f.loyalty + 0.2);
  }
  if (q.kind === "excommunication") {
    if (how === "lifted") {
      tally(realm, "excomm_lifted");
      // Giving in: what was seized is given back, as much as the crown has.
      if (q.seized && k && church) transfer(realm, `f:${k.crown}`, `f:${church.id}`, Math.floor(q.seized / 2), `goods given back to ${church.name}`, undefined, day);
    } else if (how === "fell") tally(realm, "excomm_fell");
    else if (how === "failed" || how === "left") {
      tally(realm, "excomm_failed");
      if (k && church) addPowerMod(realm, church.id, k.id, { n: -10, why: "a ban that came to nothing", until: day + QUARREL_DAYS });
    }
  }
  if (text && k) realmNews(realm, day, k.capital, "quarrel", text, 8, [church?.name ?? "", realm.figures[q.ruler]?.name ?? "", k.name].filter(Boolean), { why: how === "lifted" ? "the ruler gave in" : how === "fell" ? "the ruler fell" : "it came to nothing" });
}

/** Each season: bans are lifted, fall with the ruler, or come to nothing; the devout keep their grievances. */
export function quarrelsSeason(realm: Realm, day: number, store?: Pick<WorldStore, "people" | "social">): void {
  const cs = peekCrown(realm);
  if (!cs) return;
  for (const q of cs.quarrels) {
    if (q.ended !== undefined) continue;
    const k = realm.kingdoms[q.k];
    const ruler = realm.figures[q.ruler];
    const church = realm.factions[q.faith];
    if (!k || k.fallen || !church || church.dissolved !== undefined) {
      endQuarrel(realm, q, "lapsed", day);
      continue;
    }
    if (!ruler?.alive || k.ruler !== q.ruler) {
      endQuarrel(realm, q, q.kind === "excommunication" ? "fell" : "lapsed", day, q.kind === "excommunication" ? `${ruler?.name ?? "The ruler"} is gone from the throne of ${k.name}, and ${church.name} lifts its ban on the crown.` : undefined);
      continue;
    }
    if (q.kind === "excommunication" && policyOf(realm, k.id, "state_faith", day) !== q.faith) {
      endQuarrel(realm, q, "left", day, `${k.name} no longer keeps ${church.name} as its faith, and its ban on ${ruler.name} means nothing now.`);
      continue;
    }
    if (day - q.since >= QUARREL_DAYS) {
      endQuarrel(realm, q, q.kind === "excommunication" ? "failed" : "lapsed", day, q.kind === "excommunication" ? `${cap(church.name)}'s ban on ${ruler.name} of ${k.name} has come to nothing: ${k.name} has done without it for two years.` : undefined);
      continue;
    }
    if (q.kind === "excommunication") {
      // The ruler gives in: a season's dice, likelier the more devout they are and the stronger the church.
      const p = 0.08 + 0.3 * (ruler.devotion ?? 0.5) + (statePower(realm, k.id, day) || q.power) / 500;
      if (unitFor(realm.seed, "give-in", q.id, day) < p) {
        endQuarrel(realm, q, "lifted", day, `${ruler.name} of ${k.name} has made amends, and ${church.name} lifts its ban.`);
        continue;
      }
      q.owed = (q.owed ?? 0) + 1;
    }
  }
  if (store) for (const q of cs.quarrels) if (q.ended === undefined && (q.owed ?? 0) > 0) {
    grievances(realm, q, day, store);
    q.owed = 0;
  }
}

/** Each season: the crown takes its share of the church's coffer (`clergy_tax`), moved by `transfer`. */
export function clergyTaxSeason(realm: Realm, day: number): void {
  for (const k of liveKingdoms(realm)) {
    const law = policyOf(realm, k.id, "clergy_tax", day);
    const church = stateChurch(realm, k, day);
    if (law === "none" || !church) continue;
    const share = law === "heavy" ? 1 / 3 : 0.1;
    const moved = transfer(realm, `f:${church.id}`, `f:${k.crown}`, Math.floor(church.wealth * share), `the crown's share of the clergy's coffer (${law})`, undefined, day);
    if (moved > 0) tally(realm, "clergy_tax_coin", moved);
  }
}

// ---- The heavy pushes: seize, excommunicate, mediate, holy war ----

/** A crown is short of coin: its own treasury and its capital's together are small. */
export const crownInDebt = (realm: Realm, k: Kingdom): boolean => (realm.factions[k.crown]?.wealth ?? 0) + (realm.settlements[k.capital]?.treasury ?? 0) < 150;

/** The church-and-crown pushes for a kingdom's capital (called by `faithPushes` for a kingdom with a living state church). */
export function crownPushes(realm: Realm, k: Kingdom, church: RealmFaction, day: number, out: Candidate[]): void {
  const ruler = rulerOf(realm, k);
  if (!ruler?.alive) return;
  const power = statePower(realm, k.id, day);
  const place = k.capital;
  const base = { place, kingdom: k.id } as const;
  // Cast out a ruler.
  const g = groundsFor(realm, k, day);
  if (g) out.push({ ...base, kind: "excommunicate", target: k.id, reason: g.why, score: 6, run: () => {
    const again = groundsFor(realm, k, day);
    if (!again) return false;
    excommunicate(realm, k, again, day);
    return true;
  } });
  // Seize the church's goods.
  const lastSeizure = crownOf(realm).quarrels.filter((q) => q.kind === "seizure" && q.k === k.id).at(-1);
  if (ruler.greed >= 0.55 && power < SEIZE_BELOW() && church.wealth >= 100 && (crownInDebt(realm, k) || atWar(realm, realm.settlements[k.capital]!)) && (!lastSeizure || day - lastSeizure.since >= QUARREL_DAYS) && !excommunicated(realm, k.id)) {
    out.push({ ...base, kind: "seize", target: k.id, reason: `${ruler.name} is greedy and short of coin, and ${church.name} is too weak in ${k.name} to stop them`, score: 3 + ruler.greed, run: () => {
      const taken = transfer(realm, `f:${church.id}`, `f:${k.crown}`, Math.floor(church.wealth * 0.6), `the goods of ${church.name} seized by ${ruler.name}`, undefined, day);
      if (taken < 40) return false;
      addPowerMod(realm, church.id, k.id, { n: -20, why: "goods seized", until: day + QUARREL_DAYS });
      newQuarrel(realm, { kind: "seizure", faith: church.id, k: k.id, ruler: ruler.id, since: day, power: Math.round(power), why: `${ruler.name} needed the coin`, seized: taken, owed: 2 });
      tally(realm, "seizures");
      realmNews(realm, day, k.capital, "quarrel", `${ruler.name} of ${k.name} has seized the goods of ${church.name}: ${taken} copper from its coffer to the crown.`, 9, [ruler.name, church.name, k.name], { why: crownInDebt(realm, k) ? "the crown is in debt" : "the crown is at war" });
      return true;
    } });
  }
  // Mediate a peace between two crowns of this church.
  const w = realm.wars.find((x) => x.end === undefined && x.attackers.length === 1 && x.defenders.length === 1 && x.attackers[0] === `k:${k.id}` && !x.cause.startsWith("holy war:") && day - x.start >= 12);
  const foe = w ? realm.kingdoms[w.defenders[0]!.slice(2)] : undefined;
  if (w && foe && w.defenders[0]!.startsWith("k:") && !foe.fallen && churchOfKingdom(realm, foe)?.id === church.id && power >= 25 && (powerEntry(realm, foe.id, day)?.power ?? 0) >= 25) {
    out.push({ ...base, kind: "mediate", target: w.id, reason: `${k.name} and ${foe.name} keep one church and are at war`, score: 4, run: () => {
      if (w.end !== undefined) return false;
      endWar(realm, w, day, "none", `${church.name} mediated`);
      shiftOpinion(realm, k.id, foe.id, 10);
      shiftOpinion(realm, foe.id, k.id, 10);
      tally(realm, "mediations");
      realmNews(realm, day, k.capital, "faith", `${cap(church.name)} has brought ${k.name} and ${foe.name} to a peace: no winner, and the two crowns think the better of each other.`, 8, [church.name, k.name, foe.name], { why: "both crowns keep its faith, and its word weighs with both" });
      return true;
    } });
  }
  holyWarPush(realm, k, church, ruler, power, day, out);
}

// ---- Holy war (step 5) ----

const isHoly = (w: War): boolean => w.cause.startsWith("holy war:");

/** May a holy war be called now: none running, and fewer than two in the last decade. */
export function holyWarAllowed(realm: Realm, day: number): boolean {
  if (realm.wars.some((w) => w.end === undefined && isHoly(w))) return false;
  return realm.wars.filter((w) => isHoly(w) && day - w.start < 10 * year()).length < 2;
}

/** The kingdoms a great church stands in (it is their church, state faith or no), and its power in each (the cached figure). */
export function greatPowers(realm: Realm, church: RealmFaction, day: number): Array<{ k: Kingdom; power: number }> {
  const out: Array<{ k: Kingdom; power: number }> = [];
  for (const id of peekFaith(realm)?.faiths[church.id]?.great ?? []) {
    const k = realm.kingdoms[id];
    if (!k || k.fallen || churchOfKingdom(realm, k)?.id !== church.id) continue;
    const e = powerEntry(realm, k.id, day);
    out.push({ k, power: e && e.faith === church.id ? e.power : 0 });
  }
  return out;
}

function holyWarPush(realm: Realm, k: Kingdom, church: RealmFaction, ruler: Figure, power: number, day: number, out: Candidate[]): void {
  if (day % 4 !== 0 || power < HOLY_WAR_AT() || !isGreatChurch(realm, church.id) || !holyWarAllowed(realm, day) || warOf(realm, `k:${k.id}`)) return;
  const all = greatPowers(realm, church, day);
  const strong = all.filter((x) => x.power >= HOLY_WAR_AT());
  if (strong.length < 1 || all.filter((x) => x.k.id !== k.id && x.power >= HOLY_WAR_ALLY_AT()).length < 1) return;
  // It is called from the strongest crown of the church that keeps it as its state faith.
  const best = [...strong].filter((x) => policyOf(realm, x.k.id, "state_faith", day) === church.id).sort((a, b) => b.power - a.power || a.k.id.localeCompare(b.k.id))[0];
  if (!best || best.k.id !== k.id) return;
  const mine = armyOf(realm, `k:${k.id}`, day).strength;
  const targets = liveKingdoms(realm)
    .filter((t) => t.id !== k.id && !warOf(realm, `k:${t.id}`) && policyOf(realm, t.id, "state_faith", day) !== church.id)
    .map((t) => {
      const theirs = policyOf(realm, t.id, "state_faith", day);
      const rival = theirs !== "none" && !!realm.factions[theirs] && realm.factions[theirs]!.kind === "order";
      const flock = ratioOfFlock(realm, church.id, t.id);
      const persecutes = policyOf(realm, t.id, "heresy", day) === "persecute" && flock >= 0.2;
      return { t, rival, persecutes, d: travelDays(realm, k.capital, t.capital) };
    })
    .filter((x) => (x.rival || x.persecutes) && x.d <= 14 && mine >= armyOf(realm, `k:${x.t.id}`, day).strength * 0.8)
    .sort((a, b) => a.d - b.d || a.t.id.localeCompare(b.t.id));
  const target = targets[0];
  if (!target) return;
  const why = target.persecutes ? `${target.t.name} hunts the flock of ${church.name}` : `${target.t.name} keeps ${realm.factions[policyOf(realm, target.t.id, "state_faith", day)]?.name ?? "a rival faith"}, a rival of ${church.name}`;
  out.push({ place: k.capital, kingdom: k.id, kind: "holy_war", target: church.id, reason: why, score: 5, run: () => {
    if (!holyWarAllowed(realm, day) || warOf(realm, `k:${k.id}`) || warOf(realm, `k:${target.t.id}`)) return false;
    return callHolyWar(realm, church, k, ruler, target.t, why, day);
  } });
}

/** The flock's share of a kingdom's people, from the season's sample. */
function ratioOfFlock(realm: Realm, faith: string, kingdom: string): number {
  const s = (realm.society?.flockSamples as Record<string, { faiths: Record<string, { share: number }> }> | undefined)?.[kingdom];
  return s?.faiths[faith]?.share ?? 0;
}

/** The church calls a holy war: the crowns of the faith at peace are asked to join (they gain legitimacy) and those who refuse lose some. */
export function callHolyWar(realm: Realm, church: RealmFaction, caller: Kingdom, ruler: Figure, target: Kingdom, why: string, day: number): boolean {
  const asked = liveKingdoms(realm).filter((x) => x.id !== caller.id && x.id !== target.id && !warOf(realm, `k:${x.id}`) && policyOf(realm, x.id, "state_faith", day) === church.id);
  const joined = asked.filter((x) => unitFor(realm.seed, "holy-join", church.id, x.id, day) < 0.6);
  const refused = asked.filter((x) => !joined.includes(x));
  const attackers = [`k:${caller.id}`, ...joined.map((x) => `k:${x.id}`)] as Array<`k:${string}`>;
  const war = declareWar(realm, attackers, [`k:${target.id}`], day, `holy war: ${church.name} called ${caller.name} against ${target.name}, because ${why}`);
  const cs = crownOf(realm);
  cs.holyWars.push({ war: war.id, faith: church.id, caller: caller.id, target: target.id, day, joined: [caller.id, ...joined.map((x) => x.id)], refused: refused.map((x) => x.id) });
  tally(realm, "holy_wars");
  realmNews(realm, day, caller.capital, "faith", `${cap(church.name)} calls a holy war: ${ruler.name} of ${caller.name} marches against ${target.name}${joined.length > 0 ? `, with ${joined.map((x) => x.name).join(" and ")}` : ""}${refused.length > 0 ? `; ${refused.map((x) => x.name).join(" and ")} would not go` : ""}.`, 9, [church.name, caller.name, target.name, ...joined.map((x) => x.name), ...refused.map((x) => x.name)], { why });
  for (const x of [caller, ...joined, ...refused]) {
    const h = rulerOf(realm, x);
    if (h?.alive) h.legit = legitOf(realm, x, h, day);
  }
  return true;
}

// ---- Scandal and schism (step 5) ----

/** A church's coffer is far richer than a church of its flock should be. */
export const RICH = knob("faith.rich", 500, [0, 2000], "---- Scandal and schism (step 5) ---- A church's coffer is far richer than a church of its flock should be.", { int: true });

const CRIMES = ["skimming the tithes", "selling pardons", "keeping the poor box for themselves", "taking a bribe to bless a bad marriage"];

/** The priests of a church: figures with the role, in its kingdoms or its own, alive and tracked. */
function priestsOf(realm: Realm, church: RealmFaction): Figure[] {
  const kingdoms = new Set<string>();
  for (const k of Object.values(realm.kingdoms)) if (churchOfKingdom(realm, k)?.id === church.id) kingdoms.add(k.id);
  return Object.values(realm.figures)
    .filter((f) => f.alive && !f.talks && f.role === "priest" && (f.faction === church.id || (f.home && kingdoms.has(realm.settlements[f.home]?.kingdom ?? ""))))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** A tenet to take in place of one dropped, one the church does not teach (and not mercy against martial). */
function pickTenet(realm: Realm, faith: string, have: string[], dropped: string): string {
  const all = tenets().map((t) => t.id).filter((t) => !have.includes(t) && t !== dropped && !(t === "mercy" && have.includes("martial")) && !(t === "martial" && have.includes("mercy")));
  return all[Math.floor(unitFor(realm.seed, "reform-tenet", faith, dropped) * all.length)] ?? dropped;
}

/**
 * Each year: a rich church may have a priest caught in a crime (news; the scandal builds); a church of great power with a rich coffer and
 * scandal in it is split by a reformer priest (`split`, one tenet changed), and a crown at odds with the old church may take the reform.
 */
export function scandalYear(realm: Realm, day: number, store?: Pick<WorldStore, "people" | "social">): void {
  const st = peekFaith(realm);
  if (!st) return;
  const cs = crownOf(realm);
  for (const church of faithFactions(realm).filter((f) => f.kind === "order")) {
    const n = cs.scandal[church.id] ?? 0;
    if (church.wealth >= RICH() && unitFor(realm.seed, "priest-crime", church.id, day) < 0.4) {
      const p = priestsOf(realm, church)[Math.floor(unitFor(realm.seed, "priest-who", church.id, day) * 7) % Math.max(1, priestsOf(realm, church).length)];
      if (p) {
        const crime = CRIMES[Math.floor(unitFor(realm.seed, "priest-what", church.id, day) * CRIMES.length)]!;
        addDeed(p, `was caught ${crime}`);
        cs.scandal[church.id] = n + 1;
        tally(realm, "priest_scandals");
        realmNews(realm, day, p.home, "scandal", `${p.name}, a priest of ${church.name}, was caught ${crime} while the church's coffer holds ${church.wealth} copper.`, 6, [p.name, church.name], { why: "a rich church, and priests who help themselves" });
        continue;
      }
    }
    cs.scandal[church.id] = Math.max(0, n - 0.5);
  }
  for (const church of faithFactions(realm).filter((f) => f.kind === "order" && st.faiths[f.id])) trySchism(realm, church, day, store);
}

function trySchism(realm: Realm, church: RealmFaction, day: number, store?: Pick<WorldStore, "people" | "social">): void {
  const st = peekFaith(realm)!;
  const cs = crownOf(realm);
  const fa = st.faiths[church.id]!;
  if ((cs.scandal[church.id] ?? 0) < 2 || church.wealth < RICH()) return;
  if (cs.schisms.some((s) => s.from === church.id && day - s.day < 5 * year()) || cs.schisms.filter((s) => day - s.day < 20 * year()).length >= 3) return;
  // High power: in some kingdom it stands in, as a great church or as a state faith.
  const high = liveKingdoms(realm).some((k) => churchOfKingdom(realm, k)?.id === church.id && (powerEntry(realm, k.id, day)?.faith === church.id ? powerEntry(realm, k.id, day)!.power : 0) >= 55);
  if (!high || unitFor(realm.seed, "schism", church.id, day) >= 0.5) return;
  const priests = priestsOf(realm, church).filter((f) => f.id !== church.leader);
  let reformer = priests.filter((f) => f.ambition >= 0.5 && (f.devotion ?? 0.6) >= 0.5).sort((a, b) => b.ambition * (b.devotion ?? 0.6) - a.ambition * (a.devotion ?? 0.6) || a.id.localeCompare(b.id))[0];
  const seat = church.seat ? realm.settlements[church.seat] : undefined;
  reformer ??= seat ? (fromCrowd(realm, seededRng(Math.floor(unitFor(realm.seed, "reformer", church.id, day) * 2 ** 31)), { role: "priest", home: seat.id, tier: "C", age: 40, species: "human" }, day, { site: seat.id, jobs: ["priest"], why: `rose to reform ${church.name}`, ref: `reformer:${church.id}` }) ?? undefined) : undefined;
  if (!reformer || !reformer.home) return;
  const dropIdx = unitFor(realm.seed, "reform-drop", church.id, day) < 0.5 ? 0 : 1;
  const dropped = fa.tenets[dropIdx]!;
  const took = pickTenet(realm, church.id, fa.tenets, dropped);
  const rng = seededRng(Math.floor(unitFor(realm.seed, "reform-split", church.id, day) * 2 ** 31));
  const nf = split(realm, church, reformer, day, rng, `${reformer.name}, a priest of ${church.name}, would reform a church grown rich while its priests were caught in sin`);
  delete nf.charter;
  nf.kind = "order";
  const nt = [...fa.tenets];
  nt[dropIdx] = took;
  st.faiths[nf.id] = { id: nf.id, tenets: nt, deity: fa.deity, holy: nf.seat, founded: day, reformOf: { from: church.id, dropped, took } };
  nf.creed = nt.map((t) => tenetById(t)?.words ?? t).join("; ");
  cs.scandal[church.id] = 0;
  tally(realm, "schisms");
  // The flock of the reformer's place: the devout who heard them out take the reformed faith.
  if (store && reformer.home) {
    const rows = (store.people.loadSite(reformer.home, "full") as Array<import("../../store/peopleStore.js").PersonRow>).filter((r) => r.death === null && !r.away && r.job !== "child" && beliefOf(r)?.faith === church.id);
    for (const r of rows) if (unitFor(realm.seed, "reform-follow", nf.id, r.id) < 0.4) store.people.update(r.id, { faith: beliefCell(nf.id, (beliefOf(r)?.devotion ?? 0.5) + 0.1) });
  }
  const adopted: string[] = [];
  for (const k of liveKingdoms(realm)) {
    if (policyOf(realm, k.id, "state_faith", day) !== church.id) continue;
    const ruler = rulerOf(realm, k);
    if (!ruler?.alive) continue;
    const at = realm.settlements[reformer.home]?.kingdom === k.id;
    const feud = !!excommunicated(realm, k.id);
    if (!(feud || (at && unitFor(realm.seed, "reform-adopt", k.id, nf.id) < 0.3 + 0.3 * ruler.greed))) continue;
    if (adopted.length > 0) break;
    setPolicy(realm, k.id, "state_faith", nf.id, day, `${k.name} took the reformed faith of ${nf.name}`);
    refreshPower(realm, k.id);
    adopted.push(k.id);
    tally(realm, "reform_adopted");
    realmNews(realm, day, k.capital, "faith", `${k.name} takes ${nf.name} as its faith, and ${church.name} denounces the crown.`, 9, [k.name, nf.name, church.name, ruler.name], { why: feud ? "the crown was at odds with the old church" : "the crown saw its own gain in the reform" });
    church.stances[nf.id] = -80;
    nf.stances[church.id] = -80;
  }
  cs.schisms.push({ day, from: church.id, to: nf.id, by: reformer.id, dropped, took, adopted });
  realmNews(realm, day, reformer.home, "faith", `A reformer, ${reformer.name}, has split ${church.name}: ${nf.name} drops "${tenetById(dropped)?.words ?? dropped}" and teaches "${tenetById(took)?.words ?? took}".`, 9, [reformer.name, church.name, nf.name], { why: "the church's coffer and its priests' sins" });
}

// ---- The day ----

/** Pending grievances are held on any day a store is there; the rest of the season's work runs on its own days. */
export function crownRealmDay(realm: Realm, day: number, store?: Pick<WorldStore, "people" | "social">): void {
  if (!config.society.belief) return;
  crowningsDay(realm, day, store);
  const season = seasonDays();
  if (store) {
    const cs = peekCrown(realm);
    if (cs) for (const q of cs.quarrels) if (q.ended === undefined && (q.owed ?? 0) > 0 && q.since < day) {
      grievances(realm, q, day, store);
      q.owed = 0;
    }
  }
  if (day % season === 3) quarrelsSeason(realm, day, store);
  if (day % season === 5) clergyTaxSeason(realm, day);
  if (day % year() === 7) scandalYear(realm, day, store);
}

// ---- The bounds ----

export interface CrownBound {
  name: string;
  phase: string;
  ok: boolean;
  detail: string;
}

/** N76's bounds for steps 3-5: `quarrels-end` and `faith-wars-rare`. */
export function checkCrownBounds(realm: Realm): CrownBound[] {
  const day = realm.day;
  const cs = peekCrown(realm);
  const bans = (cs?.quarrels ?? []).filter((q) => q.kind === "excommunication");
  const done = bans.filter((q) => q.ended !== undefined || day - q.since >= QUARREL_DAYS);
  const good = done.filter((q) => q.how === "lifted" || q.how === "fell");
  const open = bans.filter((q) => q.ended === undefined && day - q.since > QUARREL_DAYS + seasonDays());
  const holy = realm.wars.filter(isHoly);
  const overlap = holy.some((a) => holy.some((b) => a !== b && a.start < (b.end ?? Infinity) && b.start < (a.end ?? Infinity)));
  const crowded = holy.some((a) => holy.filter((b) => b.start >= a.start && b.start < a.start + 10 * year()).length > 2);
  return [
    { name: "quarrels-end", phase: "N76", ok: open.length === 0 && (done.length === 0 || good.length * 2 >= done.length), detail: `${bans.length} bans passed, ${done.length} over: ${good.length} lifted or ended with the ruler's fall; ${open.length} older than two years still on` },
    { name: "faith-wars-rare", phase: "N76", ok: !overlap && !crowded, detail: `${holy.length} holy wars called${overlap ? ", two at once" : ""}${crowded ? ", more than two in a decade" : ""}` },
  ];
}

/** The last quarrel of a kingdom, in words, for the player's page (null if there has been none). */
export function lastQuarrelWords(realm: Realm, kingdom: string): string | null {
  const q = (peekCrown(realm)?.quarrels ?? []).filter((x) => x.k === kingdom).at(-1);
  if (!q) return null;
  const church = realm.factions[q.faith]?.name ?? "the church";
  const ruler = realm.figures[q.ruler]?.name ?? "the ruler";
  if (q.kind === "seizure") return `${ruler} seized the goods of ${church} (day ${q.since})${q.ended !== undefined ? ", and it is forgotten now" : ""}.`;
  if (q.ended === undefined) return `${church} has cast out ${ruler} (day ${q.since}): ${q.why}.`;
  return q.how === "lifted" ? `${church} cast out ${ruler} (day ${q.since}) and lifted its ban when they gave in.` : q.how === "fell" ? `${church} cast out ${ruler} (day ${q.since}); the ban ended with their fall.` : `${church}'s ban on ${ruler} (day ${q.since}) came to nothing.`;
}


