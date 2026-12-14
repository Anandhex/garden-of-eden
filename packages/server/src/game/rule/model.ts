import { pietyOf as kingdomPiety } from "../faith/piety.js";
import { catalogJson, memoCatalog } from "../../catalog/catalog.js";
import { z } from "zod";
import { cultureOfKingdom } from "../culture/model.js";
import { unitFor } from "../dice.js";
import type { Figure, Kingdom, Realm, Rule, RuleForm } from "../realm/types.js";
import { FRANCHISES, RULE_FORMS } from "../realm/types.js";
import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";

/**
 * How a kingdom is ruled (N75, plans/n75-who-rules-and-how.md decisions 1, 2 and 4). `Kingdom.rule` names the form (a hereditary crown, an
 * elected crown, a council, a church, a chiefdom) and what goes with it; it is optional, and a kingdom without one reads as its **born form**,
 * worked out here from the seed, its people and its culture (the same before and after the first day, like `bornWith` for laws), so an old
 * save needs no migration. The realm's first day with the rule step writes it down.
 *
 * The weights are data (`data/rule/forms.json`). Whatever the dice say, a realm always has variety: at least two forms among its kingdoms,
 * and where three or more human kingdoms stand at least one of them elective or a council. The rest of the realm-wide state (the claims on
 * thrones, the reigns kept for the bounds, the votes held and the free cities' councils) is `realm.society.rule`.
 */
const WeightsSchema = z.record(z.string(), z.number().min(0));
const DataSchema = z.object({
  churchPiety: z.number(),
  tradeBuildings: z.array(z.string()),
  species: z.record(z.string(), WeightsSchema),
  culture: z.record(z.string(), WeightsSchema),
  birth: z.record(z.string(), WeightsSchema),
  style: z.record(z.string(), z.string()),
  franchise: z.record(z.string(), z.number()),
});
const DATA = memoCatalog(() => DataSchema.parse(catalogJson("rule", "forms")));
/** The forms of rule (N95: catalog entry rule/forms). */
export function formData(): z.infer<typeof DataSchema> {
  return DATA();
}

/** A claim on a throne (decision 4): who, which kingdom, how strong (0..100), since when and why. */
export interface Claim {
  who: string;
  k: string;
  strength: number;
  since: number;
  why: string;
}

/** One reign, kept for the bounds and the admin: who, how they came to it, from when and (once over) until when. */
export interface Reign {
  k: string;
  who: string;
  how: string;
  from: number;
  to?: number;
}

/** One vote of a council: whose (a kingdom `k:<id>` or a free city `s:<id>`), the day it was due and the day it was held. */
export interface VoteLog {
  at: string;
  due: number;
  held: number;
}

/** A free city's council (decision 1: a council of one place), kept here because a free city has no kingdom to hold it. */
export interface Polity {
  site: string;
  franchise: Rule["franchise"];
  seats: string[];
  speaker?: string;
  term: number;
  nextVote: number;
  since: number;
}

/** One change in how a kingdom is ruled (N77), for the bounds, the admin and the "old laws" a rising may call back. */
export interface Change {
  k: string;
  day: number;
  kind: string;
  from: string;
  to: string;
  why: string;
  /** The pressures that made it (their names and sizes), for "every change has a why naming its pressures". */
  parts?: Array<[string, number]>;
  /** Before the change: the form, franchise and charter, so "the old laws" can bring them back. */
  was?: { form: Rule["form"]; franchise?: Rule["franchise"]; charter?: boolean };
}

