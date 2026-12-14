import { noteBirth } from "../kingdoms/model.js";
import { knob } from "../../catalog/tuning.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { config } from "../../config.js";
import { addGrievance, hateOn, settleAll } from "../chatter/grievance.js";
import { eventRef } from "../gossip/refs.js";
import { temperOf } from "../chatter/person.js";
import { adjustRel, viewOf } from "../chatter/rel.js";
import { streamFor, unitFor, type Rng } from "../dice.js";
import { festivalOn } from "../events-calendar.js";
import type { SiteDay } from "../people/conditions.js";
import { recordLifeEvent } from "../people/events.js";
import { killPerson } from "../people/index.js";
import type { LifeCtx } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { addDeed, addRenown, killFigure, makeFigure, titled } from "../realm/figures.js";
import { reachesAt, realmNews, tally } from "../realm/log.js";
import { sink } from "../realm/ledger.js";
import { breakAway, install } from "../realm/politics.js";
import type { Figure } from "../realm/types.js";
import { addSecret, knowSecret } from "../secrets/model.js";
import type { CaseData } from "../law/trial.js";
import { jail } from "../law/trial.js";
import { grievanceTotals, overThreshold, rulesOver, type Oppression } from "./totals.js";
import { privateGuardsOf } from "./memory.js";
import { bandMark } from "../marks/rules.js";
import { aimOfCreed, seize } from "../rule/change.js";
import { capitalRuledBy, creedWithAim, mayRiseAtCapital, risingAim, RISING_BAR } from "../rule/rising.js";

/**
 * Bands and revolts (N56). Every few days a place's grievances are summed by oppressor (unrest/totals.ts); past the threshold the
 * aggrieved found a **band** (a record of kind "band" at the place): the boldest, most wronged of them leads, those whose own reasons are
 * strong enough join, the oppressor is its target, and its creed says why. Membership is a secret (N46: a "plot" its members know).
 *
 * A band acts in its place's day: members **recruit** among the aggrieved by word of mouth (a venue, a neighbour), and someone loyal they
 * sound out may **inform** (a sedition case against the recruiter, and the band lies low); the leader **threatens** the oppressor; and when
 * the band's strength (members, and half the others who hate the target) beats the force against it (the watch, the oppressor's men) by
 * a margin, or something breaks (a festival crowd, news of a rising elsewhere) and it is merely a match, the leader calls a **revolt**:
 * a fight with real people. Won, the oppressor is killed or taken, and where they ruled the place it breaks away under the band's leader
 * (realm/politics.ts `breakAway`); lost, the dead are buried, the leaders go to trial for sedition, and the place is afraid. Either way it
 * is realm news, which travels (N26 Part E) and makes risings elsewhere likelier, and which kingdoms remember (N58).
 *
 * Bands live in records rather than realm factions: their members are townsfolk, not figures, and a band of serfs has no seat or purse
 * for the realm's faction day to weigh. A band that wins and takes its place becomes one (breakAway founds the rebels' faction).
 */
export interface BandData {
  target: string;
  as: "row" | "figure";
  targetName: string;
  creed: string;
  leader: string;
  members: string[];
  /** How and why each joined: who told them, where, and the score parts that made up their mind. */
  joined: Record<string, { day: number; via: string; parts: Array<[string, number]> }>;
  /** The "plot" secret its members know (N46). */
  secret: string;
  /** The event it was sworn in. */
  event: string;
  /** The last day someone joined (a band that stops growing and does nothing dissolves). */
  grew: number;
  /** Lying low until this day (someone informed). */
  watched?: number;
  threats: number;
  /** The creed is the band's own words (the model's `band-creed`, unrest/words.ts), not the template's. */
  worded?: boolean;
  /** Ambushes on the oppressor's men and sabotage of what they own (N56 step 3), each with who took part and what came of it. */
  ambushes?: Array<{ day: number; on: string; by: string[]; won: boolean; dead: string[] }>;
  sabotage?: Array<{ day: number; what: string; by: string }>;
  /** N77: a band at a kingdom's capital sworn against its ruler: the form it would set up (rule/change.ts `Aim`), and coin the player (or anyone) put behind it. */
  aim?: { form: "crown" | "elective" | "council" | "church" | "chief" | "old"; franchise?: "nobles" | "guilds" | "freeholders" | "all_free"; free?: boolean };
  funded?: number;
  revolt?: { day: number; outcome: "won" | "crushed"; strength: number; force: number; dead: string[]; captured: string[]; why: string; news?: string; broke?: boolean };
}
export type Band = Rec<BandData>;

/** How often a place counts its grievances (N56 decision 2: "weekly" in a 48-day year). */
export const CHECK_EVERY = 4;
/** The join score a person needs to swear in. */
export const JOIN_AT = knob("unrest.join_at", 0.45, [0, 1], "The join score a person needs to swear in.");
/** A band needs this many sworn to found. */
export const MIN_BAND = knob("unrest.min_band", 3, [0, 12], "A band needs this many sworn to found.", { int: true });
/** And this many to rise, and to have been sworn this many days (unless something breaks). */
export const MIN_REVOLT = knob("unrest.min_revolt", 4, [0, 16], "And this many to rise, and to have been sworn this many days (unless something breaks).", { int: true });
export const RIPEN_DAYS = 2 * CHECK_EVERY;
const SEASON = () => Math.max(4, Math.round(config.daysPerYear / 4));

export const bandsAt = (ctx: LifeCtx, site: string): Band[] => ctx.store.records.openAt<BandData>("band", site);
export const bandsOf = (ctx: LifeCtx): Band[] => ctx.store.records.list<BandData>("band");

