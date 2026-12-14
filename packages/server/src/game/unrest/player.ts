import { newId } from "../realm/ids.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import { hateOn, strongestOf } from "../chatter/grievance.js";
import { viewOf } from "../chatter/rel.js";
import { streamFor } from "../dice.js";
import type { CaseData } from "../law/trial.js";
import { recordLifeEvent } from "../people/events.js";
import { killPerson } from "../people/index.js";
import type { LifeCtx } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { addFaction } from "../realm/generate.js";
import { realmNews, tally } from "../realm/log.js";
import type { FactionKind, Realm, RealmFaction } from "../realm/types.js";
import { oppresses } from "./totals.js";
import { factionSeason, guardSeat } from "./orders.js";
import { transfer } from "../realm/ledger.js";
import { config } from "../../config.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Player-led factions (N57). The player founds a faction (a rebel band, a liberation group, a mercenary company, a merchant house) and
 * leads it: a normal realm faction whose leader is the player (`leader: "player"`), run by this module rather than the realm's faction
 * day. Townsfolk **decide** whether to join (a score whose parts name their reasons: the pay against what they earn, their own grievances
 * for a rebel band, their boldness for a company, what they think of the player, fear of the crown), and some refuse, and one may report
 * a rebel recruiter. Every member has a **loyalty** (0..100) fed by wages paid or owed, victories and defeats, and being passed over.
 * **Orders** are a bonus to what members would do, never a command: a raid on the lord's granary is joined by those loyal enough, and
 * fought against the granary's guards. Under a low enough loyalty members **desert**; an ambitious, disloyal lieutenant with an
 * opportunity (unpaid wages, a bounty on the band) **betrays** it to the lord, whose men raid the seat; the why names each part.
 */
export const PLAYER = "player";
export const PLAYER_KINDS = ["rebels", "liberation", "company", "trading_house"] as const;
export type PlayerKind = (typeof PLAYER_KINDS)[number];
const AS_KIND: Record<PlayerKind, FactionKind> = { rebels: "rebels", liberation: "rebels", company: "association", trading_house: "guild" };
const COST: Record<PlayerKind, number> = { rebels: 20, liberation: 20, company: 150, trading_house: 300 };

export const JOIN_FACTION_AT = knob("unrest.join_faction_at", 0.5, [0, 1], "JOIN_FACTION_AT in game/unrest/player.ts");
export const START_LOYALTY = knob("unrest.start_loyalty", 50, [0, 200], "START_LOYALTY in game/unrest/player.ts", { int: true });
export const LEAVE_LOYALTY = knob("unrest.leave_loyalty", 15, [0, 60], "LEAVE_LOYALTY in game/unrest/player.ts", { int: true });
export const BETRAY_LOYALTY = knob("unrest.betray_loyalty", 35, [0, 140], "BETRAY_LOYALTY in game/unrest/player.ts", { int: true });
/** Wages fall due every so many days. */
export const PAY_EVERY = knob("unrest.pay_every", 4, [0, 16], "Wages fall due every so many days.", { int: true });
export const RANKS = ["member", "lieutenant", "quartermaster"] as const;

export interface PMember {
  joined: number;
  wage: number;
  loyalty: number;
  rank: (typeof RANKS)[number];
  why: Array<[string, number]>;
}

export interface PlayerFactionState {
  id: string;
  kind: PlayerKind;
  seat: string;
  members: Record<string, PMember>;
  /** Wages owed and since when they've gone unpaid. */
  owed: number;
  unpaidSince?: number;
  nextPay: number;
  victories: number;
  defeats: number;
  /** Food taken (a raid on a granary), held by the faction. */
  stores: number;
  /** A price on the band's head, by whom. */
  bounty?: { by: string; amount: number; day: number; why: string };
  betrayed?: { by: string; day: number; why: string; parts: Array<[string, number]> };
  /** The last day a trading house traded, and the wars a company has fought in (unrest/orders.ts). */
  tradedOn?: number;
  served?: Array<{ kingdom: string; war: string; day: number; n: number; weighed?: boolean }>;
  /** Standing guard over the seat (the defend order, unrest/orders.ts): who, until when, and the fights it has had. */
  guard?: { by: string[]; from: number; until: number; fought?: Array<{ day: number; against: string; won: boolean }> };
  /** The last day a liberation group freed slaves on the player's order, and how many it has freed. */
  freedOn?: number;
  freed?: number;
  log: Array<{ day: number; text: string }>;
}

