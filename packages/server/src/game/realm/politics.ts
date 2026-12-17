import { fromCrowd } from "./crowd.js";
import { fromTransit, toTransit } from "./ledger.js";
import { config } from "../../config.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { tierIndex, type Tier } from "../life.js";
import { addDeed, addRenown, leaderRole, residents, titled } from "./figures.js";
import { foundFaction, join, leave, standing } from "./factions.js";
import { crownRested, declareWar, payTreaties, raid, warOf } from "./diplomacy.js";
import { realmNews, tally } from "./log.js";
import { settlementSide } from "./military.js";
import { SETTLEMENT_KINDS, type Figure, type Realm, type Settlement } from "./types.js";
import { legitOf } from "../rule/legitimacy.js";
import { ensureRule, noteReign } from "../rule/model.js";
import { succeedAtCapital } from "../rule/succession.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Hierarchy and taxes (N13.3). Every settlement has a head (elder, village head,
 * mayor, lord, king or queen) who answers to the head of its liege, up to the
 * crown. Twice a year (TAX_DAYS) each place pays its liege a share of its coffers, from the
 * hamlets up, so coin climbs the chain the same day; in war the crown asks more.
 * A head too poor, greedy or disloyal to pay falls behind; the liege sends men to
 * collect, and a place strong and stubborn enough breaks away (and its crown
 * comes for it: game/realm/diplomacy.ts). A dead head is replaced by their heir;
 * a close, ambitious rival may refuse them and found rebels.
 */
/**
 * Taxes fall due twice a year (24 days at 48). Tributes and wages are paid the same day, and a liege sends men to collect
 * arrears only then, so how often a place is squeezed is stated over the year, not in days.
 */
export const TAX_DAYS = Math.max(1, Math.round(config.daysPerYear / 2));
/** Extra share the crown asks while at war. */
export const WAR_TAX = knob("realm.war_tax", 0.06, [0, 1], "Extra share the crown asks while at war.");

/** Hand over coin nobody carried (no clerk to send, or a road that doesn't join): the day after it was taken. */
export function settleTransit(realm: Realm, day: number): void {
  const keep: Realm["transit"] = [];
  for (const t of realm.transit) {
    if (t.journey || t.day >= day) keep.push(t);
    else fromTransit(realm, `s:${t.to}`, t.amount, day);
  }
  realm.transit = keep;
}

/** Is today a tax day? */
export const isTaxDay = (day: number) => day % TAX_DAYS === 0;

/** Will this head pay? Poor places can't; greedy, disloyal heads won't. */
export function willPay(realm: Realm, s: Settlement): boolean {
  if (s.treasury < 20 || s.prosperity < 18) return false;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  if (!lead) return true;
  return !(lead.greed > 0.75 && lead.loyalty < 0.3);
}

/** Taxes: from the bottom of the chain up. Then tributes and wages (treaties). */
export function taxDay(realm: Realm, day: number, rng: Rng): void {
  const order = [...SETTLEMENT_KINDS];
  // A waystation (an inn and a few houses on the road) keeps no coffers of its own to tax: its lord sent men every tax day to take
  // the arrears by force, and lost a hundred of his own people a year doing it (N31's marks-bounded: the graves of the raiders).
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && s.liege).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const s of places) {
    const liege = realm.settlements[s.liege!];
    if (!liege || liege.abandoned) continue;
    const war = s.kingdom && warOf(realm, `k:${s.kingdom}`) ? WAR_TAX() : 0;
    if (!willPay(realm, s)) {
      // A place with nothing to give is let off for the year: its lord's men raided a village too poor to pay every tax day, burned the
      // fields it would have paid from, and carried off nothing (N26G's fields-feed, N22's food-band). A head who won't pay is another matter.
      if (s.treasury < 20 || s.prosperity < 18) {
        tally(realm, "taxes_remitted");
        continue;
      }
      s.arrears += 1;
      tally(realm, "unpaid");
      if (s.arrears >= 2) collect(realm, s, liege, day, rng);
      continue;
    }
    // The coin goes up the road with the lord's clerk (N26 Part E): it is in the liege's coffers when he arrives.
    const due = toTransit(realm, s.id, liege.id, Math.round(s.treasury * (s.taxRate + war)), day);
    s.arrears = 0;
    tally(realm, "taxes", due);
    realmNews(realm, day, s.id, "tax", `${s.name} paid ${Math.max(1, Math.round(due / 100))} gold in taxes to ${liege.name}${war ? ", more than usual for the war" : ""}.`, 2, [s.name, liege.name]);
  }
  payTreaties(realm, day);
}

