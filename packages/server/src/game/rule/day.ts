import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import { rowsAt } from "../realm/crowd.js";
import { fromCrowd } from "../realm/crowd.js";
import { addDeed, killFigure, titled } from "../realm/figures.js";
import { realmNews, tally } from "../realm/log.js";
import { install } from "../realm/politics.js";
import type { Figure, Kingdom, Realm } from "../realm/types.js";
import { speciesOf } from "../../world/species.js";
import { councilDay, sitting } from "./council.js";
import { legitDay, legitOf, pretendersDay } from "./legitimacy.js";
import { addClaim, bornRule, noteReign, peekRuleState, ruleStateOf } from "./model.js";
import { watchDay } from "./bounds.js";
import { orderDay } from "./order.js";
import { recordChange } from "./change.js";
import { moveCapital } from "../realm/diplomacy.js";

/**
 * The realm's day for the rule (N75): each kingdom's form of rule written down on the first day it is looked at (a kingdom founded in play
 * rolls its own, a free city's council carried over), the councils' votes, regents handing the throne to a heir who has come of age, the
 * houses growing children, the claims fading or passing to heirs, and each season legitimacy and the pretenders it lets rise. Everything is
 * from hashed seeds, and a kingdom is a handful of figures, never a loop over the realm's people.
 */
const adult = (f: Figure, day: number): boolean => f.life.stage !== "young" && (day - f.life.bornOnDay) / config.daysPerYear >= speciesOf(f.species).adultAge;

/** Write down every standing kingdom's rule, and note a head the story did not install through `install` (a founder crowned, a ruler set by hand). */
export function ensureRules(realm: Realm, day: number): void {
  const rs = ruleStateOf(realm);
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    if (!k.rule) {
      const rule = bornRule(realm, k);
      const city = rs.cities[k.capital];
      if (k.founded && city) {
        // A free city that held out and became a kingdom keeps its council: the seats, the franchise and the speaker carry over.
        rule.form = "council";
        rule.franchise = city.franchise;
        rule.seats = [...city.seats];
        if (city.speaker) rule.speaker = city.speaker;
        rule.term = city.term;
        rule.nextVote = city.nextVote;
        rule.why = `${realm.settlements[k.capital]?.name ?? "the city"} was governed by a council before it was a kingdom`;
        delete rs.cities[k.capital];
      }
      k.rule = rule;
      if (ruler?.alive) {
        rule.how = k.founded ? "first" : "heir";
        noteReign(realm, k, ruler, rule.how, k.founded?.day ?? 0);
        ruler.legit = legitOf(realm, k, ruler, day);
      }
      tally(realm, `rule_${rule.form}`);
      continue;
    }
    if (ruler?.alive && k.rule.head !== ruler.id) {
      noteReign(realm, k, ruler, "appointed", day);
      ruler.legit = legitOf(realm, k, ruler, day);
    }
  }
}

/** A regent's task ends when the heir is grown: the throne is handed over, or (an ambitious, disloyal regent) kept. */
function regencyDay(realm: Realm, k: Kingdom, day: number): void {
  const rule = k.rule;
  if (!rule?.regent) return;
  const heir = realm.figures[rule.regent.for];
  const regent = realm.figures[rule.regent.who];
  const seat = realm.settlements[k.capital];
  if (!heir?.alive || !regent?.alive || k.ruler !== regent.id || !seat) {
    delete rule.regent;
    if (regent && k.ruler === regent.id) delete regent.style;
    return;
  }
  if (!adult(heir, day)) return;
  delete rule.regent;
  if (regent.ambition > 0.7 && regent.loyalty < 0.35 && unitFor(realm.seed, "regent-keeps", k.id, regent.id) < 0.5) {
    // A usurpation: the regent keeps the throne, and the heir has a claim.
    rule.how = "usurper";
    delete regent.style;
    regent.legit = legitOf(realm, k, regent, day);
    addClaim(realm, heir, k, 70, day, `was the rightful heir, and ${regent.name} would not hand over the throne`);
    tally(realm, "regents_kept");
    recordChange(realm, k, { day, kind: "usurpation", from: rule.form, to: rule.form, why: `${regent.name} kept the throne of ${k.name} from the heir ${heir.name}`, was: { form: rule.form } });
    realmNews(realm, day, seat.id, "succession", `${regent.name} will not hand the throne of ${k.name} to ${heir.name}, who has come of age: the regent keeps it.`, 8, [regent.name, heir.name, k.name], { why: "the regent was ambitious, and the heir had too few friends at court" });
    return;
  }
  regent.role = "noble";
  delete regent.style;
  addDeed(regent, `handed the throne of ${k.name} to ${heir.name}`);
  install(realm, seat, heir, day, "heir");
  tally(realm, "regents_handed");
  realmNews(realm, day, seat.id, "succession", `${titled(heir)} has come of age and takes the throne of ${k.name} from ${regent.name}, who ruled for them.`, 8, [heir.name, regent.name, k.name], { why: "the regent's task is done" });
}