const stateOf = (realm: Realm): Record<string, PlayerFactionState> => ((realm.society ??= {}).playerFactions ??= {}) as Record<string, PlayerFactionState>;
export const playerFactionOf = (realm: Realm, p: Pick<PlayerState, "society">): PlayerFactionState | undefined => {
  const id = p.society?.faction as string | undefined;
  return id ? (realm.society?.playerFactions as Record<string, PlayerFactionState> | undefined)?.[id] : undefined;
};
export const isPlayerFaction = (f: Pick<RealmFaction, "leader">): boolean => f.leader === PLAYER;

export const note = (st: PlayerFactionState, day: number, text: string) => {
  st.log.push({ day, text });
  if (st.log.length > 40) st.log.splice(0, st.log.length - 40);
};

/** Found a faction led by the player (decision 1). */
export function foundPlayerFaction(ctx: LifeCtx, p: PlayerState, o: { kind: PlayerKind; name: string; creed: string; seat: string }, day: number): { ok: boolean; lines: string[]; faction?: RealmFaction } {
  const { realm } = ctx;
  if (playerFactionOf(realm, p)) return { ok: false, lines: ["You already lead a band of your own."] };
  const seat = realm.settlements[o.seat];
  if (!seat) return { ok: false, lines: ["There's nowhere to found it."] };
  if (p.money < COST[o.kind]) return { ok: false, lines: [`You need ${COST[o.kind]} copper to start it.`] };
  if (o.kind === "company" && (p.renown ?? 0) < 10) return { ok: false, lines: ["Nobody would follow a sellsword nobody has heard of."] };
  p.money -= COST[o.kind];
  const id = newId(realm, "pf");
  const fac = addFaction(realm, { id, name: o.name, kind: AS_KIND[o.kind], ...(o.kind === "trading_house" ? { trade: "merchants" as const } : {}), creed: o.creed, leader: PLAYER, members: [], seat: seat.id, branches: o.kind === "rebels" || o.kind === "liberation" ? [] : [seat.id], wealth: 0, founded: day, stances: {}, rows: 0 });
  for (const other of Object.values(realm.factions)) {
    if (other.id === id || other.dissolved !== undefined) continue;
    const s = AS_KIND[o.kind] === "rebels" && other.kind === "crown" && other.kingdom === seat.kingdom ? -80 : other.kind === "gang" ? -40 : 0;
    fac.stances[other.id] = s;
    other.stances[id] = s;
  }
  stateOf(realm)[id] = { id, kind: o.kind, seat: seat.id, members: {}, owed: 0, nextPay: day + PAY_EVERY(), victories: 0, defeats: 0, stores: 0, log: [] };
  (p.society ??= {}).faction = id;
  tally(realm, "player_factions");
  // A rebel band is founded in secret; anything else is news.
  if (AS_KIND[o.kind] !== "rebels") realmNews(realm, day, seat.id, "faction", `${p.name} has founded ${o.name} in ${seat.name}.`, 4, [p.name, o.name, seat.name], { why: o.creed });
  return { ok: true, lines: [`You found ${o.name} in ${seat.name}: "${o.creed}".`], faction: fac };
}

/** Would this person join the player's faction (decision 2)? The parts name their reasons. */
export function joinFactionScore(ctx: LifeCtx, st: PlayerFactionState, row: PersonRow, wage: number, day: number): { score: number; parts: Array<[string, number]> } {
  const { realm, store } = ctx;
  const t = traitsOfRow(row);
  const parts: Array<[string, number]> = [];
  const earns = row.cls === "slave" ? 0 : row.cls === "serf" ? 2 : row.cls === "commoner" ? 4 : 6;
  parts.push([`pay ${wage} against ${earns} earned`, Math.round(Math.max(-0.3, Math.min(0.4, (wage - earns) / 10)) * 100) / 100]);
  if (st.kind === "rebels" || st.kind === "liberation") {
    // Their own wrongs: the heaviest grievance they hold against someone with power over them.
    const g = strongestOf(store, row.id, day);
    const v = g ? oppresses(ctx, row, g.g.against) : null;
    if (g && v) parts.push([`grievance vs ${v.name}`, Math.round(Math.min(1, g.weight) * 0.7 * 100) / 100]);
    if (row.cls === "serf" || row.cls === "slave") parts.push([`a ${row.cls}`, 0.15]);
    parts.push(["fear of the crown", Math.round(-(1 - t.bravery) * 0.25 * 100) / 100]);
  } else if (st.kind === "company") parts.push(["a taste for a fight", Math.round((t.bravery - 0.4) * 0.5 * 100) / 100]);
  else parts.push(["a head for trade", Math.round((t.greed - 0.4) * 0.4 * 100) / 100]);
  const v = viewOf(store, row.id, PLAYER, day);
  if (v.trust || v.affection) parts.push(["what they think of you", Math.round(((v.trust + v.affection) / 200) * 0.4 * 100) / 100]);
  if (st.victories + st.defeats > 0) parts.push(["the band's name", Math.round(((st.victories - st.defeats) / Math.max(4, st.victories + st.defeats)) * 0.2 * 100) / 100]);
  parts.push(["loyal to their betters", Math.round(-(t.loyalty - 0.5) * 0.3 * 100) / 100]);
  void realm;
  return { score: Math.round(parts.reduce((a, [, x]) => a + x, 0) * 100) / 100, parts };
}

