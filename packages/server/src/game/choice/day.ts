import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import { mindPulls } from "../mind/state.js";
import { devotionPulls } from "../devotion/pulls.js";
import { config } from "../../config.js";
import { joinedByRecruit } from "../office/recruit.js";
import { timed } from "../../metrics/timing.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance, easeGrievances, settleAll, weightOn } from "../chatter/grievance.js";
import { sting } from "../chatter/apply.js";
import { EFFECTS } from "../chatter/effects.js";
import { temperOf } from "../chatter/person.js";
import { adjustRel, feelings } from "../chatter/rel.js";
import { seedFrom, streamFor, unitFor } from "../dice.js";

const hashes = new Map<string, number>();
/** A fixed 0..1 for a person on a day (and a purpose): from who they are and the day alone, so no stream is walked and no order matters. */
function dailyUnit(seed: number, id: string, day: number, purpose = "pick"): number {
  let h = hashes.get(id);
  if (h === undefined) hashes.set(id, (h = seedFrom(id)));
  let x = (h ^ Math.imul(day + 1, 0x9e3779b1) ^ seed ^ (purpose === "pick" ? 0 : purpose === "order" ? 0x5bd1e995 : seedFrom(purpose))) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
import { learn } from "../gossip/knowledge.js";
import { memoryFeelings, WRONGED_DAYS } from "../people/memories.js";
import { eventRef } from "../gossip/refs.js";
import { sociability } from "../gossip/venues.js";
import { recordLifeEvent } from "../people/events.js";
import { NEUTRAL_DAY, type SiteDay } from "../people/conditions.js";
import { outlookOf } from "../people/outlook.js";
import { ageFrom } from "../people/rules.js";
import type { LifeCtx, SiteStep } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { holdChoices } from "../live/hold.js";
import { startFire } from "../live/tick.js";
import { heldToday } from "../live/model.js";
import { purseOfRow } from "../estates/state.js";
import { festivalOn } from "../events-calendar.js";
import { weatherAtSite } from "../weather.js";
import { decide, type Decision } from "./registry.js";
import { decidersOf, holdsSeat } from "../ambition/seats.js";
import { rivalsOf } from "../ambition/words.js";
import { urgentOf } from "../ambition/situations.js";
import type { AmbitionCtx, KnownSecret, MagicCtx } from "./types.js";
import { forbiddenHere, giftOf, spells } from "../magic/model.js";
import { npcCast } from "../magic/cast.js";
import { outbreakAt } from "../epidemic/model.js";
import { secretsHeldAt } from "../secrets/model.js";
import { tenetsOf } from "../faith/model.js";
import { reasonOf } from "./score.js";
import { arson } from "../disaster/day.js";
import { siteMap } from "../../web/sites.js";
import { tally } from "../realm/log.js";
import type { ChoiceCtx, ChoiceHost, ChoiceLog, Deed, Other } from "./types.js";
import { rowPulls } from "../people/kinds.js";

/**
 * The daily menu for townsfolk (N38): the same menu as the talkers' at coarse grain. A townsperson who has something to decide (a grievance
 * they hold, a wish to leave, a faction to recruit for, a shortage that sours them) or who is picked for an ordinary day's variety scores
 * a smaller menu and picks. Pure in `(seed, rows, the place's conditions, the day)`: every roll is from a named stream, cooldowns live on
 * the person's row, and the people are taken in id order, so a day worked out years later in a catch-up chooses what it would have chosen
 * on the day. What they pick that matters is an event whose reason is the top parts of its score; where they go today is the intent the
 * browser's crowd follows (`intentsOn`).
 */
export const CHOICE_DAY = {
  /** Share of everyone else in a place who is looked at for a day's variety, and the most chosen for in a place a day. */
  sample: 0.035,
  /** The most chosen for in a place a day: this share of its grown people (so a capital is not starved and a hamlet is not made to choose for all), within a least and a most. */
  share: 0.05,
  least: 6,
  most: 90,
  /** Others in reach: the people they hold something against, plus more by the stream up to this many. */
  others: 6,
  /** Share of the days someone who wants a seat looks at the menu (N40): their chance to sway whoever decides it. */
  ambitious: 0.08,
  /** Share of the days a mage who knows a spell looks at the menu (N51 `cast`). */
  mage: 0.12,
} as const;

export interface DayChoices {
  site: string;
  day: number;
  chose: number;
  deeds: number;
  logs: ChoiceLog[];
  /** What the crowd shows today, by person. */
  intents: Array<{ id: string; kind: string; target?: string }>;
}

/** Copper in a house that a thief would think worth the risk. */
const WORTH_TAKING = 25;
/** Nothing laid by, or less than is owed, for anyone who works for their bread. */
const isBroke = (r: Pick<PersonRow, "cls">, p: { coin: number; debt: number }): boolean => rankOf(r) <= 3 && (p.coin < 4 || p.debt > p.coin + 10);

const rankOf = (r: Pick<PersonRow, "cls">): number => CLASS_RANK[r.cls as SocialClass] ?? 2;
const grownUp = (r: PersonRow): boolean => r.job !== "child" && r.persona === null && !r.away && r.death === null;

const kin = (a: PersonRow, b: PersonRow): boolean =>
  a.spouse === b.id || b.spouse === a.id || a.mother === b.id || a.father === b.id || b.mother === a.id || b.father === a.id || (!!a.mother && a.mother === b.mother) || (!!a.father && a.father === b.father);

function otherOf(ctx: LifeCtx, me: PersonRow, you: PersonRow, day: number, siteDay: SiteDay, hate: number): Other {
  const f = feelings(ctx.store.social.rel(me.id, you.id), day);
  const o = outlookOf(you);
  const r = rankOf(you);
  const age = ageFrom(you.born_day, day);
  const mine = ageFrom(me.born_day, day);
  const purse = purseOfRow(ctx.realm, you);
  const sore = ctx.store.social.hasOpen(you.id) ? ctx.store.social.openBetween(you.id, me.id).reduce((n, g) => n + weightOn(g, day), 0) : 0;
  return {
    id: you.id,
    name: you.name,
    place: "square",
    rank: r,
    hate,
    trust: f.trust,
    affection: f.affection,
    fear: f.fear,
    protected: you.job === "child",
    carries: purse ? purse.coin >= WORTH_TAKING : r >= 3,
    suitable: !me.spouse && !you.spouse && age >= 17 && mine >= 17 && Math.abs(age - mine) <= 15 && !kin(me, you),
    sameFaction: !!me.faction && me.faction === you.faction,
    sells: false,
    restless: o.mood <= -1 || (r <= 1 && siteDay.famine > 0.3),
    holdsSeat: holdsSeat(ctx.store, you.id),
    ...(purse ? { purse: purse.coin, needy: isBroke(you, purse) } : {}),
    ...(sore > 0 ? { sore: Math.min(1.5, sore) } : {}),
  };
}

/** A townsperson's ambition as the menu reads it (N40): who decides its next rung, who else is after it. */
export function ambitionCtxOf(ctx: LifeCtx, me: PersonRow, day: number): AmbitionCtx | undefined {
  if (!config.ambitions) return undefined;
  const amb = ctx.store.careers.ambitionOf(me.id);
  if (!amb || (amb.kind === "quiet_life" && !amb.urgent)) return undefined;
  const urgent = urgentOf(amb, day);
  return {
    kind: amb.kind,
    step: amb.step,
    target: amb.target,
    progress: amb.progress,
    strength: amb.strength,
    deciders: decidersOf(ctx.store, ctx.realm, me, amb),
    rivals: rivalsOf(ctx.store, me, amb).map((r) => r.id),
    ...(me.job === "apprentice" && !me.master_id ? { needsMaster: true } : {}),
    ...(amb.route ? { route: amb.route } : {}),
    ...(urgent ? { urgent: urgent.kind } : {}),
  };
}

/** A mage's spells as the menu reads them (N51 `cast`): those of the schools they know to the spell's rank; which are a crime here. */
export function magicCtxOf(ctx: LifeCtx, me: PersonRow, day: number): MagicCtx | undefined {
  if (!config.society.magic || !me.gift) return undefined;
  const g = giftOf(me);
  if (!g || Object.keys(g.schools).length === 0) return undefined;
  const known = spells().filter((s) => (g.schools[s.school] ?? 0) >= s.rank);
  if (known.length === 0) return undefined;
  const crime = new Map<string, boolean>();
  const isCrime = (sc: string) => crime.get(sc) ?? (crime.set(sc, forbiddenHere(ctx.realm, me.site, sc, day)), crime.get(sc)!);
  return { spells: known.map((s) => ({ id: s.id, name: s.name, kind: s.effect.kind, school: s.school, crime: isCrime(s.school) })), corruption: g.corruption ?? 0, rogue: g.role === "rogue", sickHere: !!outbreakAt(ctx.realm, me.site), hedge: g.role === "hedge" };
}

/** Wanting a seat makes a person someone with something to decide most days they can sway it. */
const SEATED = new Set(["guild_seat", "office", "knighthood"]);

function rowCtx(ctx: LifeCtx, me: PersonRow, day: number, siteDay: SiteDay, others: PersonRow[], fights: number, hates: Map<string, number>, ambition?: AmbitionCtx, secrets?: KnownSecret[]): ChoiceCtx {
  const magic = magicCtxOf(ctx, me, day);
  const outlook = outlookOf(me);
  const t = temperOf(me);
  const rt = traitsOfRow(me);
  const r = rankOf(me);
  // N95: open kinds (extra traits, felt feelings) only when the row carries any.
  const pullsOf = (row: typeof me, d: number) => {
    const p = [...rowPulls(row, d), ...mindPulls(ctx.realm, row, d), ...devotionPulls(ctx.realm, row)];
    return p.length > 0 ? { pulls: p } : {};
  };
  const poor = r <= 2;
  const hungry = siteDay.famine > 0 ? Math.min(1, siteDay.famine * (poor ? 1 : 0.5)) : 0;
  const purse = purseOfRow(ctx.realm, me);
  const retired = me.job === "elder" || me.job === "retired";
  return {
    who: me.id,
    name: me.name,
    kind: "townsperson",
    grain: "day",
    day,
    hour: 12,
    site: me.site,
    habit: { activity: retired ? "socialise" : "work", place: "square" },
    workPlace: "square",
    eatPlace: "inn",
    rank: r,
    traits: { bravery: t.bravery, temper: t.temper, honesty: t.honesty, sociability: sociability(me.id), forgiveness: t.forgiveness, greed: t.greed, ambition: rt.ambition },
    ...pullsOf(me, day),
    hunger: hungry,
    fatigue: 0.2,
    mood: outlook.mood,
    money: purse?.coin ?? 0,
    broke: (poor && siteDay.famine > 0.3) || (!!purse && isBroke(me, purse)),
    ...(purse && purse.debt > 0 ? { owes: true } : {}),
    stock: 0,
    festival: festivalOn(day) !== null,
    storm: ctx.realm.settlements[me.site] ? weatherAtSite(ctx.realm, me.site, day) === "storm" : false,
    present: others.map((o) => otherOf(ctx, me, o, day, siteDay, hates.get(o.id) ?? 0)),
    absent: [],
    gatherings: [],
    recruiter: !!me.faction,
    ...(me.faction && (siteDay.factions?.[me.faction]?.need ?? 0) > 0 ? { recruitNeed: siteDay.factions![me.faction]!.need } : {}),
    wantsToLeave: outlook.goal?.kind === "move",
    violence: config.choice.violence,
    ...(config.society.disasters ? { fires: true } : {}),
    last: outlook.choice?.cd ?? {},
    streak: null,
    fights: { place: fights, hour: 0 },
    ...(ambition ? { ambition } : {}),
    ...(secrets && secrets.length > 0 ? { secrets } : {}),
    ...(magic ? { magic } : {}),
    // Their faith's tenets (N50).
    ...(() => {
      const f = config.society.belief ? tenetsOf(ctx.realm, me) : null;
      return f ? { faith: { tenets: f.tenets, devotion: f.devotion } } : {};
    })(),
    // CHOICE_ONLY narrows the menu for everyone (tests, a rollout).
    ...(config.choice.only.length > 0 ? { only: config.choice.only } : {}),
  };
}

export function hostFor(ctx: LifeCtx, me: PersonRow, day: number, onDeed: () => void, hour?: number): ChoiceHost {
  const { store, realm } = ctx;
  return {
    seed: realm.seed,
    roll: (key) => streamFor(realm.seed, "choice-roll", me.id, day, key)(),
    finishGoal(who) {
      const row = store.people.get(who);
      if (!row) return;
      const o = outlookOf(row);
      if (o.goal?.kind === "avenge") {
        delete o.goal;
        store.people.update(who, { outlook: JSON.stringify(o) });
      }
    },
    deed(deed: Deed): string | undefined {
      onDeed();
      let d = deed;
      // A spell is worked first (N51 `cast`): a misfire spoils what it was for.
      if (d.cast) {
        const caster = store.people.get(d.actor);
        const r = caster ? npcCast(ctx, caster, d.cast.spell, day, (d.witnesses ?? []).slice(0, 5), d.target) : null;
        if (r && !r.ok) {
          const { harm: _h, coin: _c, settles: _s, ...rest } = d;
          d = { ...rest, details: `${d.details}, but it went wrong`, importance: Math.min(d.importance, 3), grievance: Math.min(d.grievance ?? 0, 0.15), onTarget: {} };
        }
      }
      const a = store.people.get(d.actor);
      const b = d.target ? store.people.get(d.target) : null;
      if (!a) return undefined;
      // A fire set on purpose (N62 `burn`): their target's home goes up as any fire does (spreading, the dead, the marks), with them named on its record.
      if (d.burn && b) {
        const s = realm.settlements[a.site];
        const buildings = s ? siteMap(s, "village", realm).buildings : [];
        const at = b.home !== null && buildings[b.home] ? b.home : buildings.findIndex((x) => x.kind === "house");
        if (s && at >= 0 && hour !== undefined && startFire(ctx, s.id, day, Math.min(1439, hour * 60 + 59 + Math.floor(unitFor(realm.seed, "takes-hold", s.id, day, a.id) * 45)), at, { by: a.id, name: a.name, against: b.name })) {
          tally(realm, "arson_by_choice");
        } else if (s && at >= 0) {
          const f = arson(realm, s, at, day, { id: a.id, name: a.name, against: b.name }, { store, live: new Set([s.id]) });
          d = { ...d, details: `${d.details}${(f.burned?.length ?? 0) > 1 ? `; the fire took ${f.burned!.length} buildings` : ""}${f.dead > 0 ? `; ${f.dead} died in it` : ""}` };
          tally(realm, "arson_by_choice");
        }
      }
      const fx =d.interaction ? EFFECTS[d.interaction] : null;
      const e = recordLifeEvent(realm, store, {
        kind: d.kind,
        actor: d.actor,
        target: d.target ?? "",
        site: a.site,
        day,
        details: d.details,
        importance: d.importance,
        ...(hour !== undefined ? { hour } : {}),
        key: `choice:${d.actor}>${d.target ?? ""}`,
        witnesses: (d.witnesses ?? []).slice(0, 5),
        ...(d.causedBy && d.causedBy.length > 0 ? { causedBy: d.causedBy } : {}),
        why: reasonOf(d.why),
      });
      const ref = eventRef(e.id);
      // Coin moves between the two households' purses (E23, N109): taken, lent or given; never more than there is.
      if (d.coin && b) {
        const [from, to] = d.coin > 0 ? [purseOfRow(realm, b), purseOfRow(realm, a)] : [purseOfRow(realm, a), purseOfRow(realm, b)];
        const n = from && to && from !== to ? Math.min(Math.abs(d.coin), Math.max(0, Math.floor(from.coin))) : 0;
        if (from && to && n > 0) {
          from.coin -= n;
          to.coin += n;
          if (d.loan) {
            to.debt += n;
            to.lender = `hh:${b.site}:${b.home}`;
          }
        }
      }
      if (d.eases && b) easeGrievances(store, b.id, a.id, d.eases, day);
      // Those it was done between and a few who saw it know of it (gossip carries it on from there).
      // Small courtesies (flattery, a petition: N40) are not news: only deeds that matter are learned and passed on.
      if (config.gossip && d.importance >= 2) for (const who of [d.actor, ...(d.target ? [d.target] : []), ...(d.witnesses ?? []).slice(0, 3)]) learn(ctx, who, ref, { day, source: "saw", accuracy: 1 });
      if (b) {
        adjustRel(store, b.id, a.id, { ...fx?.target, ...d.onTarget }, day);
        adjustRel(store, a.id, b.id, { ...fx?.actor, ...d.onActor }, day);
        const g = d.grievance ?? fx?.grievance ?? 0;
        if (g > 0) addGrievance(store, { who: b.id, against: a.id, cause: ref, weight: g * sting(b, a), day });
        if (d.settles) {
          if (d.settles >= 1) settleAll(store, a.id, b.id, day);
          else easeGrievances(store, a.id, b.id, d.settles, day);
          // Having it out is the revenge they wanted: the goal does not come back next day to do it again.
          const o = outlookOf(a);
          if (d.settles >= 0.7 && o.goal?.kind === "avenge" && o.goal.target === b.id) {
            delete o.goal;
            store.people.update(a.id, { outlook: JSON.stringify(o) });
          }
        }
        if (d.recruit && a.faction && !b.faction) joinedByRecruit(ctx.realm, store, b.id, a.faction, store.people.siteDay<SiteDay>(b.site, day)?.factions?.[a.faction]?.prestige ?? 0);
      }
      if (d.rumour && b) {
        for (const who of d.rumour.hearers.slice(0, 3)) {
          if (config.gossip) learn(ctx, who, ref, { day, source: "told", accuracy: 0.8 });
          adjustRel(store, who, b.id, { trust: -5, respect: -3 }, day);
        }
      }
      if (d.leave) {
        const o = outlookOf(a);
        if (!o.goal) o.goal = { kind: "move", since: day };
        store.people.update(a.id, { outlook: JSON.stringify(o) });
      }
      return e.id;
    },
  };
}

/** Who can choose in a place today and what they can see: its grown people in id order, the secrets held there, the day's conditions. */
interface Choosing {
  sd: SiteDay;
  rows: PersonRow[];
  byId: Map<string, PersonRow>;
  known: Map<string, KnownSecret[]>;
}

/** Who chooses in a place on a day, in the order they do, and what they choose among. Null when nobody has anything to decide. */
function whoChooses(ctx: LifeCtx, site: string, day: number): (Choosing & { choosers: PersonRow[] }) | null {
  const { store, realm } = ctx;
  const sd = store.people.siteDay<SiteDay>(site, day) ?? NEUTRAL_DAY;
  // Read from the cache of people alive in the place, never from a query that joins the file: what is not flushed yet must count the same
  // here as in a place caught up later or loaded elsewhere.
  const everyone = (store.people.loadSite(site, "full") as PersonRow[]).filter(grownUp);
  if (everyone.length < 2) return null;
  // Who has something to decide (a grievance held open), and a few more picked by who they are and the day, for the day's variety. A wish
  // to leave is looked at only for these: reading every person's outlook every day would cost more than the choosing.
  const wanting: PersonRow[] = [];
  const rest: PersonRow[] = [];
  // N80: someone wronged lately (in their memory book: done to them or their kin) has something to decide too.
  const wronged = store.book.wronged(day - WRONGED_DAYS(), day);
  for (const r of everyone) {
    if (store.social.hasOpen(r.id) || wronged.has(r.id)) wanting.push(r);
    else if (dailyUnit(realm.seed, r.id, day) < CHOICE_DAY.sample) rest.push(r);
    else if (config.ambitions && SEATED.has(store.careers.ambitionOf(r.id)?.kind ?? "") && dailyUnit(realm.seed, r.id, day, "ambition") < CHOICE_DAY.ambitious) rest.push(r);
    else if (config.society.magic && r.gift && r.gift.includes('"schools":{"') && dailyUnit(realm.seed, r.id, day, "mage") < CHOICE_DAY.mage) rest.push(r);
  }
  // Those who know a secret about someone here have something to decide too (N46): keep it, demand a price, or tell it.
  const known = config.society.secrets ? secretsHeldAt(store, site) : new Map<string, KnownSecret[]>();
  if (known.size > 0) {
    const already = new Set([...wanting, ...rest].map((r) => r.id));
    for (const r of everyone) if (known.has(r.id) && !already.has(r.id)) wanting.push(r);
  }
  if (wanting.length + rest.length === 0) return null;
  // The same order wherever the place is worked out; when more want to choose than a place can in a day, a fair draw of them, not whoever's id sorts first.
  const rows = everyone.sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fair = (r: PersonRow) => dailyUnit(realm.seed, r.id, day, "order");
  // Someone holding a secret over another has a choice to make that can't wait (N46): they go first.
  const holds = (r: PersonRow) => (known.has(r.id) ? 0 : 1);
  const choosers = [...wanting, ...rest].sort((a, b) => holds(a) - holds(b) || fair(a) - fair(b) || (a.id < b.id ? -1 : 1)).slice(0, Math.max(CHOICE_DAY.least, Math.min(CHOICE_DAY.most, Math.ceil(CHOICE_DAY.share * everyone.length))));
  return { sd, rows, byId, known, choosers };
}

/** One person's choice for the day, made through `host`: what they picked, or null when there was nothing for them. Remembers it on their row. */
function chooseOne(ctx: LifeCtx, at: Choosing, id: string, day: number, fights: number, host: (me: PersonRow) => ChoiceHost): Decision | null {
  const { store, realm } = ctx;
  const { sd, rows, byId, known } = at;
  const fresh = store.people.get(id);
  if (!fresh || fresh.death !== null) return null;
  // The people in reach: those they hold something against, then a few by the stream.
  const pool = streamFor(realm.seed, "choice-others", id, day);
  const open = store.social.openOf(id);
  const hates = new Map<string, number>();
  for (const g of open) hates.set(g.against, Math.min(2, (hates.get(g.against) ?? 0) + weightOn(g, day)));
  // N80: what they remember of people weighs too: the wrongs they suffered, and the kindnesses.
  const felt = memoryFeelings(store, id, day);
  for (const [id, f] of felt) if (f.hate > 0) hates.set(id, Math.min(2, (hates.get(id) ?? 0) + f.hate));
  const remembered = [...felt.entries()].filter(([, f]) => f.hate >= 0.3).map(([id]) => byId.get(id)).filter((r): r is PersonRow => !!r && r.id !== id);
  const grudges = [...open.map((g) => byId.get(g.against)), ...remembered].filter((r): r is PersonRow => !!r && r.id !== id);
  const ambition = ambitionCtxOf(ctx, fresh, day);
  // Whoever decides what they want is in reach too (they live here).
  const deciders = (ambition?.deciders ?? []).map((id) => byId.get(id)).filter((r): r is PersonRow => !!r && r.id !== id);
  const mine = known.get(id) ?? [];
  // Whoever their secrets are about is in reach too.
  const subjects = mine.map((k) => byId.get(k.about)).filter((r): r is PersonRow => !!r && r.id !== id);
  const near: PersonRow[] = [...new Map([...grudges, ...deciders, ...subjects].map((r) => [r.id, r])).values()];
  for (let tries = 0; near.length < CHOICE_DAY.others && tries < 12; tries++) {
    const r = rows[Math.floor(pool() * rows.length)]!;
    if (r.id !== id && !near.some((n) => n.id === r.id)) near.push(r);
  }
  near.sort((a, b) => (a.id < b.id ? -1 : 1));
  const c = rowCtx(ctx, fresh, day, sd, near, fights, hates, ambition, mine);
  const decision = decide(c, host(fresh), streamFor(realm.seed, "choice", id, day));
  if (decision && !decision.log.habit) {
    // Remember it on their row: when they last did it (the cooldown).
    const o = outlookOf(store.people.get(id) ?? fresh);
    o.choice = { cd: { ...(o.choice?.cd ?? {}), [decision.picked.action]: day } };
    store.people.update(id, { outlook: JSON.stringify(o) });
  }
  return decision;
}

/**
 * One place's choices for a day, after its people's day, reviews, chatter and gossip. Returns what was chosen (the logs are kept only
 * when `keep`, for the admin and tests; nothing is stored).
 */
export function choiceDay(ctx: LifeCtx, step: Pick<SiteStep, "site">, day: number, opts: { keep?: boolean } = {}): DayChoices {
  const site = step.site;
  const out: DayChoices = { site, day, chose: 0, deeds: 0, logs: [], intents: [] };
  // The choices are made of what chatter leaves behind (relationships, grievances): without chatter there is nothing to choose from.
  if (config.choice.mode !== "all" || !config.chatter) return out;
  // On the day being lived, people make up their minds through the day, not at midnight (game/live/).
  if (heldToday(ctx.realm, site, day)) {
    holdChoices(ctx, site, day);
    return out;
  }
  const { store } = ctx;
  return timed("choice.day", () => {
    const at = whoChooses(ctx, site, day);
    if (!at) return out;
    let fights = 0;
    store.social.transaction(() => {
      for (const me of at.choosers) {
        const decision = chooseOne(ctx, at, me.id, day, fights, (fresh) => hostFor(ctx, fresh, day, () => void (fights += 1)));
        if (!decision) continue;
        out.chose++;
        if (opts.keep) out.logs.push(decision.log);
        const { log, applied } = decision;
        if (!log.habit) out.deeds++;
        if (applied && applied.intent && applied.intent.kind !== "work") out.intents.push({ id: me.id, kind: applied.intent.kind, ...(applied.intent.target ? { target: applied.intent.target } : {}) });
      }
    });
    return out;
  });
}

/** Who will choose in a place today, by id, in order: for a place whose day is lived by the clock (game/live/). */
export function choosersOf(ctx: LifeCtx, site: string, day: number): string[] {
  if (config.choice.mode !== "all" || !config.chatter) return [];
  return whoChooses(ctx, site, day)?.choosers.map((r) => r.id) ?? [];
}

/** The order of ids a place's people were last put in: with the world on one clock (N121) it is asked for a thousand times a day, and it hardly changes. */
const idOrder = new Map<string, string[]>();
function inIdOrder(site: string, rows: PersonRow[]): Pick<Choosing, "rows" | "byId"> {
  const byId = new Map<string, PersonRow>();
  for (const r of rows) byId.set(r.id, r);
  const held = idOrder.get(site);
  if (held?.length === rows.length) {
    const out: PersonRow[] = [];
    for (const id of held) {
      const r = byId.get(id);
      if (!r) break;
      out.push(r);
    }
    if (out.length === rows.length) return { rows: out, byId };
  }
  rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  idOrder.set(site, rows.map((r) => r.id));
  return { rows, byId };
}

/** What someone makes up their mind to do, without doing it: the deeds, to be done (`doDeed`) when they get there. */
export function makeUpMind(ctx: LifeCtx, site: string, id: string, day: number, fights: number): { action: string; deeds: Deed[]; settled: boolean; target?: string } | null {
  const { store, realm } = ctx;
  const everyone = (store.people.loadSite(site, "full") as PersonRow[]).filter(grownUp);
  if (everyone.length < 2) return null;
  const at: Choosing = {
    sd: store.people.siteDay<SiteDay>(site, day) ?? NEUTRAL_DAY,
    ...inIdOrder(site, everyone),
    known: config.society.secrets ? secretsHeldAt(store, site, id) : new Map<string, KnownSecret[]>(),
  };
  const deeds: Deed[] = [];
  let settled = false;
  const decision = chooseOne(ctx, at, id, day, fights, (me) => ({
    seed: realm.seed,
    roll: (key) => streamFor(realm.seed, "choice-roll", me.id, day, key)(),
    finishGoal: () => void (settled = true),
    deed: (d) => void deeds.push(d),
  }));
  if (!decision || decision.log.habit) return null;
  return { action: decision.picked.action, deeds, settled, ...(decision.picked.target ? { target: decision.picked.target } : {}) };
}

/** Do what someone made up their mind to, at an hour of the day. Returns the events' ids. */
export function doDeeds(ctx: LifeCtx, id: string, day: number, hour: number, deeds: Deed[], settled = false): string[] {
  const me = ctx.store.people.get(id);
  if (!me || me.death !== null) return [];
  const host = hostFor(ctx, me, day, () => undefined, hour);
  if (settled) host.finishGoal(id);
  return deeds.map((d) => host.deed(d)).filter((x): x is string => !!x);
}
