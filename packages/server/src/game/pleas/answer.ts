import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { PAY_FLOOR } from "../boardjobs/rank.js";
import { post } from "../market/jobs.js";
import { gradeIndex } from "../market/grades.js";
import { recordLifeEvent } from "../people/events.js";
import { balanceOf, mint, putUp } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import type { Figure, Realm, RealmFaction, Settlement } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { doorWords, PLEA_JOB, PLEA_KIND, PLEAS, SICK_KIND, WELL_OFF, type Plea, type PleaData, type PleaStep, type SickData } from "./model.js";
import { endPlea } from "./troubles.js";
import { CALLS, callToArms, callsDay } from "./calls.js";
import { hallsFromNeed } from "./halls.js";
import { peekExplore } from "../explore/model.js";
import { kindOf } from "../wild/roster.js";
import { CELL_TILES, cellDistance } from "../wild/cells.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The realm's morning of answers (N81): every plea asked yesterday is answered, in id order, by the one it was put to.
 *
 * - **A guild** (a hall of the trade that answers it) or **a priest** helps from its own: the healers or the priest tend the sick, the
 *   hunters' or the farmers' body puts coin on the beasts. Past their means, they say so, and the asker tries the next door.
 * - **The head of the place**, or **the lord above**, or **the crown**: helps if the trouble is one the place can deal with and its
 *   treasury can pay (whoever is asked pays if they can); else passes it up as a petition, one level a morning. A greedy head, or one
 *   asked too often this season, may turn it away: the asker holds it against them and goes around.
 * - The help: coin put on a beast's head (the cull's bounty, which the board carries), or a job on the board (a healer fetched, the deer
 *   kept off the crops), or the sick tended at once. A poor asker pays nothing; a well-off one pays for their own when nobody above will.
 */

type Store = WorldStore;

/** Who decides at a door, who pays, and the place whose size says what it can deal with. */
interface Decider {
  who: string;
  name: string;
  /** The figure who decides (heads, lieges, guild and faith heads), for greed and regard. */
  fig?: Figure;
  payer: string;
  /** The place its means and reach are judged by. */
  place?: Settlement;
  /** A guild or a faith. */
  fac?: RealmFaction;
}

const TRADES_FOR: Record<string, readonly string[]> = { beasts: ["hunters", "farmers"], sick: ["healers"], raided: [], lair: [], dungeon: [] };

const hallHere = (f: RealmFaction, site: string) => f.dissolved === undefined && (f.seat === site || f.branches.includes(site));

/** The place `level` lieges above `site`: its liege, that one's, and past the top the crown's seat. Null past the crown. */
function liegeOf(realm: Realm, site: string, level: number): { s: Settlement; crown: boolean } | null {
  const first = realm.settlements[site];
  if (!first) return null;
  let s: Settlement = first;
  for (let i = 0; i < level; i++) {
    const up: Settlement | undefined = s.liege ? realm.settlements[s.liege] : undefined;
    if (up && !up.abandoned && !up.fallen && up.id !== s.id) {
      s = up;
      continue;
    }
    const kd = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
    const cap: Settlement | undefined = kd ? realm.settlements[kd.capital] : undefined;
    if (!cap || cap.id === s.id) return null;
    s = cap;
  }
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  return { s, crown: !!k && k.capital === s.id };
}