/** The player asks someone to join, for a wage. Refusals are real; a loyal soul asked to rebel may report it. */
export function askToJoin(ctx: LifeCtx, p: PlayerState, row: PersonRow, wage: number, day: number): { joined: boolean; lines: string[]; parts: Array<[string, number]>; reported?: boolean } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  if (!st) return { joined: false, lines: ["You lead no band to ask them into."], parts: [] };
  if (st.members[row.id]) return { joined: false, lines: [`${row.name} is already one of yours.`], parts: [] };
  if (row.death !== null || row.job === "child") return { joined: false, lines: ["They can't."], parts: [] };
  const { score, parts } = joinFactionScore(ctx, st, row, wage, day);
  const fac = realm.factions[st.id]!;
  const why = parts.filter(([, v]) => Math.abs(v) >= 0.1).map(([k]) => k).join(", ");
  if (score >= JOIN_FACTION_AT()) {
    st.members[row.id] = { joined: day, wage, loyalty: Math.round(Math.min(90, START_LOYALTY() + 30 * (score - JOIN_FACTION_AT()))), rank: "member", why: parts };
    fac.rows = Object.keys(st.members).length;
    note(st, day, `${row.name} joined (${why})`);
    recordLifeEvent(realm, store, { kind: "recruited", actor: row.id, site: row.site, day, details: `${row.name} joined ${fac.name}.`, importance: 2, key: `${st.id}:${row.id}`, why });
    return { joined: true, lines: [`${row.name} joins ${fac.name}${why ? ` (${why})` : ""}.`], parts };
  }
  const t = traitsOfRow(row);
  const rebels = st.kind === "rebels" || st.kind === "liberation";
  const reported = rebels && t.loyalty > 0.7 && hateOn(store, row.id, realm.settlements[row.site]?.leader ?? "", day) < 0.05 && streamFor(realm.seed, "report", st.id, row.id, day)() < 0.5;
  if (reported) report(ctx, st, row, day);
  note(st, day, `${row.name} refused${reported ? " and went to the head" : ""}`);
  return { joined: false, lines: [`${row.name} won't join you${why ? ` (${why})` : ""}.${reported ? " They looked away too quickly; you think they'll talk." : ""}`], parts, ...(reported ? { reported } : {}) };
}

/** Someone told the head of a rebel band: a price goes on it. */
function report(ctx: LifeCtx, st: PlayerFactionState, by: PersonRow, day: number): void {
  const head = ctx.realm.settlements[st.seat]?.leader;
  if (!head || st.bounty) return;
  st.bounty = { by: head, amount: 100, day, why: `${by.name} told of a rebel band` };
}

/** Hand out a rank; an ambitious member passed over thinks less of you. */
export function promote(ctx: LifeCtx, p: PlayerState, rowId: string, rank: PMember["rank"], day: number): string[] {
  const st = playerFactionOf(ctx.realm, p);
  const m = st?.members[rowId];
  if (!st || !m) return ["They aren't one of yours."];
  m.rank = rank;
  m.wage += rank === "member" ? 0 : 2;
  m.loyalty = Math.min(100, m.loyalty + 10);
  for (const [id, o] of Object.entries(st.members)) {
    if (id === rowId || o.rank !== "member") continue;
    const r = ctx.store.people.get(id);
    if (r && traitsOfRow(r).ambition > 0.7) o.loyalty = Math.max(0, o.loyalty - 6);
  }
  const name = ctx.store.people.get(rowId)?.name ?? "them";
  note(st, day, `${name} made ${rank}`);
  return [`You make ${name} your ${rank}.`];
}