const alive = (r: PersonRow | null | undefined): r is PersonRow => !!r && r.death === null;

/** Would this person join a band against this target? The parts are the why. */
export function joinScore(ctx: LifeCtx, row: PersonRow, target: string, leader: string | null, day: number, cond: Pick<SiteDay, "crackdown" | "mood"> | null, o: { teller?: string; members?: readonly string[] } = {}): { score: number; parts: Array<[string, number]> } {
  const { store } = ctx;
  const t = traitsOfRow(row);
  const hate = hateOn(store, row.id, target, day);
  const fear = viewOf(store, row.id, target, day).fear / 100;
  const fond = leader && leader !== row.id ? viewOf(store, row.id, leader, day).affection / 100 : 0;
  const parts: Array<[string, number]> = [
    [`grievance vs ${target}`, Math.round(hate * 0.8 * 100) / 100],
    ["boldness", Math.round((t.bravery - 0.5) * 0.6 * 100) / 100],
    ["fear of the target", Math.round(-fear * 0.6 * 100) / 100],
    ["loyal by nature", Math.round(-(t.loyalty - 0.5) * 0.3 * 100) / 100],
  ];
  if (fond !== 0) parts.push(["fond of the leader", Math.round(fond * 0.4 * 100) / 100]);
  // Asked by someone they like, with family already sworn, in an angry place: word of mouth works on more than the wronged.
  if (o.teller) {
    const v = viewOf(store, row.id, o.teller, day);
    const friend = Math.max(0, (v.affection + v.trust) / 200);
    parts.push([`asked by a friend`, Math.round((0.1 + 0.4 * friend) * 100) / 100]);
  }
  if (o.members) {
    const kin = [row.spouse, row.mother, row.father].filter((k): k is string => !!k && o.members!.includes(k)).length;
    if (kin > 0) parts.push(["family in the band", 0.25]);
  }
  if ((cond?.mood?.anger ?? 0) >= 30) parts.push(["the place is angry", 0.1]);
  if (cond?.crackdown) parts.push(["the watch is cracking down", -0.2]);
  const score = Math.round(parts.reduce((a, [, v]) => a + v, 0) * 100) / 100;
  return { score, parts };
}

/** What the band says it stands for: from who the target is and whom they wronged (the model may word it later: `band-creed`). */
export function creedFor(ctx: LifeCtx, o: Oppression, rows: PersonRow[]): string {
  const cls = new Map<string, number>();
  for (const r of rows) cls.set(r.cls, (cls.get(r.cls) ?? 0) + 1);
  const most = [...cls].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "commoner";
  const victims = most === "slave" ? "the slaves" : most === "serf" ? "the serfs" : "the poor";
  const f = ctx.realm.figures[o.against];
  const who = f ? titled(f) : o.name;
  const verbs = ["lords it over", "insults", "grinds down", "shames"];
  const verb = verbs[Math.floor(unitFor(ctx.realm.seed, "creed", o.against) * verbs.length)]!;
  return `Down with ${who}, who ${verb} ${victims}`;
}

const WRONG_WORDS: Record<string, string> = {
  curfew: "nights kept indoors under the curfew",
  hours: "being worked from before dawn till dark",
  crackdown: "doors kicked in by the watch",
  neglect: "streets left to rot",
  rumour: "what is said of them in the taverns",
  unpaid: "wages never paid",
  "no-pension": "the war dead's families left with nothing",
  "sent-to-die": "sons sent off to die in the war",
  wardead: "the war dead",
  robbery: "robbery",
  theft: "theft",
  framed: "a false charge",
  return: "a runaway sent back in chains",
  den: "the thieves they shelter",
  audit: "a crooked reckoning",
  dispute: "a quarrel settled unfairly",
};

/** The facts a band's creed is worded from (unrest/words.ts): the target, who was wronged, the place, and the wrongs its members hold. */
export function creedFacts(ctx: LifeCtx, b: Band, day: number): import("./words.js").CreedFacts {
  const { realm, store } = ctx;
  const d = b.data;
  const rows = d.members.map((m) => store.people.get(m)).filter(alive);
  const cls = new Map<string, number>();
  for (const r of rows) cls.set(r.cls, (cls.get(r.cls) ?? 0) + 1);
  const most = [...cls].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "commoner";
  const f = realm.figures[d.target];
  const held = new Map<string, number>();
  for (const r of rows)
    for (const g of store.social.openBetween(r.id, d.target)) {
      const w = WRONG_WORDS[g.cause_ref.split(":")[0]!] ?? "harm done to them and theirs";
      held.set(w, (held.get(w) ?? 0) + g.weight);
    }
  void day;
  return {
    target: f ? titled(f) : d.targetName,
    victims: most === "slave" ? "the slaves" : most === "serf" ? "the serfs" : "the poor",
    place: realm.settlements[b.site ?? ""]?.name ?? "the town",
    wrongs: [...held].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w),
    leader: store.people.get(d.leader)?.name ?? "",
  };
}

/** The band's creed in its own words, once the model has written it (the template stood until then). */
export function setCreed(ctx: LifeCtx, bandId: string, creed: string): boolean {
  const b = ctx.store.records.get<BandData>(bandId);
  if (!b || b.ended !== null || b.data.worded) return false;
  b.data.creed = creed;
  b.data.worded = true;
  ctx.store.records.patch<BandData>(b.id, { data: b.data });
  return true;
}