function deciderOf(realm: Realm, store: Store, p: Plea): Decider | null {
  const site = p.site ?? "";
  const d = p.data.door;
  const asker = p.a ? store.people.get(p.a) : undefined;
  if (d === "guild") {
    const facs = Object.values(realm.factions).filter((f) => (f.kind === "guild" || f.kind === "association") && f.trade && (TRADES_FOR[p.data.trouble] ?? []).includes(f.trade) && hallHere(f, site));
    const fac = facs.find((f) => f.id === asker?.faction) ?? facs.sort((a, b) => a.id.localeCompare(b.id))[0];
    if (!fac) return null;
    const fig = fac.leader ? realm.figures[fac.leader] : undefined;
    return { who: `f:${fac.id}`, name: fac.name, ...(fig?.alive ? { fig } : {}), payer: `f:${fac.id}`, ...(realm.settlements[site] ? { place: realm.settlements[site] } : {}), fac };
  }
  if (d === "faith") {
    let faith: string | null = null;
    try {
      faith = asker?.faith ? (JSON.parse(asker.faith) as { faith: string }).faith : null;
    } catch {
      faith = null;
    }
    const fac = faith ? realm.factions[faith] : undefined;
    if (!fac || fac.dissolved !== undefined) return null;
    const fig = fac.leader ? realm.figures[fac.leader] : undefined;
    return { who: `f:${fac.id}`, name: fac.name, ...(fig?.alive ? { fig } : {}), payer: `f:${fac.id}`, fac };
  }
  const at = d === "head" ? { s: realm.settlements[site]!, crown: false } : liegeOf(realm, site, Math.max(1, p.data.level));
  if (!at?.s) return null;
  const k = at.s.kingdom ? realm.kingdoms[at.s.kingdom] : undefined;
  const figId = at.crown && k?.ruler ? k.ruler : at.s.leader;
  const fig = figId ? realm.figures[figId] : undefined;
  if (!fig?.alive) return null;
  return { who: fig.id, name: at.crown ? `${fig.name} (the crown)` : `${fig.name} of ${at.s.name}`, fig, payer: `s:${at.s.id}`, place: at.s };
}

/** Can the place this decider stands for deal with a trouble of this grade? */
function within(dec: Decider, tier: string): boolean {
  const kind = dec.place?.kind ?? "village";
  return gradeIndex(tier) <= gradeIndex(PLEAS.handles[kind] ?? "E");
}

/** The pay for a plea's job, or the coin put on a beast for it. */
export const pleaReward = (tier: string): number => Math.round((PAY_FLOOR[tier as keyof typeof PAY_FLOOR] ?? 10) * PLEAS.payOver);

/** The asker's regard for the one who answered: up when helped, down (and a grudge) when turned away. */
function regard(store: Store, p: Plea, dec: Decider, helped: boolean, day: number): void {
  if (!config.chatter || !p.a || !store.people.get(p.a) || !dec.fig) return;
  const them = dec.fig.person ?? dec.fig.id;
  if (them === p.a) return;
  if (helped) adjustRel(store, p.a, them, { trust: 6, respect: 4 }, day);
  else {
    adjustRel(store, p.a, them, { trust: -8, respect: -6 }, day);
    if (config.chatter) addGrievance(store, { who: p.a, against: them, cause: `plea:${p.id}`, weight: 0.25, day });
  }
}

function step(p: Plea, dec: Decider, day: number, answer: PleaStep["answer"], why: string): PleaStep[] {
  return [...p.data.chain, { day, door: p.data.door ?? "head", who: dec.who, whoName: dec.name, level: p.data.level, answer, why }].slice(-12);
}

/** Turned away, or past them: the asker may try the next door in a day or two. */
function turnAway(realm: Realm, store: Store, p: Plea, dec: Decider | null, day: number, why: string, refused: boolean): void {
  const chain = dec ? step(p, dec, day, refused ? "refused" : "can't", why) : p.data.chain;
  store.records.put<PleaData>({ ...p, status: "refused", data: { ...p.data, chain, next: day + (refused ? PLEAS.aroundAfter : 0) } });
  if (refused && dec) {
    regard(store, p, dec, false, day);
    if (p.a && store.people.get(p.a)) recordLifeEvent(realm, store, { kind: "plea-refused", actor: dec.fig?.id ?? dec.who, target: p.a, site: p.site ?? "", day, key: `${p.id}:${p.data.door}:${day}`, details: `${dec.name} turned away ${p.data.askerName}: ${p.data.words} (${why})`, importance: 4 });
    tally(realm, "pleas_refused");
  }
}