/** Pay what is owed (decision 5): loyalty rises when wages come on time. */
export function payWages(ctx: LifeCtx, p: PlayerState, day: number): string[] {
  const st = playerFactionOf(ctx.realm, p);
  if (!st) return ["You lead no band."];
  if (st.owed <= 0) return ["Nobody is owed anything."];
  // The faction's own purse (a trading house's profit, a company's signing money) pays first; the player makes up the rest.
  const fac = ctx.realm.factions[st.id];
  const fromPurse = Math.min(st.owed, fac?.wealth ?? 0);
  if (p.money < st.owed - fromPurse) return [`You owe ${st.owed} copper and have ${p.money}${fromPurse > 0 ? ` (and ${fromPurse} in the purse)` : ""}.`];
  // Members have no purse of their own: what they are paid is spent where the faction sits.
  if (fac && fromPurse > 0) transfer(ctx.realm, `f:${fac.id}`, `s:${st.seat}`, fromPurse, "wages to its members", undefined, day);
  p.money -= st.owed - fromPurse;
  const paid = st.owed;
  st.owed = 0;
  delete st.unpaidSince;
  for (const m of Object.values(st.members)) m.loyalty = Math.min(100, m.loyalty + 4);
  note(st, day, `wages paid (${paid})`);
  return [`You pay out ${paid} copper in wages.`];
}

const membersHere = (ctx: LifeCtx, st: PlayerFactionState): PersonRow[] =>
  Object.keys(st.members)
    .sort()
    .map((id) => ctx.store.people.get(id))
    .filter((r): r is PersonRow => !!r && r.death === null);

/**
 * An order (decision 4): a raid on a place's granary. Each member weighs it (their loyalty, their rank, the order's push); those who go
 * fight the granary's guards. Won, the stores are taken and a price goes on the band; lost, some fall or are taken.
 */
export function orderRaid(ctx: LifeCtx, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; went: string[]; won?: boolean } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  const s = realm.settlements[site];
  if (!st || !s) return { ok: false, lines: ["You lead no band, or there's no granary there."], went: [] };
  const fac = realm.factions[st.id]!;
  const rng = streamFor(realm.seed, "pf-raid", st.id, site, day);
  const went: string[] = [];
  const ignored: string[] = [];
  for (const r of membersHere(ctx, st)) {
    const m = st.members[r.id]!;
    const go = (m.loyalty / 100) * (m.rank === "member" ? 1 : 1.2) + 0.2;
    if (rng() < go) went.push(r.id);
    else if (m.loyalty < 35) ignored.push(r.name);
  }
  if (went.length === 0) return { ok: false, lines: ["Nobody comes."], went };
  const guards = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.job === "guard" && !r.away && !st.members[r.id]).length;
  const force = 1 + Math.round(guards * 0.5);
  const strength = went.length + 1;
  const won = rng() < Math.max(0.1, Math.min(0.9, strength / (strength + force)));
  const lines = [`${went.length} of your band go with you to the granary of ${s.name}${ignored.length > 0 ? `; ${ignored.join(", ")} ignored the order` : ""}.`];
  const head = s.leader ? realm.figures[s.leader] : undefined;
  if (won) {
    const taken = Math.min(s.food, 4 + 2 * went.length);
    s.food = Math.max(0, s.food - taken);
    st.stores += taken;
    st.victories++;
    for (const id of went) st.members[id]!.loyalty = Math.min(100, st.members[id]!.loyalty + 8);
    lines.push(`You beat off the ${force} on guard and carry off the granary's stores.`);
    if (head) st.bounty = { by: head.id, amount: Math.max(st.bounty?.amount ?? 0, 100 + 20 * went.length), day, why: `the raid on the granary of ${s.name}` };
  } else {
    st.defeats++;
    const fallen = went.slice(0, 1 + Math.floor(rng() * 2));
    for (const id of fallen) {
      killPerson(realm, store, id, { cause: "raid", day, note: `fell raiding the granary of ${s.name}` });
      delete st.members[id];
    }
    for (const m of Object.values(st.members)) m.loyalty = Math.max(0, m.loyalty - 6);
    lines.push(`The guards drive you off; ${fallen.length} of yours fall.`);
  }
  fac.rows = Object.keys(st.members).length;
  realmNews(realm, day, site, "raid", won ? `Rebels raided the granary of ${s.name} and carried off its stores.` : `Rebels tried the granary of ${s.name} and were driven off.`, 5, [s.name], { why: fac.creed });
  note(st, day, lines.join(" "));
  return { ok: true, lines, went, won };
}