/** A liege collects what it's owed: by force if it's stronger, or the place breaks away. */
function collect(realm: Realm, s: Settlement, liege: Settlement, day: number, rng: Rng): void {
  const mine = settlementSide(realm, liege, { defending: false });
  const theirs = settlementSide(realm, s).strength;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  if (s.arrears >= 3 && lead && lead.ambition > 0.5 && theirs > mine.strength * 0.8 && s.kind !== "hamlet") {
    breakAway(realm, s, day, rng);
    return;
  }
  if (mine.strength > theirs * 1.2 && rng() < 0.6) {
    if (raid(realm, mine, `s:${liege.id}`, s, day, rng, "unpaid taxes")) s.arrears = 0;
  }
}

/** A settlement (and those under it) breaks free of its liege and crown; rebels form, and the crown will come. */
export function breakAway(realm: Realm, s: Settlement, day: number, rng: Rng): void {
  const crown = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  const liege = s.liege ? realm.settlements[s.liege] : undefined;
  s.liege = null;
  s.freeSince = day;
  s.arrears = 0;
  for (const x of Object.values(realm.settlements)) if (x === s || inChain(realm, x, s.id)) x.kingdom = null;
  if (crown) crown.opinion[`free:${s.id}`] = -60;
  if (lead) {
    lead.superior = null;
    if (crown && lead.faction === crown.crown) leave(realm, lead);
    addRenown(lead, 10);
    addDeed(lead, `led ${s.name} out from under ${liege?.name ?? "its liege"}`);
    foundFaction(realm, rng, { kind: "rebels", founder: lead, seat: s.id, creed: `${s.name} answers to no one`, why: "it would pay no more taxes" }, day);
    lead.role = leaderRole(s.kind);
  }
  tally(realm, "breakaways");
  realmNews(realm, day, s.id, "breakaway", `${s.name} has broken away from ${liege?.name ?? "its liege"}${crown ? ` and ${crown.name}` : ""}: ${lead ? titled(lead) : "its people"} will pay no more taxes.`, 8, [s.name, ...(liege ? [liege.name] : []), ...(crown ? [crown.name] : []), ...(lead ? [lead.name] : [])], { why: "it would pay no more taxes" });
  // A crown still resting from a war lets it go for now: it may want the town back later (diplomacy.ts).
  if (crown && !warOf(realm, `k:${crown.id}`) && crownRested(realm, crown.id, day)) declareWar(realm, [`k:${crown.id}`], [`s:${s.id}`], day, `${s.name} broke away`);
}

function inChain(realm: Realm, s: Settlement, top: string): boolean {
  const seen = new Set<string>();
  let cur = s.liege;
  while (cur && !seen.has(cur)) {
    if (cur === top) return true;
    seen.add(cur);
    cur = realm.settlements[cur]?.liege ?? null;
  }
  return false;
}