/** Passed up to the lord above as a petition (one level a morning). */
function passUp(realm: Realm, store: Store, p: Plea, dec: Decider, day: number, why: string): void {
  const level = p.data.door === "liege" ? p.data.level + 1 : 1;
  const next = liegeOf(realm, p.site ?? "", level);
  const top = !next || (p.data.door === "liege" && dec.place && next.s.id === dec.place.id);
  if (top) {
    store.records.put<PleaData>({ ...p, data: { ...p.data, chain: step(p, dec, day, "can't", `${why}, and there is nobody above to ask`) } });
    endPlea(store, store.records.get<PleaData>(p.id)!, day, "lapsed", `${dec.name} could not help, and there was nobody above`);
    tally(realm, "pleas_lapsed");
    return;
  }
  store.records.put<PleaData>({ ...p, status: "asked", data: { ...p.data, door: "liege", level, chain: step(p, dec, day, "passed-up", why) } });
  if (dec.fig) recordLifeEvent(realm, store, { kind: "petition", actor: dec.fig.id, site: p.site ?? "", day, key: `${p.id}:up:${level}`, details: `${dec.name} sent word up to ${next!.crown ? "the crown" : next!.s.name} for help: ${p.data.words}`, importance: 3 });
  tally(realm, "pleas_passed_up");
}

/** Helped: the plea is done (or in hand: a job on the board, coin on a beast) and the asker thinks better of the one who helped. */
function helped(realm: Realm, store: Store, p: Plea, dec: Decider, day: number, how: string, o: { status: "done" | "posted"; job?: string; payer?: string; reward?: number }): void {
  const chain = step(p, dec, day, o.status === "posted" ? "posted" : "helped", how);
  const next: Plea = { ...p, b: dec.who, status: o.status, data: { ...p.data, chain, ...(o.job ? { job: o.job } : {}), ...(o.payer ? { payer: o.payer } : {}), ...(o.reward ? { reward: o.reward } : {}) } };
  if (o.status === "done") next.ended = day;
  if (o.status === "done") next.data.end = how;
  store.records.put<PleaData>(next);
  regard(store, p, dec, true, day);
  if (p.a && store.people.get(p.a)) recordLifeEvent(realm, store, { kind: "plea-answered", actor: dec.fig?.id ?? dec.who, target: p.a, site: p.site ?? "", day, key: `${p.id}:answered`, details: `${dec.name} answered ${p.data.askerName}: ${how}`, importance: 3 });
  tally(realm, `pleas_answered_${p.data.door}`);
}

/** Who pays: the one asked if they can; else a well-off asker for their own; else nobody here. */
function payerFor(realm: Realm, store: Store, p: Plea, dec: Decider, reward: number): string | null {
  if (balanceOf(realm, dec.payer) >= reward * PLEAS.canPay) return dec.payer;
  const asker = p.a ? store.people.get(p.a) : undefined;
  if (asker && WELL_OFF.has(asker.cls)) return `r:${asker.id}`;
  return null;
}

/** The help itself, paid by `payer`: the sick tended, coin on a beast, or a job on the board. */
function giveHelp(realm: Realm, store: Store, p: Plea, dec: Decider, payer: string, reward: number, day: number): void {
  const site = p.site ?? "";
  const dungeon = p.data.trouble === "dungeon" ? realm.dungeons[p.data.about] : undefined;
  if (dungeon) {
    // Coin on a dungeon found: the delve on the board carries it (market/day.ts postRealmJobs).
    const from = payer.startsWith("r:") ? `s:${site}` : payer;
    if (payer.startsWith("r:")) mint(realm, from, reward, `${p.data.askerName}'s own coin, for ${dungeon.name}`, undefined, day);
    const put = putUp(realm, from, reward, `dungeon ${dungeon.id}`, day);
    dungeon.bounty += put;
    helped(realm, store, p, dec, day, `put ${put} copper on clearing ${dungeon.name}`, { status: "posted", payer, reward: put });
    return;
  }
  const pack = p.data.trouble !== "sick" && p.data.about !== "deer" ? realm.packs[p.data.about] : undefined;
  if (pack && pack.count >= 2) {
    // Coin on its head: the cull on the board carries it (market/day.ts postRealmJobs), whoever takes it.
    const from = payer.startsWith("r:") ? `s:${site}` : payer;
    if (payer.startsWith("r:")) mint(realm, from, reward, `${p.data.askerName}'s own coin, for the beasts at their fields`, undefined, day);
    const put = putUp(realm, from, reward, `pack ${pack.id}`, day);
    pack.bounty += put;
    helped(realm, store, p, dec, day, `put ${put} copper on the ${pack.species.replace(/_/g, " ")}s' heads`, { status: "posted", payer, reward: put });
    return;
  }
  if (pack && pack.count < 2) {
    endPlea(store, p, day, "over", "the beasts had gone");
    return;
  }
  const sick = p.data.trouble === "sick" ? store.records.get<SickData>(p.data.about) : undefined;
  if (sick && dec.fac && (p.data.door === "guild" || p.data.door === "faith")) {
    // The healers or the priest go themselves.
    store.records.put<SickData>({ ...sick, data: { ...sick.data, tended: day, by: dec.who } });
    helped(realm, store, p, dec, day, p.data.door === "guild" ? `sent a healer to ${sick.data.name}` : `came to pray over ${sick.data.name} and nurse them`, { status: "done" });
    tally(realm, "sick_tended_by_hall");
    return;
  }
  const id = `pj:${p.id}:${day}`;
  const title = sick ? `Bring a healer to ${sick.data.name} at ${realm.settlements[site]?.name ?? "the place"}` : `Keep the deer off ${p.data.askerName}'s crops`;
  post(store, { id, site, kind: PLEA_JOB, giver: payer, title, target: p.id, tier: p.data.tier, reward, day, deadline: PLEAS.jobDays });
  helped(realm, store, p, dec, day, `put a job on the board: ${title.toLowerCase()}`, { status: "posted", job: id, payer, reward });
  tally(realm, "pleas_jobs_posted");
}