/**
 * The faction's day (decisions 5–6), in the realm's day: wages fall due; unpaid wages, then fear and ambition, wear loyalty down; the
 * least loyal desert; and an ambitious, disloyal lieutenant with an opportunity sells the band to the lord.
 */
export function playerFactionsDay(realm: Realm, store: WorldStore, day: number): void {
  const all = realm.society?.playerFactions as Record<string, PlayerFactionState> | undefined;
  if (!all) return;
  const ctx: LifeCtx = { realm, store };
  for (const st of Object.values(all).sort((a, b) => a.id.localeCompare(b.id))) {
    const fac = realm.factions[st.id];
    if (!fac || fac.dissolved !== undefined) continue;
    const rows = membersHere(ctx, st);
    for (const id of Object.keys(st.members)) if (!rows.some((r) => r.id === id)) delete st.members[id];
    if (day >= st.nextPay) {
      st.owed += rows.reduce((a, r) => a + st.members[r.id]!.wage * PAY_EVERY(), 0);
      st.nextPay = day + PAY_EVERY();
      if (st.owed > 0) st.unpaidSince ??= day;
    }
    const unpaid = st.unpaidSince !== undefined ? day - st.unpaidSince : 0;
    for (const r of rows) {
      const m = st.members[r.id]!;
      if (unpaid > 0) m.loyalty = Math.max(0, m.loyalty - (unpaid > PAY_EVERY() ? 3 : 1));
      if (st.bounty) m.loyalty = Math.max(0, m.loyalty - (traitsOfRow(r).bravery < 0.4 ? 1 : 0));
    }
    // Desertion.
    for (const r of rows) {
      const m = st.members[r.id]!;
      if (m.loyalty >= LEAVE_LOYALTY() || m.rank !== "member") continue;
      delete st.members[r.id];
      note(st, day, `${r.name} deserted${unpaid > 0 ? ` (unpaid for ${unpaid} days)` : ""}`);
    }
    fac.rows = Object.keys(st.members).length;
    // Standing guard (the defend order): a raid on the seat is fought.
    guardSeat(ctx, st, day);
    // Each season: splits, and how the crown and the other factions treat it (unrest/orders.ts).
    if (day % Math.max(4, Math.round(config.daysPerYear / 4)) === 0) factionSeason(realm, store, st, day);
    if (st.betrayed) continue;
    // Betrayal: a lieutenant with low loyalty, ambition and greed, and an opportunity.
    for (const r of rows) {
      const m = st.members[r.id];
      if (!m || m.rank === "member" || m.loyalty >= BETRAY_LOYALTY()) continue;
      const t = traitsOfRow(r);
      if (t.ambition < 0.55) continue;
      const opportunity = (st.bounty ? 1 : 0) + (unpaid >= 2 * PAY_EVERY() ? 1 : 0);
      if (opportunity === 0) continue;
      const parts: Array<[string, number]> = [["loyalty", m.loyalty], ["ambition", Math.round(t.ambition * 100) / 100], ["greed", Math.round(t.greed * 100) / 100]];
      if (unpaid > 0) parts.push([`unpaid wages for ${unpaid} days`, unpaid]);
      if (st.bounty) parts.push([`the lord's bounty of ${st.bounty.amount}`, st.bounty.amount]);
      const p = 0.15 + 0.3 * (t.ambition - 0.55) + 0.2 * t.greed + 0.1 * opportunity;
      if (streamFor(realm.seed, "betray", st.id, r.id, day)() >= p) continue;
      betray(ctx, st, r, day, parts);
      break;
    }
  }
}