export interface RuleState {
  claims: Claim[];
  reigns: Reign[];
  votes: VoteLog[];
  cities: Record<string, Polity>;
  /** The watch for the bounds (rule/bounds.ts): the day each gap began (`capital:<k>`, `headless:<k>`) and the longest of each seen. */
  watch?: { since: Record<string, number>; worst: { capital: number; headless: number } };
  /** N77: every change of how a kingdom is ruled (newest last), the day each kingdom's two-year immunity ends and the day of the realm's last change. */
  changes?: Change[];
  immune?: Record<string, number>;
  lastChange?: number;
  /** N77: the day a crown last refused a charter; petitions (the player's, weighed at the season); the day a ruler's legitimacy first fell under 20; a strong man's war. */
  refused?: Record<string, number>;
  petitions?: Record<string, Array<{ who: string; day: number; weight: number }>>;
  lowSince?: Record<string, number>;
  strongmen?: Record<string, { day: number; war: string }>;
  /** N77 step 4: the player's vote in a council's coming election (by body ref), a seat they stand for, a coup plot waiting on their word, and the money behind a revolution. */
  playerVotes?: Record<string, { for: string; day: number; weight: number }>;
  standing?: Record<string, { day: number; name: string; renown: number; friends: number }>;
  seated?: Record<string, { day: number; until: number }>;
  plots?: Record<string, { who: string; day: number; answer?: "join" | "refuse" }>;
}

export function ruleStateOf(realm: Realm): RuleState {
  const soc = (realm.society ??= {});
  return (soc.rule ??= { claims: [], reigns: [], votes: [], cities: {} }) as RuleState;
}
export const peekRuleState = (realm: Realm): RuleState | undefined => realm.society?.rule as RuleState | undefined;

/** A council's term: two game years. */
export const TERM_DAYS = 2 * config.daysPerYear;

// ---- Born forms ----

type Weights = Record<RuleForm, number>;

/** How devout a kingdom is, 0..1: N76's `Kingdom.piety` when it is there, else a seeded roll (N76 may replace it with the flock's devotion). */
export function pietyOf(realm: Realm, k: Kingdom): number {
  return kingdomPiety(realm, k.id);
}

/** A capital rich in trade: a market of the second rank or a guild hall. */
function tradeRich(realm: Realm, k: Kingdom): boolean {
  const b = realm.settlements[k.capital]?.buildings ?? {};
  return formData().tradeBuildings.some((x) => ((b as Record<string, number>)[x] ?? 0) >= (x === "market" ? 2 : 1));
}

/** The weights of each form for a kingdom: its people's, shifted by its culture, its capital's trade and its piety, and (founded in play) its birth. */
export function weightsFor(realm: Realm, k: Kingdom): Weights {
  const d = formData();
  const base = d.species[k.species ?? "human"] ?? d.species.default ?? { crown: 1 };
  const w: Weights = { crown: base.crown ?? 0, elective: base.elective ?? 0, council: base.council ?? 0, church: base.church ?? 0, chief: base.chief ?? 0 };
  const classes = cultureOfKingdom(realm, k.id)?.attitudes.classes;
  const shift = classes ? d.culture[classes] : undefined;
  const birth = k.founded ? d.birth[k.founded.how] : undefined;
  for (const f of RULE_FORMS) w[f] *= (shift?.[f] ?? 1) * (birth?.[f] ?? 1);
  if (!tradeRich(realm, k)) w.council = 0;
  const piety = pietyOf(realm, k);
  w.church = w.church > 0 && piety >= d.churchPiety ? w.church * (1 + 10 * (piety - d.churchPiety)) : 0;
  return w;
}

function pickForm(realm: Realm, k: Kingdom, w: Weights): RuleForm {
  const total = RULE_FORMS.reduce((a, f) => a + w[f], 0);
  if (total <= 0) return "crown";
  let at = unitFor(realm.seed, "rule-form", k.id) * total;
  for (const f of RULE_FORMS) {
    if (at < w[f]) return f;
    at -= w[f];
  }
  return "crown";
}

const isHuman = (k: Kingdom) => !k.species || k.species === "human";