/** Heads for places with none: the heir (a child of the last, else the most renowned), or someone appointed. */
export function successionDay(realm: Realm, day: number, rng: Rng): void {
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned || (s.leader && realm.figures[s.leader]?.alive)) continue;
    // A kingdom's capital is filled by its form of rule (N75, game/rule/succession.ts): by the law of inheritance, a vote, a council's speaker, the
    // clergy or the strongest. Every other place keeps the old rule below. Nobody to seat by the form's way: the old rule raises someone.
    const realmOf = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
    if (realmOf && !realmOf.fallen && realmOf.capital === s.id && succeedAtCapital(realm, realmOf, s, day, rng)) continue;
    const old = s.leader ? realm.figures[s.leader] : undefined;
    // Not someone whose own faction would be left with nobody named in it: taking the seat swears them to the crown (`install`), and the
    // church they alone kept (a new people's priest, say) would be dissolved for it (N22's faiths-persist).
    const keepsAlone = (f: Figure) => {
      const fac = f.faction ? realm.factions[f.faction] : undefined;
      return !!fac && fac.kind !== "crown" && fac.dissolved === undefined && fac.members.filter((m) => m !== f.id && realm.figures[m]?.alive).length === 0;
    };
    const candidates = residents(realm, s.id).filter((f) => !f.talks && f.life.stage !== "young" && !["bandit", "bandit chief", "beast"].includes(f.role) && !keepsAlone(f));
    const score = (f: Figure) => standing(f) + (old && f.parents?.includes(old.id) ? 30 : 0);
    candidates.sort((a, b) => score(b) - score(a));
    let heir = candidates[0];
    const rival = candidates[1];
    let appointed = false;
    if (!heir) {
      const liege = s.liege ? realm.settlements[s.liege] : undefined;
      // One of its own people is raised to it (by row where they are rows: realm/crowd.ts); nobody is made up for the seat.
      const raised = fromCrowd(realm, rng, { role: leaderRole(s.kind), home: s.id, tier: (["G", "F", "E", "D", "C"] as Tier[])[Math.min(4, SETTLEMENT_KINDS.indexOf(s.kind))]!, age: 30 + Math.floor(rng() * 20), renown: 15 }, day, { site: s.id, jobs: ["noble", "merchant", "priest", "smith", "innkeeper", "farmer"], why: `was raised to head ${s.name}`, ref: `heir:${s.id}` });
      if (!raised) continue;
      heir = raised;
      appointed = liege !== undefined;
    }
    install(realm, s, heir, day);
    tally(realm, "successions");
    realmNews(realm, day, s.id, "succession", `${titled(heir)} is the new head of ${s.name}${old ? `, after ${old.name}` : ""}${appointed ? ", appointed from above" : ""}.`, s.kind === "capital" ? 8 : s.kind === "city" ? 6 : 4, [heir.name, s.name, ...(old ? [old.name] : [])], { why: appointed ? "no one in the place could lead, so the liege appointed a head" : old && heir.parents?.includes(old.id) ? "the old head's child, and the most standing" : "the most standing of those who lived there" });
    // A rival who won't bow: they found rebels (at the capital, a pretender to the crown: more likely the weaker the new ruler's hold, N75 step 3).
    const hold = s.kind === "capital" && heir.legit !== undefined ? pretenderLegit(heir.legit) : 0.5;
    if (rival && score(heir) - score(rival) < 10 && rival.ambition > 0.65 && rival.loyalty < 0.5 && rng() < hold) {
      const fac = foundFaction(realm, rng, { kind: "rebels", founder: rival, seat: s.id, creed: s.kind === "capital" ? `${rival.name} for the crown` : `${rival.name} should rule ${s.name}`, why: `${rival.name} would not bow to ${heir.name}` }, day);
      for (const f of residents(realm, s.id)) if (f !== rival && f !== heir && !f.talks && f.loyalty < 0.35 && rng() < 0.5) join(realm, f, fac);
    }
  }
  refreshHierarchy(realm);
}

/**
 * The court seats a kingdom's crown keeps besides the heads of places: a noble house at the capital and the
 * city, and a captain at the capital, the city and each town (as `generateRealm` seats them).
 */
export function courtSeats(s: Settlement): Array<"noble" | "captain"> {
  return s.kind === "capital" || s.kind === "city" ? ["noble", "captain"] : s.kind === "town" ? ["captain"] : [];
}

/** A day's chance an empty court seat is filled: a story-day thing, not a yearly one (about four days). */
const COURT_FILL_CHANCE = knob("realm.court_fill_chance", 0.25, [0, 1], "A day's chance an empty court seat is filled: a story-day thing, not a yearly one (about four days).");
/** Who may be made captain: those who already bear arms. */
const CAPTAIN_FROM: Figure["role"][] = ["guard", "adventurer", "hunter"];