function betray(ctx: LifeCtx, st: PlayerFactionState, r: PersonRow, day: number, parts: Array<[string, number]>): void {
  const { realm, store } = ctx;
  const s = realm.settlements[st.seat]!;
  const fac = realm.factions[st.id]!;
  const head = s.leader ? realm.figures[s.leader] : undefined;
  const why = parts.filter(([k]) => k !== "loyalty").map(([k]) => k).join(", ");
  st.betrayed = { by: r.id, day, why, parts };
  delete st.members[r.id];
  // The lord's men raid the seat: members there are taken for sedition, the stores seized. Unless the band stands guard (the defend order),
  // and beats them off.
  const taken: string[] = [];
  const guards = (store.people.loadSite(s.id, "full") as PersonRow[]).filter((x) => x.death === null && x.job === "guard").map((x) => x.id).slice(0, 3);
  const held = defended(ctx, st, `${head ? head.name : "the watch"}'s men`, guards.length, day);
  if (held) {
    recordLifeEvent(realm, store, { kind: "exposure", actor: r.id, ...(head?.person ? { target: head.person } : {}), site: s.id, day, details: `${r.name} sold ${fac.name} to ${head ? head.name : "the watch"}, but the band stood guard and beat the raid off.`, importance: 5, key: `${st.id}:betrayed`, why });
    realmNews(realm, day, s.id, "band", `${head ? head.name : "The watch"}'s men raided the hideout of ${fac.name} in ${s.name} on ${r.name}'s word, and were beaten off by the band on guard.`, 5, [s.name, fac.name], { why });
    note(st, day, `${r.name} betrayed the band (${why}); the guard beat the raid off`);
    return;
  }
  for (const m of membersHere(ctx, st).filter((x) => x.site === s.id).slice(0, 4)) {
    const id = `case:sedition:${st.id}:${m.id}`;
    if (!store.records.has(id)) store.records.put<CaseData>({ id, kind: "case", site: s.id, a: r.id, b: m.id, since: day, status: "open", ended: null, data: { crime: "sedition", accused: m.id, accuser: r.id, witnesses: [r.id, ...guards], text: `sworn to ${fac.name}` } });
    taken.push(m.id);
    delete st.members[m.id];
  }
  st.stores = 0;
  fac.rows = Object.keys(st.members).length;
  delete st.bounty;
  recordLifeEvent(realm, store, { kind: "exposure", actor: r.id, ...(head?.person ? { target: head.person } : {}), site: s.id, day, details: `${r.name} sold ${fac.name} to ${head ? head.name : "the watch"}.`, importance: 6, key: `${st.id}:betrayed`, why });
  realmNews(realm, day, s.id, "band", `${head ? head.name : "The watch"}'s men raided the hideout of ${fac.name} in ${s.name}: ${r.name} sold them out, and ${taken.length} were taken.`, 5, [s.name, fac.name], { why });
  note(st, day, `${r.name} betrayed the band (${why}); ${taken.length} taken`);
}

/**
 * The band stands guard over its seat (the defend order) and a force comes against it: those on guard who are still with the band fight it.
 * Returns true when they beat it off. A win is a victory and loyalty for those who stood; a loss is a defeat. Exported for the seat's raids.
 */
export function defended(ctx: LifeCtx, st: PlayerFactionState, against: string, force: number, day: number): boolean {
  const g = st.guard;
  if (!g || day < g.from || day > g.until) return false;
  const on = g.by.filter((id) => st.members[id] && ctx.store.people.get(id)?.death === null);
  if (on.length === 0) return false;
  const strength = on.length + 1;
  const won = streamFor(ctx.realm.seed, "pf-defend", st.id, against, day)() < Math.max(0.1, Math.min(0.9, strength / (strength + Math.max(1, force) * 1.2)));
  (g.fought ??= []).push({ day, against, won });
  if (won) {
    st.victories++;
    for (const id of on) st.members[id]!.loyalty = Math.min(100, st.members[id]!.loyalty + 6);
  } else st.defeats++;
  note(st, day, `${on.length} on guard ${won ? "beat off" : "could not hold against"} ${against}`);
  return won;
}

export function playerFactionView(realm: Realm, store: WorldStore, p: Pick<PlayerState, "society">): { name: string; kind: string; seat: string; owed: number; stores: number; bounty?: number; members: Array<{ id: string; name: string; rank: string; loyalty: number; wage: number }>; log: string[] } | null {
  const st = playerFactionOf(realm, p);
  const fac = st ? realm.factions[st.id] : undefined;
  if (!st || !fac) return null;
  return {
    name: fac.name,
    kind: st.kind,
    seat: realm.settlements[st.seat]?.name ?? st.seat,
    owed: st.owed,
    stores: st.stores,
    ...(st.bounty ? { bounty: st.bounty.amount } : {}),
    members: Object.entries(st.members).map(([id, m]) => ({ id, name: store.people.get(id)?.name ?? id, rank: m.rank, loyalty: m.loyalty, wage: m.wage })),
    log: st.log.slice(-8).map((l) => `day ${l.day}: ${l.text}`),
  };
}