/** A plea's trouble has passed by itself: the sick got well or died, the beasts are gone. */
function troubleGone(realm: Realm, store: Store, p: Plea): string | null {
  if (p.data.trouble === "sick") {
    const s = store.records.get<SickData>(p.data.about);
    if (!s || s.ended !== null) return s?.status === "died" ? `${s.data.name} died` : `${s?.data.name ?? "they"} got well`;
    return null;
  }
  if (p.data.about === "deer") return null;
  if (p.data.trouble === "dungeon") {
    const d = realm.dungeons[p.data.about];
    return !d ? "the dungeon is no more" : d.clearedUntil !== undefined && d.clearedUntil > realm.day ? `${d.name} was cleared` : null;
  }
  const pack = realm.packs[p.data.about];
  return !pack || pack.count < 2 ? "the beasts are gone" : null;
}

/** Pleas answered by each decider this season (a stretched head turns some away). */
function answeredThisSeason(pleas: readonly Plea[], day: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pleas) for (const s of p.data.chain) if (s.day > day - seasonDays() && (s.answer === "helped" || s.answer === "posted")) m.set(s.who, (m.get(s.who) ?? 0) + 1);
  return m;
}

/** The realm's morning (office/day.ts `officesDay`): every plea asked is answered, troubles that passed close their pleas. */
export function answerPleas(realm: Realm, store: Store, day: number): void {
  if (!config.society.pleas) return;
  callsDay(realm, store, day);
  hallsFromNeed(realm, store, day);
  raidedPleas(realm, store, day);
  reportsDay(realm, store, day);
  const all = store.records.list<PleaData>(PLEA_KIND);
  const busy = answeredThisSeason(all, day);
  for (const p0 of all) {
    if (p0.ended !== null) {
      if (p0.ended < day - 4 * seasonDays()) store.records.remove(p0.id);
      continue;
    }
    const p = store.records.get<PleaData>(p0.id)!;
    const gone = troubleGone(realm, store, p);
    if (gone) {
      // Coin put on a band's head that is gone now: the help did its work. A job nobody did, or a plea still waiting: it passed by itself.
      endPlea(store, p, day, p.status === "posted" && !p.data.job ? "done" : "over", gone);
      continue;
    }
    const job = p.status === "posted" && p.data.job ? store.jobs.job(p.data.job) : undefined;
    if (p.status === "posted" && p.data.job && (!job || (job.status !== "open" && job.status !== "held"))) {
      endPlea(store, p, day, "lapsed", "the job on the board was never done");
      tally(realm, "pleas_lapsed");
      continue;
    }
    if (day - p.since > (p.status === "posted" ? 2 : 1) * PLEAS.lapseDays) {
      endPlea(store, p, day, "lapsed", "nobody came");
      tally(realm, "pleas_lapsed");
      continue;
    }
    if (p.status !== "asked") continue;
    const dec = deciderOf(realm, store, p);
    if (!dec) {
      turnAway(realm, store, p, null, day, "there was nobody to ask", false);
      continue;
    }
    const reward = pleaReward(p.data.tier);
    const head = p.data.door === "head" || p.data.door === "liege";
    // A greedy head may sit on it; one asked too often this season may turn it away.
    const greed = dec.fig?.greed ?? 0;
    if (head && greed >= PLEAS.greedy && unitFor(realm.seed, "plea-greed", p.id, dec.who) < (greed - 0.5) * 2) {
      turnAway(realm, store, p, dec, day, "they would not spend on it", true);
      continue;
    }
    if (head && (busy.get(dec.who) ?? 0) >= PLEAS.stretched && unitFor(realm.seed, "plea-busy", p.id, dec.who) < 0.5) {
      turnAway(realm, store, p, dec, day, "they had too much on their hands this season", true);
      continue;
    }
    // A lord or the crown asked against a band too big for a party calls for fighters (step 4), and pays them, rather than put coin on it.
    const band = (p.data.trouble === "lair" || p.data.trouble === "raided") && p.data.door === "liege" ? realm.packs[p.data.about] : undefined;
    if (band && band.count >= CALLS.minBand && dec.fig && dec.place) {
      const call = callToArms(realm, store, p, dec.fig, dec.place, band, day);
      if (call) {
        helped(realm, store, p, dec, day, `called ${call.data.raised.length} to arms against ${call.data.band}`, { status: "posted", payer: call.data.payer });
        busy.set(dec.who, (busy.get(dec.who) ?? 0) + 1);
        continue;
      }
    }
    if (!within(dec, p.data.tier)) {
      if (head) passUp(realm, store, p, dec, day, `${p.data.words} was past what ${dec.place?.name ?? "the place"} could deal with`);
      else turnAway(realm, store, p, dec, day, "it was past them", false);
      continue;
    }
    // The healers or the priest go to the sick themselves: no coin changes hands.
    if (p.data.trouble === "sick" && dec.fac && (p.data.door === "guild" || p.data.door === "faith")) {
      giveHelp(realm, store, p, dec, dec.payer, 0, day);
      continue;
    }
    const payer = payerFor(realm, store, p, dec, reward);
    if (!payer) {
      if (head) passUp(realm, store, p, dec, day, "the coffers could not pay for it");
      else turnAway(realm, store, p, dec, day, "they had not the coin", false);
      continue;
    }
    giveHelp(realm, store, p, dec, payer, reward, day);
    busy.set(dec.who, (busy.get(dec.who) ?? 0) + 1);
  }
}