/**
 * Empty court seats filled (sworn to the crown): a noble's grown child takes up the house, else the crown raises a
 * new one; a captain is the most standing of the place's guards, adventurers and hunters, else one is sent.
 * Without this a crown only ever shrinks: the dead leave it and only the heads of places were replaced.
 */
export function courtDay(realm: Realm, day: number, rng: Rng): void {
  const byHome = new Map<string, Figure[]>();
  for (const f of Object.values(realm.figures)) {
    if (!f.alive || f.home === null || f.role === "beast") continue;
    const at = byHome.get(f.home);
    if (at) at.push(f);
    else byHome.set(f.home, [f]);
  }
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    const kingdom = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
    const crown = kingdom ? realm.factions[kingdom.crown] : undefined;
    if (s.abandoned || !crown || crown.dissolved || courtSeats(s).length === 0) continue;
    const here = byHome.get(s.id) ?? [];
    for (const role of courtSeats(s)) {
      if (here.some((f) => f.role === role && f.faction === crown.id)) continue;
      if (rng() >= COURT_FILL_CHANCE()) continue;
      const free = here.filter((f) => !f.faction && !f.talks && f.life.stage !== "young" && f.id !== s.leader);
      const nobleBorn = (f: Figure) => (f.parents ?? []).some((p) => ["noble", "ruler", "lord"].includes(realm.figures[p]?.role ?? ""));
      const pool = free.filter((f) => (role === "noble" ? nobleBorn(f) : CAPTAIN_FROM.includes(f.role))).sort((a, b) => standing(b) - standing(a));
      const raised = pool[0];
      const tiers: Tier[] = role === "captain" && s.kind !== "town" ? ["D", "C"] : ["E", "D"];
      const f = raised ?? fromCrowd(realm, rng, { role, home: s.id, tier: tiers[Math.floor(rng() * tiers.length)]!, age: 25 + Math.floor(rng() * 25), renown: 20 }, day, { site: s.id, jobs: role === "noble" ? ["noble", "knight", "merchant"] : ["guard", "knight", "sellsword", "soldier", "hunter"], why: role === "noble" ? `was raised to a noble house in ${s.name}` : `was made captain of ${s.name}`, ref: `court:${s.id}:${role}` });
      if (!f) continue;
      f.role = role;
      join(realm, f, crown);
      addRenown(f, 5);
      addDeed(f, role === "noble" ? `took up a noble house in ${s.name}` : `was made captain of ${s.name}`);
      here.push(f);
      tally(realm, "court");
      realmNews(realm, day, s.id, "court", role === "noble" ? `${f.name} ${raised ? "takes up" : "is raised to"} a noble house in ${s.name}, sworn to ${crown.name}.` : `${f.name} is made captain of ${s.name} for ${crown.name}.`, 3, [f.name, s.name], { why: raised ? (role === "noble" ? "a noble's child came of age to an empty house" : "the most standing of those who bear arms there") : "no one of standing there fit the seat, so the crown raised one of its people" });
    }
  }
  refreshHierarchy(realm);
}

/** A day's chance that a village or hamlet with no hunter left raises one from its own people (about once a season). */
export const HUNTER_RISES = knob("realm.hunter_rises", 1 / 12, [0, 1], "A day's chance that a village or hamlet with no hunter left raises one from its own people (about once a season).");

/**
 * Someone always takes up the bow: a village or hamlet whose hunters are all dead (fallen defending it, lost in a nest they went to
 * clear) has one of its own people take their place. Without it the realm's hunters only ever died, four in five by the tenth year
 * (N42's adventurer-deaths), and the places they kept were left to the wolves.
 */