/** A year's turn for a house: a ruler's child may be born (where people are a count); a regent with designs may be rid of the heir. */
function houseDay(realm: Realm, k: Kingdom, day: number): void {
  const head = k.ruler ? realm.figures[k.ruler] : undefined;
  const seat = realm.settlements[k.capital];
  if (!head?.alive || !seat || seat.kingdom !== k.id) return;
  const rule = k.rule!;
  if (rule.regent) {
    const heir = realm.figures[rule.regent.for];
    if (heir?.alive && head.ambition > 0.7 && head.loyalty < 0.35 && unitFor(realm.seed, "regent-plot", k.id, day) < 0.05) {
      killFigure(realm, heir, day, "died young, and some whisper that the regent had a hand in it");
      rule.how = "usurper";
      delete rule.regent;
      delete head.style;
      head.legit = legitOf(realm, k, head, day);
      tally(realm, "heirs_lost");
      realmNews(realm, day, seat.id, "scandal", `${heir.name}, the child heir of ${k.name}, has died, and some whisper that ${head.name}, who rules for them, had a hand in it.`, 7, [heir.name, head.name, k.name], { why: "the regent had much to gain" });
    }
    return;
  }
  if (rule.form === "council" || rule.form === "church") return;
  const years = (day - head.life.bornOnDay) / config.daysPerYear;
  const kids = Object.values(realm.figures).filter((f) => f.alive && f.parents?.includes(head.id));
  // Where the capital's people are rows, a ruler's children are theirs (raised when the time comes); only where they are a count is a child of the house raised here.
  if (rowsAt(seat.id) || years < 18 || years > 55 || kids.length >= 2 || unitFor(realm.seed, "house-child", k.id, day) >= 0.3) return;
  const rng = streamFor(realm.seed, "house", k.id, day);
  const child = fromCrowd(realm, rng, { role: "noble", home: seat.id, tier: "G", age: Math.floor(rng() * 5), species: head.species, parents: [head.id], renown: 0 }, day, { site: seat.id, why: `was born to ${head.name}`, ref: `child:${head.id}:${day}` });
  if (!child) return;
  child.house = head.house;
  tally(realm, "house_children");
}

/** Claims fade two points a year; a claimant who has died passes it (at six tenths) to their eldest living child, or it is forgotten. */
function claimsYear(realm: Realm, day: number): void {
  const rs = peekRuleState(realm);
  if (!rs) return;
  const next: typeof rs.claims = [];
  for (const c of rs.claims) {
    const k = realm.kingdoms[c.k];
    if (!k || k.fallen) continue;
    const who = realm.figures[c.who];
    const strength = c.strength - 2;
    if (who?.alive) {
      if (strength >= 8) next.push({ ...c, strength });
      continue;
    }
    const heir = Object.values(realm.figures).filter((f) => f.alive && f.parents?.includes(c.who)).sort((a, b) => a.life.bornOnDay - b.life.bornOnDay || a.id.localeCompare(b.id))[0];
    const passed = Math.round(strength * 0.6);
    if (heir && passed >= 8 && !next.some((x) => x.who === heir.id && x.k === c.k)) next.push({ who: heir.id, k: c.k, strength: passed, since: day, why: `inherited the claim of ${who?.name ?? "their parent"}` });
  }
  rs.claims = next;
}

/**
 * A standing kingdom whose capital is no longer its own (taken, set free by rebels whose leader died, broken away) holds court at its next
 * greatest place (realm/diplomacy.ts `moveCapital`); and a kingdom with no ruler and no sitting council whose seat has a living head crowns
 * that head, so no crown stands headless past a day for want of someone to install.
 */
function seatDay(realm: Realm, day: number): void {
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen) continue;
    const seat = realm.settlements[k.capital];
    if (seat && seat.kingdom !== k.id) moveCapital(realm, k, seat, day);
    const now = realm.settlements[k.capital];
    if (!now || now.kingdom !== k.id) continue;
    const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
    if (ruler?.alive || (!k.ruler && sitting(realm, k.rule ?? {}).length > 0)) continue;
    const head = now.leader ? realm.figures[now.leader] : undefined;
    if (head?.alive && !k.rule?.regent) install(realm, now, head, day, "the seat's lord took the empty throne");
  }
}

/** The rule's day, called by society/day.ts after the other peoples' kingdoms are written and before the laws are weighed. */
export function ruleRealmDay(realm: Realm, day: number, store?: WorldStore): void {
  ensureRules(realm, day);
  seatDay(realm, day);
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen && k.rule).sort((a, b) => a.id.localeCompare(b.id));
  for (const k of ks) regencyDay(realm, k, day);
  councilDay(realm, day, store);
  legitDay(realm, day);
  pretendersDay(realm, day);
  watchDay(realm, day);
  orderDay(realm, day, store);
  if (day % config.daysPerYear === 0) {
    for (const k of ks) houseDay(realm, k, day);
    claimsYear(realm, day);
  }
}