/** Heads whose place a band of the wild raided lately (wild/raids.ts: `lastRaided`, the band's `foe`) ask the lord above for help against it. */
function raidedPleas(realm: Realm, store: Store, day: number): void {
  const raiders = new Map<string, string[]>();
  for (const p of Object.values(realm.packs)) if (p.foe && p.count >= 2) raiders.set(p.foe, [...(raiders.get(p.foe) ?? []), p.id]);
  for (const s of Object.values(realm.settlements).sort((a, b) => a.id.localeCompare(b.id))) {
    if (s.abandoned || s.fallen || (s.lastRaided ?? -99) < day - 1 || !s.leader) continue;
    const head = realm.figures[s.leader];
    if (!head?.alive) continue;
    for (const packId of (raiders.get(s.id) ?? []).sort()) {
      const pack = realm.packs[packId]!;
      const id = `plea:raided:${packId}:${head.id}`;
      const had = store.records.get<PleaData>(id);
      if (had && (had.ended === null || had.ended > day - PLEAS.lapseDays)) continue;
      store.records.put<PleaData>({ id, kind: PLEA_KIND, site: s.id, a: head.id, b: null, since: day, status: "asked", ended: null, data: { trouble: "raided", about: packId, words: `${s.name} was raided by ${pack.species.replace(/_/g, " ")}s`, tier: pack.tier, askerName: head.name, tried: ["liege"], door: "liege", level: 1, asked: day, chain: [] } });
      realmNews(realm, day, s.id, "beast", `${head.name} of ${s.name} sent to ${doorWords("liege", 1)} for help against the raiders.`, 2, [head.name, s.name]);
      tally(realm, "pleas_raided");
    }
  }
}