/** Found a band against an oppressor at a place, if enough of the aggrieved will swear to it. */
export function foundBand(ctx: LifeCtx, site: string, o: Oppression, day: number, cond: Pick<SiteDay, "crackdown"> | null): Band | null {
  const { realm, store } = ctx;
  const held = new Set([...store.records.openAt<CaseData>("case", site).map((c) => c.data.accused), ...store.records.open("jail", (j) => j.site === site).map((j) => j.a ?? "")]);
  const rows = o.aggrieved.map((id) => store.people.get(id)).filter(alive).filter((r) => r.site === site && !r.away && r.job !== "child" && !held.has(r.id));
  if (rows.length < MIN_BAND()) return null;
  // The leader: the boldest and most wronged, and the best known.
  const lead = byStanding(ctx, rows, o.against, day)[0]!;
  const joined: BandData["joined"] = { [lead.id]: { day, via: "founded it", parts: joinScore(ctx, lead, o.against, null, day, cond).parts } };
  for (const r of rows) {
    if (r.id === lead.id) continue;
    const j = joinScore(ctx, r, o.against, lead.id, day, cond);
    if (j.score >= JOIN_AT()) joined[r.id] = { day, via: `sworn in by ${lead.name}`, parts: j.parts };
  }
  const members = Object.keys(joined).sort();
  if (members.length < MIN_BAND()) return null;
  const id = `band:${site}:${o.against}:${day}`;
  let creed = creedFor(ctx, o, rows);
  // At a kingdom's capital, against its ruler: the creed carries the form the band would set up (N77).
  const capitalOf = o.as === "figure" ? capitalRuledBy(realm, site, o.against) : undefined;
  let aim: BandData["aim"] | undefined;
  if (capitalOf) {
    const most = [...rows.reduce((m, r) => m.set(r.cls, (m.get(r.cls) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "commoner";
    aim = risingAim(realm, capitalOf, most, day, id);
    creed = creedWithAim(creed, aim, lead.name, capitalOf.name);
  }
  const e = recordLifeEvent(realm, store, { kind: "band", actor: lead.id, ...(o.as === "row" ? { target: o.against } : {}), site, day, details: `${lead.name} and ${members.length - 1} others swore to bring down ${o.name}: "${creed}".`, importance: 4, key: id, why: `${o.aggrieved.length} people of the place hold grievances against ${o.name} (weight ${o.sum})` });
  const secret = addSecret(store, { site, day, key: id, data: { what: "plot", about: lead.id, others: members.filter((m) => m !== lead.id), text: `${lead.name} leads a band sworn against ${o.name}`, weight: 7, event: e.id } });
  for (const m of members) knowSecret(ctx, m, secret.id, day, "sworn");
  const band: Band = { id, kind: "band", site, a: lead.id, b: o.against, since: day, status: "open", ended: null, data: { target: o.against, as: o.as, targetName: o.name, creed, leader: lead.id, members, joined, secret: secret.id, event: e.id, grew: day, threats: 0, ...(aim ? { aim } : {}) } };
  store.records.put(band);
  tally(realm, "bands");
  return band;
}

/** How fit someone is to lead a band against a target: boldness × how wronged × how known. */
function standing(ctx: LifeCtx, r: PersonRow, target: string, day: number): number {
  const t = temperOf(r);
  const bold = 0.6 * t.bravery + 0.4 * t.temper;
  return bold * (0.2 + hateOn(ctx.store, r.id, target, day)) * (1 + Math.max(0, r.renown ?? 0) / 50);
}

/** Rows by standing, highest first (each worked out once, not once per comparison). */
function byStanding(ctx: LifeCtx, rows: PersonRow[], target: string, day: number): PersonRow[] {
  const at = new Map(rows.map((r) => [r.id, standing(ctx, r, target, day)]));
  return [...rows].sort((a, b) => at.get(b.id)! - at.get(a.id)! || a.id.localeCompare(b.id));
}

/** Has a rising elsewhere been heard of at this place lately (contagion, N56 step 5)? */
export function heardOfRevolt(ctx: LifeCtx, site: string, day: number, within = 12): boolean {
  for (const n of ctx.realm.news) {
    if (n.kind !== "revolt" || day - n.day > within || n.at === site) continue;
    const at = reachesAt(ctx.realm, n, site);
    if (at !== null && at <= day) return true;
  }
  return false;
}

/** A place's day of unrest (N56): grievances counted, bands founded, bands acting, risings. */
export function bandsSiteDay(ctx: LifeCtx, site: string, day: number): { founded: string[]; joined: string[]; revolts: string[] } {
  const out = { founded: [] as string[], joined: [] as string[], revolts: [] as string[] };
  if (!config.society.unrest) return out;
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s || s.abandoned || s.fallen) return out;
  const cond = store.people.siteDay<SiteDay>(site, day);
  const open = bandsAt(ctx, site);
  if (day % CHECK_EVERY === 0) {
    const heard = heardOfRevolt(ctx, site, day);
    const past = store.records.listAt<BandData>("band", site, (x) => x.status !== "open" && day - (x.ended ?? x.since) < SEASON());
    for (const o of grievanceTotals(ctx, site, day)) {
      if (open.some((b) => b.data.target === o.against)) continue;
      // After a rising (won or crushed) the place is spent, or afraid, for a season.
      if (past.some((b) => b.data.target === o.against && (b.status === "won" || b.status === "crushed"))) continue;
      if (!overThreshold(o, s.population, cond, heard)) continue;
      const b = foundBand(ctx, site, o, day, cond);
      if (b) {
        out.founded.push(b.id);
        open.push(b);
      }
    }
  }
  for (const b of open) {
    if (b.since === day) continue;
    const rng = streamFor(realm.seed, "band", b.id, day);
    const r = bandDay(ctx, b, day, cond, rng);
    out.joined.push(...r.joined);
    if (r.revolt) out.revolts.push(b.id);
  }
  return out;
}

/**
 * Who stands against the band: the watch of the place and the oppressor's own people, every one of them someone (plans README
 * section 21): the place's living guards and the oppressor's household and hired guards (`retainersOf`). The oppressor counts too. More in a crackdown.
 */
export function forceAgainst(ctx: LifeCtx, b: Band, rows: PersonRow[], cond: Pick<SiteDay, "crackdown"> | null, day: number): number {
  const members = new Set(b.data.members);
  const guards = rows.filter((r) => r.death === null && !r.away && r.job === "guard" && !members.has(r.id)).length;
  return Math.round((guards + retainersOf(ctx, b, rows, day).length + 1) * (cond?.crackdown ? 1.3 : 1) * 10) / 10;
}

/**
 * The oppressor's own people who would stand with them (row ids): their household, those in their service and their spouse. Read from
 * the place's rows only, never from the realm's figures, so a place worked out later counts the same people it would have on the day.
 */
export function retainersOf(ctx: LifeCtx, b: Band, rows: PersonRow[], day: number): string[] {
  const members = new Set(b.data.members);
  const t = b.data.as === "figure" ? ctx.realm.figures[b.data.target]?.person : b.data.target;
  // A noble's hired guards (N58) stand with them too.
  const hired = new Set(b.data.as === "figure" ? privateGuardsOf(ctx.realm, b.data.target, day) : []);
  if (!t && hired.size === 0) return [];
  const target = t ? ctx.store.people.get(t) : undefined;
  return rows
    .filter((r) => r.death === null && !r.away && r.id !== t && !members.has(r.id) && r.job !== "child" && ((!!t && r.job !== "guard" && (r.master_id === t || (!!target?.spouse && r.id === target.spouse))) || hired.has(r.id)))
    .map((r) => r.id)
    .sort();
}

/** The band's strength: its members, and half of the others in the place who hate the target. */
export function strengthOf(ctx: LifeCtx, b: Band, day: number): { strength: number; sympathisers: string[] } {
  const { store } = ctx;
  const members = new Set(b.data.members);
  const sympathisers = [...new Set(store.social.openAgainst(b.data.target).map((g) => g.who))]
    .filter((id) => !members.has(id))
    .map((id) => store.people.get(id))
    .filter(alive)
    .filter((r) => r.site === b.site && !r.away && r.job !== "child" && hateOn(store, r.id, b.data.target, day) >= 0.1)
    .map((r) => r.id)
    .sort();
  // Coin put behind a band buys it arms and bread (N77 step 4: up to six more hands).
  return { strength: b.data.members.length + 0.5 * sympathisers.length + Math.min(6, (b.data.funded ?? 0) / 50), sympathisers };
}

function bandDay(ctx: LifeCtx, b: Band, day: number, cond: SiteDay | null, rng: Rng): { joined: string[]; revolt: boolean } {
  const { realm, store } = ctx;
  const site = b.site!;
  const d = b.data;
  const joined: string[] = [];
  // The fallen and those who left are no longer sworn.
  d.members = d.members.filter((m) => {
    if (m === "player") return true;
    const r = store.people.get(m);
    return alive(r) && r.site === site;
  });
  if (!d.members.includes(d.leader)) {
    const next = byStanding(ctx, d.members.filter((m) => m !== "player").map((m) => store.people.get(m)!), d.target, day)[0];
    if (next) d.leader = next.id;
  }
  // The oppressor gone (dead, moved away, no longer ruling): nothing left to rise against.
  const tf = realm.figures[d.target];
  const tr = store.people.get(d.target);
  const gone = d.as === "figure" ? !rulesOver(realm, tf, site) : !alive(tr) || tr.site !== site;
  if (gone || d.members.filter((m) => m !== "player").length < 2) return end(ctx, b, day, "dissolved", gone ? `${d.targetName} is gone` : "too few were left"), { joined, revolt: false };
  // Bands that stop growing and do nothing fade (the `bands-dissolve` bound).
  if (day - d.grew > config.daysPerYear) return end(ctx, b, day, "dissolved", "nothing came of it"), { joined, revolt: false };
  const rows = store.people.loadSite(site, "full") as PersonRow[];
  const lying = d.watched !== undefined && day < d.watched;
  // Recruiting by word of mouth: a member sounds out someone they meet, most often someone with their own grievance.
  if (!lying) {
    // Read only on a day someone is sounded out (most days nobody is): the same picks, far fewer reads.
    let aggrieved: string[] | null = null;
    let adults: PersonRow[] | null = null;
    for (const m of d.members.filter((x) => x !== "player").slice(0, 2 + Math.floor(d.members.length / 4))) {
      if (rng() >= 0.35) continue;
      aggrieved ??= [...new Set(store.social.openAgainst(d.target).map((g) => g.who))].filter((id) => !d.members.includes(id)).sort();
      adults ??= rows.filter((r) => r.death === null && !r.away && r.job !== "child" && r.id !== d.target && !d.members.includes(r.id));
      const pickAggrieved = aggrieved.length > 0 && rng() < 0.75;
      const id = pickAggrieved ? aggrieved[Math.floor(rng() * aggrieved.length)]! : adults[Math.floor(rng() * Math.max(1, adults.length))]?.id;
      const listener = id ? store.people.get(id) : undefined;
      if (!alive(listener) || listener.site !== site || listener.away || listener.job === "child" || d.members.includes(listener.id)) continue;
      const teller = store.people.get(m)!;
      const venue = ["at the inn", "at the market", "at work", "over the fence"][Math.floor(rng() * 4)]!;
      knowSecret(ctx, listener.id, d.secret, day, "venue");
      const j = joinScore(ctx, listener, d.target, d.leader, day, cond, { teller: teller.id, members: d.members });
      if (j.score >= JOIN_AT()) {
        d.members.push(listener.id);
        d.members.sort();
        d.joined[listener.id] = { day, via: `heard of it from ${teller.name} ${venue}`, parts: j.parts };
        d.grew = day;
        joined.push(listener.id);
        adjustRel(store, listener.id, teller.id, { trust: 5, affection: 3 }, day);
        continue;
      }
      // Someone loyal, with no quarrel of their own, may go to the watch (N47's informer path): the recruiter is accused, the band lies low.
      const t = traitsOfRow(listener);
      if (t.loyalty > 0.65 && hateOn(store, listener.id, d.target, day) < 0.05 && rng() < 0.4) {
        inform(ctx, b, listener, teller, day);
        break;
      }
    }
  }
  // Threats: a note on the door, a burned hayrick.
  if (!lying && d.members.length >= MIN_REVOLT() && day - b.since >= 2 && rng() < 0.12) {
    d.threats++;
    const lead = store.people.get(d.leader)!;
    recordLifeEvent(realm, store, { kind: "menace", actor: lead.id, ...(d.as === "row" ? { target: d.target } : {}), site, day, details: `A threat was left for ${d.targetName}: "${d.creed}."`, importance: 3, key: `${b.id}:threat:${d.threats}`, why: d.creed });
    if (d.as === "row") adjustRel(store, d.target, lead.id, { fear: 6 }, day);
    // On the map (N56): the threat nailed to the hall door for all to see.
    bandMark(realm, store, site, day, "notice", `a threat nailed up for ${d.targetName}: "${d.creed}"`, `${b.id}:threat:${d.threats}`);
  }
  // Ambush and sabotage (N56 step 3): the band strikes at the oppressor's men and goods before it dares a rising.
  if (!lying && d.members.length >= MIN_REVOLT() && day - b.since >= 2) {
    if (unitFor(realm.seed, "band-ambush", b.id, day) < AMBUSH_CHANCE()) ambush(ctx, b, rows, day);
    else if (unitFor(realm.seed, "band-sabotage", b.id, day) < SABOTAGE_CHANCE()) sabotage(ctx, b, day);
  }
  store.records.patch<BandData>(b.id, { a: d.leader, data: d });
  // The rising: strength against force, or something breaks.
  if (d.members.length >= MIN_REVOLT() && day - b.since >= 3) {
    const { strength } = strengthOf(ctx, b, day);
    const force = forceAgainst(ctx, b, rows, cond, day);
    const breaks = !!festivalOn(day) || heardOfRevolt(ctx, site, day, 6) || (cond?.mood?.anger ?? 0) >= 50;
    const ripe = day - b.since >= RIPEN_DAYS;
    // At a kingdom's capital against its ruler the bar is higher, and the kingdom must be open to a change (N77 step 3).
    const atCapital = d.as === "figure" ? capitalRuledBy(realm, site, d.target) : undefined;
    const open = !atCapital || (mayRiseAtCapital(realm, atCapital, day) && strength >= force * RISING_BAR() + 2 && ripe);
    if (open && ((ripe && strength >= force * 1.5 + 1) || (breaks && strength >= force))) {
      revolt(ctx, b, day, rng);
      return { joined, revolt: true };
    }
  }
  return { joined, revolt: false };
}

/** A band's day chances of an ambush and of sabotage (when strong enough and not lying low). */
export const AMBUSH_CHANCE = knob("unrest.ambush_chance", 0.05, [0, 1], "A strong band's daily chance of an ambush.");
export const SABOTAGE_CHANCE = knob("unrest.sabotage_chance", 0.06, [0, 1], "A strong band's daily chance of sabotage.");

/**
 * An ambush (N56 step 3): two or three of the boldest members lie in wait for one of the oppressor's men (a guard of the place, a real row)
 * on his round. Their boldness against his: won, he is killed or beaten senseless and the watch is one fewer; lost, one of them is taken
 * (a sedition case) or killed. Either way it is news, the target's men fear the band, and the watch looks harder (the band lies low).
 */
export function ambush(ctx: LifeCtx, b: Band, rows: PersonRow[], day: number): NonNullable<BandData["ambushes"]>[number] | null {
  const { realm, store } = ctx;
  const d = b.data;
  const site = b.site!;
  const s = realm.settlements[site];
  const guards = rows.filter((r) => r.death === null && !r.away && r.job === "guard" && !d.members.includes(r.id)).sort((x, y) => unitFor(realm.seed, "ambushed", b.id, day, x.id) - unitFor(realm.seed, "ambushed", b.id, day, y.id));
  const on = guards[0];
  if (!on || !s) return null;
  const by = byStanding(ctx, d.members.filter((m) => m !== "player").map((m) => store.people.get(m)).filter(alive), d.target, day).slice(0, 3);
  if (by.length < 2) return null;
  const theirs = by.reduce((a, r) => a + 0.5 + traitsOfRow(r).bravery, 0);
  const his = 1.5 + traitsOfRow(on).bravery;
  const won = unitFor(realm.seed, "ambush-roll", b.id, day) < Math.max(0.2, Math.min(0.85, theirs / (theirs + his * 1.5)));
  const dead: string[] = [];
  const ev = recordLifeEvent(realm, store, { kind: "ambush", actor: by[0]!.id, target: on.id, site, day, key: `${b.id}:ambush:${day}`, details: won ? `${by.map((r) => r.name).join(", ")} ambushed ${on.name} of the watch in ${s.name}, sworn against ${d.targetName}.` : `${on.name} of the watch fought off an ambush in ${s.name}.`, importance: 5, why: d.creed, causedBy: [d.event] });
  if (won) {
    if (unitFor(realm.seed, "ambush-kill", b.id, day) < 0.5 && killPerson(realm, store, on.id, { cause: "murder", day, event: ev.id, killer: by[0]!.id, note: `killed in an ambush in ${s.name}` })) dead.push(on.id);
    else adjustRel(store, on.id, by[0]!.id, { fear: 15 }, day);
    if (d.as === "row") adjustRel(store, d.target, d.leader, { fear: 8 }, day);
  } else {
    const lost = by[by.length - 1]!;
    if (unitFor(realm.seed, "ambush-lost", b.id, day) < 0.4 && killPerson(realm, store, lost.id, { cause: "murder", day, event: ev.id, killer: on.id, note: `killed ambushing the watch in ${s.name}` })) dead.push(lost.id);
    else {
      const id = `case:sedition:${b.id}:${lost.id}`;
      if (!store.records.has(id)) store.records.put<CaseData>({ id, kind: "case", site, a: on.id, b: lost.id, since: day, status: "open", ended: null, data: { crime: "sedition", accused: lost.id, accuser: on.id, witnesses: [on.id], secret: d.secret, event: ev.id, text: `ambushed ${on.name} of the watch` } });
    }
  }
  b.data.watched = day + CHECK_EVERY;
  const a = { day, on: on.id, by: by.map((r) => r.id), won, dead };
  (d.ambushes ??= []).push(a);
  realmNews(realm, day, site, "band", won ? `In ${s.name}, men sworn against ${d.targetName} ambushed one of the watch${dead.length ? " and left him dead" : ""}.` : `In ${s.name}, the watch beat off an ambush by men sworn against ${d.targetName}.`, 4, [s.name], { why: d.creed, causedBy: [ev.id] });
  tally(realm, "ambushes");
  return a;
}

/**
 * Sabotage (N56 step 3): a member fires a hayrick, fouls a well or cuts a mill's belt. What is the oppressor's suffers: where they rule
 * the place, its stores (food) and coffers; a row's, their standing with the band's fear. Done by night, so nobody is taken, but the
 * place hears of it.
 */
export function sabotage(ctx: LifeCtx, b: Band, day: number): NonNullable<BandData["sabotage"]>[number] | null {
  const { realm, store } = ctx;
  const d = b.data;
  const site = b.site!;
  const s = realm.settlements[site];
  const by = d.members.filter((m) => m !== "player").sort((x, y) => unitFor(realm.seed, "saboteur", b.id, day, x) - unitFor(realm.seed, "saboteur", b.id, day, y))[0];
  const r = by ? store.people.get(by) : null;
  if (!s || !alive(r)) return null;
  const rules = d.as === "figure" && s.leader === d.target;
  const what = rules ? ["fired the lord's granary", "cut the mill's belts", "fouled the lord's well"][Math.floor(unitFor(realm.seed, "sabotage-what", b.id, day) * 3)]! : `fired ${d.targetName}'s hayricks`;
  if (rules) {
    s.food = Math.max(0, s.food - 4);
    sink(realm, `s:${site}`, Math.min(20, Math.floor(s.treasury * 0.05)), "repairs after sabotage", undefined, day);
  } else adjustRel(store, d.target, r.id, { fear: 5 }, day);
  recordLifeEvent(realm, store, { kind: "sabotage", actor: r.id, ...(d.as === "row" ? { target: d.target } : {}), site, day, key: `${b.id}:sabotage:${day}`, details: `In the night someone ${what} in ${s.name}.`, importance: 3, why: d.creed, causedBy: [d.event] });
  realmNews(realm, day, site, "band", `In ${s.name}, someone ${what} in the night.`, 3, [s.name], { why: d.creed });
  bandMark(realm, store, site, day, "sabotaged", `someone ${what} in the night`, `${b.id}:sabotage`);
  const out = { day, what, by: r.id };
  (d.sabotage ??= []).push(out);
  tally(realm, "sabotage");
  return out;
}

function inform(ctx: LifeCtx, b: Band, informer: PersonRow, teller: PersonRow, day: number): void {
  const { realm, store } = ctx;
  b.data.watched = day + 2 * CHECK_EVERY;
  const id = `case:sedition:${b.id}:${teller.id}`;
  if (!store.records.has(id)) store.records.put<CaseData>({ id, kind: "case", site: b.site, a: informer.id, b: teller.id, since: day, status: "open", ended: null, data: { crime: "sedition", accused: teller.id, accuser: informer.id, witnesses: [informer.id], secret: b.data.secret, text: `${teller.name} tried to swear ${informer.name} into a band against ${b.data.targetName}` } });
  if (b.data.as === "row") knowSecret(ctx, b.data.target, b.data.secret, day, "informer");
  realmNews(realm, day, b.site, "band", `In ${realm.settlements[b.site!]?.name}, ${informer.name} told the watch of a band sworn against ${b.data.targetName}.`, 3, [informer.name], { why: b.data.creed, causedBy: [b.data.event] });
}

function end(ctx: LifeCtx, b: Band, day: number, status: string, why: string): void {
  ctx.store.records.end(b.id, day, status, { ...b.data, endWhy: why });
}

/**
 * The rising (N56 decision 5): the band and the sympathisers who join on the day against the place's watch and the oppressor's men.
 * Exported so a scenario can call it. Returns the outcome (also kept on the band).
 */
export function revolt(ctx: LifeCtx, b: Band, day: number, rng: Rng = streamFor(ctx.realm.seed, "revolt", b.id, day)): NonNullable<BandData["revolt"]> {
  const { realm, store } = ctx;
  const site = b.site!;
  const s = realm.settlements[site]!;
  const d = b.data;
  const cond = store.people.siteDay<SiteDay>(site, day);
  const rows = store.people.loadSite(site, "full") as PersonRow[];
  const { strength, sympathisers } = strengthOf(ctx, b, day);
  const force = forceAgainst(ctx, b, rows, cond, day);
  const p = Math.max(0.1, Math.min(0.9, strength / (strength + force * 1.2)));
  const won = rng() < p;
  const lead = store.people.get(d.leader)!;
  const dead: string[] = [];
  const captured: string[] = [];
  const why = `${d.members.length} sworn and ${sympathisers.length} more who hate ${d.targetName}, against ${force} (${Math.round(p * 100)}% to win)`;
  const ev = recordLifeEvent(realm, store, { kind: "uprising", actor: lead.id, ...(d.as === "row" ? { target: d.target } : {}), site, day, details: `${lead.name}'s band rose against ${d.targetName} in ${s.name}${won ? " and won" : " and was put down"}.`, importance: 7, key: `${b.id}:rising`, why, causedBy: [d.event] });
  let broke = false;
  const guards = rows.filter((r) => r.death === null && !r.away && r.job === "guard" && !d.members.includes(r.id)).sort((x, y) => x.id.localeCompare(y.id));
  if (won) {
    // A guard or two fall; the oppressor is killed or taken.
    for (const g of guards.slice(0, Math.min(guards.length, 1 + Math.floor(rng() * 2)))) if (killPerson(realm, store, g.id, { cause: "battle", day, event: ev.id, killer: lead.id, note: `killed in the rising in ${s.name}` })) dead.push(g.id);
    const kill = rng() < 0.6;
    if (d.as === "row") {
      if (kill && killPerson(realm, store, d.target, { cause: "murder", day, event: ev.id, killer: lead.id, note: `killed in the rising in ${s.name}` })) dead.push(d.target);
      else jail(store, { id: d.target, site }, day + 12, day, `held by ${lead.name}'s band`);
    } else {
      const f = realm.figures[d.target]!;
      const ruled = s.leader === f.id;
      if (kill) killFigure(realm, f, day, `killed in the rising in ${s.name}`, { killer: lead.id, event: ev.id });
      else {
        f.home = s.liege ?? null;
        if (ruled) s.leader = null;
        addDeed(f, `was driven out of ${s.name} by a rising`);
      }
      dead.push(...(kill ? [f.id] : []));
      // They ruled the place: it is the band's now, and breaks away under its leader (N13's breakaway, not a copy of it).
      const capital = ruled ? Object.values(realm.kingdoms).find((x) => !x.fallen && x.capital === site && realm.settlements[site]?.kingdom === x.id) : undefined;
      if (ruled && !capital) {
        const fig = riseLeader(ctx, lead, site, day);
        install(realm, s, fig, day);
        breakAway(realm, s, day, rng);
        noteBirth(realm, s.id, "revolt");
        broke = true;
      } else if (ruled && capital) {
        // A rising that won at a kingdom's capital (N77): the throne changes by the band's creed, rule/change.ts.
        const fig = riseLeader(ctx, lead, site, day);
        seize(realm, capital, { kind: "revolution", aim: d.aim ?? aimOfCreed(d.creed), leader: fig, by: `${lead.name}'s band`, day, why: `${d.members.length} sworn and ${sympathisers.length} more who hated ${d.targetName} won at ${s.name} against ${force}: "${d.creed}"` });
        tally(realm, "risings_at_capitals");
        broke = true;
      }
    }
    for (const m of d.members) if (m !== "player") settleAll(store, m, d.target, day);
    const mood = (s.mood ??= {}) as Record<string, number>;
    mood.hope = Math.min(100, (mood.hope ?? 0) + 20);
  } else {
    // Some of the band fall; the leader and the boldest are taken for trial.
    const sworn = d.members.filter((m) => m !== "player").sort();
    const n = Math.min(sworn.length - 1, 1 + Math.floor(rng() * 2));
    for (const m of sworn.filter((x) => x !== d.leader).slice(0, n)) if (killPerson(realm, store, m, { cause: "battle", day, event: ev.id, note: `fell in the rising in ${s.name}` })) dead.push(m);
    for (const m of [d.leader, ...sworn.filter((x) => x !== d.leader && !dead.includes(x))].slice(0, 4)) {
      const id = `case:sedition:${b.id}:${m}`;
      if (store.records.has(id)) continue;
      store.records.put<CaseData>({ id, kind: "case", site, a: d.target, b: m, since: day, status: "open", ended: null, data: { crime: "sedition", accused: m, ...(d.as === "row" ? { accuser: d.target } : {}), witnesses: guards.slice(0, 3).map((g) => g.id), event: ev.id, text: `rose against ${d.targetName}` } });
      captured.push(m);
    }
    // Their families hold the oppressor to blame for the dead.
    for (const m of config.chatter ? dead : []) {
      const r = store.people.get(m);
      for (const k of [r?.spouse, r?.mother, r?.father].filter((x): x is string => !!x)) addGrievance(store, { who: k, against: d.target, cause: eventRef(ev.id), weight: 0.6, day });
    }
    const mood = (s.mood ??= {}) as Record<string, number>;
    mood.fear = Math.min(100, (mood.fear ?? 0) + 30);
    // A gibbet in the square (N56: "ends in punishment and fear"), standing a season.
    bandMark(realm, store, site, day, "gibbet", `a gibbet for those who rose against ${d.targetName}`, `${b.id}:rising`);
  }
  const outcome: NonNullable<BandData["revolt"]> = { day, outcome: won ? "won" : "crushed", strength, force, dead, captured, why, broke };
  const text = won
    ? broke
      ? `The people of ${s.name} rose under ${lead.name} and threw out ${d.targetName}; ${s.name} answers to no one now.`
      : `The people of ${s.name} rose under ${lead.name} against ${d.targetName}, and won.`
    : `A rising in ${s.name} against ${d.targetName} was put down; ${lead.name} and ${captured.length - 1} others are taken for trial.`;
  outcome.news = realmNews(realm, day, site, "revolt", text, Math.min(9, (won ? 6 : 5) + (broke ? 2 : 0) + (d.members.length >= 10 ? 1 : 0)), [lead.name, s.name], { why: d.creed, causedBy: [ev.id] });
  tally(realm, won ? "revolts_won" : "revolts_crushed");
  store.records.end(b.id, day, won ? "won" : "crushed", { ...d, revolt: outcome });
  return outcome;
}

/** The band's leader becomes a realm figure when they take the place (named by their row, so a later catch-up names them the same). */
function riseLeader(ctx: LifeCtx, r: PersonRow, site: string, day: number): Figure {
  return riseRow(ctx, r, site, day, `led the rising in ${ctx.realm.settlements[site]?.name ?? "their town"}`);
}

/** A townsperson who leads a rising or a liberation group becomes a realm figure, named by their row (`fig-r-<row>`). */
export function riseRow(ctx: LifeCtx, r: PersonRow, site: string, day: number, deed: string): Figure {
  const { realm, store } = ctx;
  if (r.figure && realm.figures[r.figure]?.alive) return realm.figures[r.figure]!;
  const rng = streamFor(realm.seed, "rise-band", r.id, day);
  const t = traitsOfRow(r);
  const fig = makeFigure(realm, rng, { role: "rebel", home: site, tier: "E", potential: t.potential, age: Math.floor((day - r.born_day) / config.daysPerYear), gender: r.gender === "female" ? "female" : "male", name: r.name, faction: null, renown: Math.max(20, r.renown ?? 0), rose: `band:${r.id}` }, day, `fig-r-${r.id}`);
  fig.person = r.id;
  addRenown(fig, 10);
  addDeed(fig, deed);
  store.people.update(r.id, { figure: fig.id });
  return fig;
}

/** The player swears into a band at the place they're in (N56 step 6): one more for the rising. */
export function joinBand(ctx: LifeCtx, bandId: string, day: number): string[] {
  const b = ctx.store.records.get<BandData>(bandId);
  if (!b || b.ended !== null) return ["There's no such band to join."];
  if (b.data.members.includes("player")) return ["You're already sworn."];
  b.data.members.push("player");
  b.data.joined.player = { day, via: "sworn in by the player's own choice", parts: [] };
  ctx.store.records.patch<BandData>(b.id, { data: b.data });
  return [`You swear yourself to ${ctx.store.people.get(b.data.leader)?.name ?? "the band"}'s cause: "${b.data.creed}."`];
}

/** The player goes to the watch about a band (N47's informer path): it lies low, its target is warned, and the head pays a little. */
export function informOnBand(ctx: LifeCtx, bandId: string, day: number): { lines: string[]; reward: number } {
  const { realm, store } = ctx;
  const b = store.records.get<BandData>(bandId);
  if (!b || b.ended !== null) return { lines: ["There's no such band to tell of."], reward: 0 };
  b.data.watched = day + 2 * CHECK_EVERY;
  b.data.members = b.data.members.filter((m) => m !== "player");
  store.records.patch<BandData>(b.id, { data: b.data });
  const id = `case:sedition:${b.id}:${b.data.leader}`;
  const guards = (store.people.loadSite(b.site!, "full") as PersonRow[]).filter((r) => r.death === null && r.job === "guard").map((r) => r.id).slice(0, 2);
  if (!store.records.has(id)) store.records.put<CaseData>({ id, kind: "case", site: b.site, a: "player", b: b.data.leader, since: day, status: "open", ended: null, data: { crime: "sedition", accused: b.data.leader, accuser: "player", witnesses: guards, secret: b.data.secret, text: `leads a band sworn against ${b.data.targetName}` } });
  if (b.data.as === "row") knowSecret(ctx, b.data.target, b.data.secret, day, "informer");
  realmNews(realm, day, b.site, "band", `In ${realm.settlements[b.site!]?.name}, a stranger told the watch of a band sworn against ${b.data.targetName}.`, 3, [], { why: b.data.creed, causedBy: [b.data.event] });
  return { lines: [`You tell the watch what you know. ${store.people.get(b.data.leader)?.name ?? "Its leader"} will be called before the court.`], reward: 20 };
}