/** The forms the realm's founding kingdoms are born with, with the variety rule applied. Memoised on what it is worked out from. */
const memo = new WeakMap<object, { key: string; forms: Map<string, RuleForm> }>();
function bornForms(realm: Realm): Map<string, RuleForm> {
  const ks = Object.values(realm.kingdoms).filter((k) => !k.founded && !k.rule).sort((a, b) => a.id.localeCompare(b.id));
  const key = ks.map((k) => `${k.id}|${k.species ?? ""}|${k.name}|${k.capital}`).join(";");
  const hit = memo.get(realm.kingdoms);
  if (hit && hit.key === key) return hit.forms;
  const weights = new Map(ks.map((k) => [k.id, weightsFor(realm, k)] as const));
  const forms = new Map(ks.map((k) => [k.id, pickForm(realm, k, weights.get(k.id)!)] as const));
  // Three or more human kingdoms: at least one is elective or a council (the world is not all crowns).
  const humans = ks.filter((k) => !k.fallen && isHuman(k));
  if (humans.length >= 3 && !humans.some((k) => forms.get(k.id) === "elective" || forms.get(k.id) === "council")) {
    const share = (k: Kingdom) => {
      const w = weights.get(k.id)!;
      const t = RULE_FORMS.reduce((a, f) => a + w[f], 0) || 1;
      return (w.elective + w.council) / t + 0.01 * unitFor(realm.seed, "rule-pick", k.id);
    };
    const k = [...humans].sort((a, b) => share(b) - share(a) || a.id.localeCompare(b.id))[0]!;
    const w = weights.get(k.id)!;
    forms.set(k.id, w.council >= w.elective && w.council > 0 ? "council" : "elective");
  }
  // At least two forms in the realm: the kingdom with the best second choice takes it.
  const distinct = new Set([...forms.values()]);
  if (ks.length >= 2 && distinct.size < 2) {
    const only = [...distinct][0]!;
    let best: { k: Kingdom; form: RuleForm; score: number } | null = null;
    for (const k of ks) {
      const w = weights.get(k.id)!;
      for (const f of RULE_FORMS) {
        if (f === only) continue;
        const score = (w[f] > 0 ? w[f] : 0.001) / (RULE_FORMS.reduce((a, x) => a + w[x], 0) || 1) + 0.01 * unitFor(realm.seed, "rule-second", k.id, f);
        if (!best || score > best.score) best = { k, form: f, score };
      }
    }
    if (best) forms.set(best.k.id, best.form);
  }
  memo.set(realm.kingdoms, { key, forms });
  return forms;
}

/** A council's franchise at birth, from the seed (data: guilds most often). */
function bornFranchise(realm: Realm, id: string): NonNullable<Rule["franchise"]> {
  const f = formData().franchise;
  let at = unitFor(realm.seed, "rule-franchise", id) * Object.values(f).reduce((a, b) => a + b, 0);
  for (const name of FRANCHISES) {
    const w = f[name] ?? 0;
    if (at < w) return name;
    at -= w;
  }
  return "guilds";
}

/** What a kingdom is ruled as when nothing is written down: its born form, from the seed (a founded kingdom rolls for itself, by its birth). */
export function bornRule(realm: Realm, k: Kingdom): Rule {
  const form = k.founded ? pickForm(realm, k, weightsFor(realm, k)) : (bornForms(realm).get(k.id) ?? "crown");
  const rule: Rule = { form, since: k.founded?.day ?? 0, why: k.founded ? "the way it was founded" : "the way it has been ruled since the kingdom began", how: "heir" };
  if (form === "council") {
    rule.franchise = bornFranchise(realm, k.id);
    rule.term = TERM_DAYS;
  }
  return rule;
}

/** How a kingdom is ruled: what is written down, else its born form. */
export function ruleOf(realm: Realm, k: Kingdom): Rule {
  return k.rule ?? bornRule(realm, k);
}
export const formOf = (realm: Realm, k: Kingdom | null | undefined): RuleForm => (k ? ruleOf(realm, k).form : "crown");

/** The head of state of a kingdom: its ruler, or, with the seat empty, the last. */
export function headOf(realm: Realm, k: Kingdom): Figure | undefined {
  const id = k.ruler ?? k.rule?.head;
  return id ? realm.figures[id] : undefined;
}