/** How far (in wild cells) an expedition sees round its place. */
export const SEEN_REACH = knob("pleas.seen_reach", 3, [0, 12], "How far (in wild cells) an expedition sees round its place.", { int: true });

/**
 * Seen and reported (N81 step 3): an expedition home since yesterday tells the head of its place what it came on: the lair of a band that
 * raids (the nearest within reach, not reported before), or a dungeon's mouth it found. The head answers like any plea: coin on its head
 * (its cull or delve then goes on the board), or up the chain when it is past them.
 */
function reportsDay(realm: Realm, store: Store, day: number): void {
  const ex = peekExplore(realm);
  if (!ex) return;
  const pleaded = new Set(store.records.list<PleaData>(PLEA_KIND, (p) => p.ended === null || p.ended > day - PLEAS.lapseDays).map((p) => p.data.about));
  for (const e of ex.expeditions.filter((x) => x.done && x.back >= day - 1 && x.back <= day).sort((a, b) => a.id.localeCompare(b.id))) {
    const s = realm.settlements[e.site];
    if (!s || s.abandoned || s.fallen || !s.leader || !realm.figures[s.leader]?.alive) continue;
    const lead = e.by?.map((id) => realm.figures[id]).find((f) => f?.alive);
    const asker = lead ?? realm.figures[s.leader]!;
    const report = (trouble: "lair" | "dungeon", about: string, words: string, tier: string): void => {
      if (pleaded.has(about)) return;
      pleaded.add(about);
      const id = `plea:${trouble}:${about}:${asker.id}`;
      if (store.records.has(id)) store.records.remove(id);
      store.records.put<PleaData>({ id, kind: PLEA_KIND, site: s.id, a: asker.id, b: null, since: day, status: "asked", ended: null, data: { trouble, about, words, tier: tier as PleaData["tier"], askerName: asker.name, tried: ["head"], door: "head", level: 0, asked: day, chain: [] } });
      recordLifeEvent(realm, store, { kind: "plea", actor: asker.id, site: s.id, day, key: id, details: `${asker.name} told the head of ${s.name}: ${words}`, importance: 4 });
      tally(realm, `pleas_reported_${trouble}`);
    };
    const f = e.found ? ex.finds[e.found] : undefined;
    if (f?.kind === "dungeon" && f.dungeon && realm.dungeons[f.dungeon]) {
      const d = realm.dungeons[f.dungeon]!;
      report("dungeon", d.id, `${e.why} from ${s.name} found the mouth of ${d.name}, and things live in it`, d.tier);
    }
    const near = Object.values(realm.packs)
      .filter((p) => p.cell && p.count >= 2 && kindOf(p.kind ?? "")?.raids && !pleaded.has(p.id))
      .map((p) => {
        const [cx, cy] = p.cell!.split(":").map(Number) as [number, number];
        return { p, d: cellDistance({ cx, cy }, s.pos) };
      })
      .filter((x) => x.d <= SEEN_REACH() * CELL_TILES)
      .sort((a, b) => a.d - b.d || a.p.id.localeCompare(b.p.id))[0];
    if (near) {
      const k = kindOf(near.p.kind ?? "");
      near.p.reported ??= s.id;
      report("lair", near.p.id, `${e.why} from ${s.name} saw the lair of ${near.p.count} ${k?.plural ?? `${near.p.species.replace(/_/g, " ")}s`} out in the wild`, near.p.tier);
    }
  }
}

/** Rows asking now, for tests and the admin. */
export const askersAt = (store: Store, site: string): PersonRow[] => store.records.listAt<PleaData>(PLEA_KIND, site, (p) => p.ended === null).map((p) => store.people.get(p.a ?? "") as PersonRow | undefined).filter((r): r is PersonRow => !!r);