export function huntersDay(realm: Realm, day: number): void {
  const hunting = new Set(Object.values(realm.figures).filter((f) => f.alive && f.role === "hunter" && f.home).map((f) => f.home!));
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (s.abandoned || s.fallen || s.way || s.species || (s.kind !== "hamlet" && s.kind !== "village") || s.population < 15 || hunting.has(s.id)) continue;
    if (unitFor(realm.seed, "hunter-rises", s.id, day) >= HUNTER_RISES()) continue;
    const rng = streamFor(realm.seed, "hunter", s.id, day);
    const why = `took up the bow for ${s.name}`;
    const f = fromCrowd(realm, rng, { role: "hunter", home: s.id, tier: rng() < 0.5 ? "G" : "F", age: 18 + Math.floor(rng() * 15) }, day, { site: s.id, jobs: ["hunter", "labourer", "farmer", "carter", "miner"], why, ref: `hunter:${s.id}` });
    if (!f) continue;
    addDeed(f, why);
    hunting.add(s.id);
    tally(realm, "hunters_risen");
  }
}

/** A pretender's chance at a place, from the new head's legitimacy (a coin toss no longer): none when firm, up to nine in ten when they have none. */
const pretenderLegit = (legit: number): number => (legit >= 50 ? 0 : Math.min(0.9, 0.1 + (50 - legit) / 62.5));

/**
 * Make someone head of a settlement (and ruler of its kingdom, at its capital). `how` says how they came to a throne (N75: heir, elected, council,
 * church, chief, regent, usurper, conqueror, first, appointed); left out, a child of the last head is an heir and anyone else is appointed.
 */
export function install(realm: Realm, s: Settlement, f: Figure, day: number, how?: string): void {
  // A place given up has no head to make (realm/abandon.ts); a stronghold's is its gang's chief.
  if (s.abandoned) return;
  s.leader = f.id;
  f.home = s.id;
  f.role = leaderRole(s.kind);
  addRenown(f, 5);
  addDeed(f, `became head of ${s.name}`);
  const crown = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (crown) {
    const fac = realm.factions[crown.crown];
    if (fac && f.faction !== fac.id) join(realm, f, fac);
    // By id, not by kind: other peoples' kingdoms are seated in a hold made as a town (N75 step 0, A3).
    if (crown.capital === s.id) {
      // A kingdom's head is its ruler whatever size its capital is (another people's capital is made as a town).
      f.role = "ruler";
      const rule = ensureRule(realm, crown);
      const was = rule.head ? realm.figures[rule.head] : undefined;
      crown.ruler = f.id;
      if (fac) fac.leader = f.id;
      noteReign(realm, crown, f, how ?? (was && f.parents?.includes(was.id) ? "heir" : "appointed"), day);
      f.legit = legitOf(realm, crown, f, day);
    }
  }
}

/**
 * The chain of command: heads answer to their liege's head; faction members (not crowns)
 * to their faction's leader; everyone else to the head of where they live.
 */
export function refreshHierarchy(realm: Realm): void {
  const heads = new Set(Object.values(realm.settlements).map((s) => s.leader).filter(Boolean) as string[]);
  for (const f of Object.values(realm.figures)) {
    if (!f.alive) continue;
    const home = f.home ? realm.settlements[f.home] : undefined;
    if (home && home.leader === f.id) {
      const liege = home.liege ? realm.settlements[home.liege] : undefined;
      f.superior = liege?.leader ?? null;
      continue;
    }
    const fac = f.faction ? realm.factions[f.faction] : undefined;
    if (fac && fac.kind !== "crown" && fac.leader && fac.leader !== f.id && realm.figures[fac.leader]?.alive) {
      f.superior = fac.leader;
      continue;
    }
    if (fac && fac.leader === f.id) {
      f.superior = null;
      continue;
    }
    f.superior = home?.leader && home.leader !== f.id && !heads.has(f.id) ? home.leader : f.superior && realm.figures[f.superior]?.alive ? f.superior : null;
  }
}

/** The best fighter's rank in a settlement, for the UI. */
export function topRank(realm: Realm, s: Settlement): Tier {
  return residents(realm, s.id).reduce<Tier>((best, f) => (tierIndex(f.life.tier as Tier) > tierIndex(best) ? (f.life.tier as Tier) : best), "G");
}