/** The kingdom whose capital a place is, if it is a standing one's. */
export function kingdomOfCapital(realm: Realm, siteId: string): Kingdom | undefined {
  const s = realm.settlements[siteId];
  const k = s?.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  return k && !k.fallen && k.capital === siteId ? k : undefined;
}

/** A ruling family's name: the last word of the founder's name. */
export const houseNameOf = (f: Figure): string => f.name.split(" ").at(-1) ?? f.name;

/** The style a form gives its head ("Speaker", "Chief"), or none (King or Queen). */
export const styleOf = (form: RuleForm): string | undefined => formData().style[form];

/** Reigns kept (the newest), for the bounds and the admin. */
const REIGNS_KEPT = knob("rule.reigns_kept", 600, [0, 2400], "Reigns kept (the newest), for the bounds and the admin.", { int: true });

/**
 * Note that `f` now holds the throne of `k`, and how: the old reign is closed, the new one opened, and the head's style and house set. Their
 * legitimacy is worked out by the caller (`legitOf`, legitimacy.ts imports this module, not the other way round).
 */
export function noteReign(realm: Realm, k: Kingdom, f: Figure, how: string, day: number): void {
  const rs = ruleStateOf(realm);
  const rule = (k.rule ??= bornRule(realm, k));
  const prev = rule.head ? realm.figures[rule.head] : undefined;
  // The one who held it before is no longer "Speaker" or "Chief".
  if (prev && prev.id !== f.id) delete prev.style;
  const open = [...rs.reigns].reverse().find((r) => r.k === k.id && r.to === undefined);
  if (open && open.who !== f.id) open.to = day;
  if (!open || open.who !== f.id) {
    rs.reigns.push({ k: k.id, who: f.id, how, from: day });
    if (rs.reigns.length > REIGNS_KEPT()) rs.reigns.splice(0, rs.reigns.length - REIGNS_KEPT());
  }
  // A new head is not yet crowned or refused (N76: the church answers on its own day).
  if (rule.head !== f.id) delete rule.crowned;
  rule.head = f.id;
  rule.headSince = day;
  rule.how = how;
  const style = how === "regent" ? "Regent" : styleOf(rule.form);
  if (style) f.style = style;
  else delete f.style;
  f.house ??= houseNameOf(f);
}

/** The kingdom's rule, written down now if it was only its born form (with its head the ruler the story began with). */
export function ensureRule(realm: Realm, k: Kingdom): Rule {
  if (k.rule) return k.rule;
  const rule = bornRule(realm, k);
  k.rule = rule;
  if (k.ruler) {
    rule.head = k.ruler;
    rule.headSince = rule.since;
  }
  return rule;
}

/** Add a claim on a throne (or make an existing one stronger): who, which kingdom, how strong, why. Weak claims are not kept. */
export function addClaim(realm: Realm, who: Figure, k: Kingdom, strength: number, day: number, why: string): void {
  const rs = ruleStateOf(realm);
  if (strength < 8 || !who.alive) return;
  const have = rs.claims.find((c) => c.who === who.id && c.k === k.id);
  if (have) {
    have.strength = Math.min(100, Math.max(have.strength, Math.round(strength)));
    return;
  }
  rs.claims.push({ who: who.id, k: k.id, strength: Math.min(100, Math.round(strength)), since: day, why });
  // The realm keeps track of the strongest few (the weakest are forgotten first).
  if (rs.claims.length > 48) {
    rs.claims.sort((a, b) => b.strength - a.strength || a.who.localeCompare(b.who));
    rs.claims.length = 48;
  }
}

/** The live claims on a kingdom's throne, strongest first. */
export function claimsOn(realm: Realm, kingdomId: string): Claim[] {
  return (peekRuleState(realm)?.claims ?? []).filter((c) => c.k === kingdomId && realm.figures[c.who]?.alive).sort((a, b) => b.strength - a.strength || a.who.localeCompare(b.who));
}
