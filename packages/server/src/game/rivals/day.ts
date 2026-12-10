import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { TRADES } from "../ambition/kinds.js";
import { temperOf } from "../chatter/person.js";
import { addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import { config as cfg } from "../../config.js";

/** Feelings are kept only with chatter on (N37): off, nothing is written. */
const feel = (...a: Parameters<typeof adjustRel>): void => {
  if (cfg.chatter) adjustRel(...a);
};
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { transfer } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { rivalDream } from "../dreams/day.js";
import { clamp01, diceFor, dueToday, grown, homeRows, livedIn, round2 } from "../liveness/common.js";

/**
 * Rivalries between peers (N90). Two people of one trade in one place, two heirs after the same shop or land, the winner and the best
 * loser of a seat or a contest, or two guild bodies of one trade in one place become **rivals**: a record (kind `rivalry`, `a` and `b` the
 * two, sorted) with a **heat** 0..1. Each week a place is looked at (its own weekday): what happened between rivals in the week past (a
 * seat, a contest, a shop opened in the same trade) heats it; time and forgiving tempers cool it. Each month the sorer of the two acts on
 * it by its heat and their temper: undercutting, slander, a challenge, now and then sabotage. Past `GRUDGE_AT` each holds a grudge
 * against the other (N37), and between families N45's feud follows by itself; a rivalry that stays cool for a year ends in respect.
 */
export const RIVALRY = {
  /** Open rivalries a place keeps at most: one per this many people, at least two. */
  perPeople: 70,
  /** A trade with more shops than its custom (TRADES demand) starts a rivalry between its two closest masters about this often a week. */
  tradeStart: 0.12,
  /** Heat added for a loss between them (a seat, a contest, a shop, an act). */
  loss: 0.15,
  /** Heat lost a month, times (0.5 + forgiveness). */
  cool: 0.06,
  /** Heat added a month by the two's tempers and pride. */
  stoke: 0.05,
  /** At this heat they hold grudges against each other. */
  grudgeAt: 0.85,
  /** A rivalry below this for a year ends in respect. */
  respectBelow: 0.12,
  /** Most acts kept on a rivalry. */
  acts: 6,
} as const;

export type RivalryKind = "trade" | "heirs" | "seat" | "contest" | "guilds";

export interface RivalryData {
  kind: RivalryKind;
  why: string;
  heat: number;
  /** The trade or the faction trade, for a trade or guild rivalry. */
  trade?: string;
  /** Who took the last thing from the other (the sorer one is the other). */
  last?: string;
  /** The last few acts, newest last. */
  acts: Array<{ day: number; by: string; what: string }>;
  /** The day the heat was last over `respectBelow`. */
  warm: number;
  /** The day it was last looked at for its monthly turn. */
  turned?: number;
}
export type Rivalry = Rec<RivalryData>;

export const rivalryId = (a: string, b: string): string => {
  const [x, y] = [a, b].sort() as [string, string];
  return `rivalry:${x}|${y}`;
};

/** The open rivalries of a person (or a faction `f:<id>`). */
export function rivalriesOf(store: Pick<WorldStore, "records">, who: string): Rivalry[] {
  return store.records.open<RivalryData>("rivalry", (r) => r.a === who || r.b === who);
}

/** Start a rivalry between two (or heat the one there is). Returns it. */
export function startRivalry(realm: Realm, store: WorldStore, site: string, a: string, b: string, kind: RivalryKind, why: string, day: number, o: { trade?: string; winner?: string; names?: [string, string] } = {}): Rivalry | null {
  if (a === b) return null;
  const id = rivalryId(a, b);
  const have = store.records.get<RivalryData>(id);
  if (have && have.status === "open") {
    heat(store, have, RIVALRY.loss, day, o.winner, why);
    return store.records.get<RivalryData>(id) ?? null;
  }
  const [x, y] = [a, b].sort() as [string, string];
  const rec: Rivalry = { id, kind: "rivalry", site, a: x, b: y, since: day, status: "open", ended: null, data: { kind, why, heat: 0.25, ...(o.trade ? { trade: o.trade } : {}), ...(o.winner ? { last: o.winner } : {}), acts: [], warm: day } };
  store.records.put<RivalryData>(rec);
  if (!a.startsWith("f:") && !b.startsWith("f:")) {
    const ra = store.people.get(a);
    const rb = store.people.get(b);
    if (ra && rb) {
      recordLifeEvent(realm, store, { kind: "rivalry", actor: a, target: b, site, day, key: `${id}:start`, details: `${ra.name} and ${rb.name} became rivals: ${why}`, importance: 3, why });
      feel(store, a, b, { affection: -10, respect: 5 }, day);
      feel(store, b, a, { affection: -10, respect: 5 }, day);
    }
  } else if (o.names) {
    realmNews(realm, day, site, "society", `${o.names[0]} and ${o.names[1]} are rivals in ${realm.settlements[site]?.name ?? site}: ${why}.`, 2, []);
  }
  return rec;
}

function heat(store: WorldStore, r: Rivalry, by: number, day: number, winner?: string, why?: string): void {
  const h = clamp01(r.data.heat + by);
  store.records.patch<RivalryData>(r.id, { data: { heat: round2(h), ...(winner ? { last: winner } : {}), ...(h >= RIVALRY.respectBelow ? { warm: day } : {}), ...(why ? { why: r.data.why } : {}) } });
}

/** The realm's day: each place on its weekday. */
export function rivalsDay(realm: Realm, store: WorldStore, day: number): void {
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length < 6) continue;
    rivalsAt(realm, store, s.id, rows, day);
  }
  if (day % 28 === 11) guildRivals(realm, store, day);
}

/** A place's week of rivalries: new ones from the week's losses and crowded trades, then each one's monthly turn. */
export function rivalsAt(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const open = store.records.openAt<RivalryData>("rivalry", site);
  const room = Math.max(2, Math.floor(rows.length / RIVALRY.perPeople)) - open.length;
  let made = 0;
  const begin = (a: string, b: string, kind: RivalryKind, why: string, o: { trade?: string; winner?: string } = {}) => {
    const has = store.records.get<RivalryData>(rivalryId(a, b));
    if ((!has || has.status !== "open") && made >= room) return;
    if (startRivalry(realm, store, site, a, b, kind, why, day, o) && (!has || has.status !== "open")) made++;
  };
  // 1. The week's losses: seats won over someone, contests won against someone, a shop opened in a trade another keeps here.
  for (let d = day - 6; d <= day; d++) {
    for (const e of store.eventsAt(site, d, ["seat-won", "contest", "opened-shop"])) {
      if (e.kind === "opened-shop") {
        const opener = byId.get(e.actor);
        if (!opener || !opener.shop) continue;
        const other = rows.filter((r) => r.id !== opener.id && r.job === opener.job && r.shop !== null && r.shop !== undefined).sort((x, y) => Math.abs((x.skill ?? 0) - (opener.skill ?? 0)) - Math.abs((y.skill ?? 0) - (opener.skill ?? 0)) || (x.id < y.id ? -1 : 1))[0];
        if (other && proudEnough(other, day, `shop:${e.id}`, realm)) begin(opener.id, other.id, "trade", `${opener.name} opened a ${TRADES[opener.job as keyof typeof TRADES]?.shop ?? "shop"} beside ${other.name}'s`, { trade: opener.job, winner: opener.id });
        continue;
      }
      const target = e.target && byId.get(e.target);
      if (!target || !byId.has(e.actor)) continue;
      if (!proudEnough(target, day, `lost:${e.id}`, realm)) continue;
      begin(e.actor, target.id, e.kind === "seat-won" ? "seat" : "contest", e.kind === "seat-won" ? `${byId.get(e.actor)!.name} took the seat ${target.name} wanted` : `${byId.get(e.actor)!.name} beat ${target.name} at a contest`, { winner: e.actor });
    }
  }
  // 2. Crowded trades: more shops than the place's custom keeps, and the two closest masters fall out over it.
  for (const job of Object.keys(TRADES).sort()) {
    const shops = rows.filter((r) => r.job === job && r.shop !== null && r.shop !== undefined && grown(r, day));
    const demand = TRADES[job as keyof typeof TRADES]!.demand;
    if (shops.length < 2 || shops.length <= rows.length / demand) continue;
    if (diceFor(realm, "rival-trade", site, job, day)() >= RIVALRY.tradeStart) continue;
    const sorted = [...shops].sort((x, y) => (y.skill ?? 0) - (x.skill ?? 0) || (x.id < y.id ? -1 : 1));
    const [x, y] = [sorted[0]!, sorted[1]!];
    begin(x.id, y.id, "trade", `two ${job}s and not custom enough for both`, { trade: job });
  }
  // 3. Heirs: two grown children of one parent, both counting on the same shop or land (N40's route "inherit").
  const heirs = new Map<string, PersonRow[]>();
  for (const r of rows) {
    const amb = store.careers.ambitionOf(r.id);
    if (!amb || amb.route !== "inherit" || !r.mother) continue;
    const k = `${r.mother}|${amb.kind}|${amb.target ?? ""}`;
    heirs.set(k, [...(heirs.get(k) ?? []), r]);
  }
  for (const [k, l] of [...heirs].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    if (l.length < 2) continue;
    const [x, y] = [...l].sort((p, q) => p.born_day - q.born_day || (p.id < q.id ? -1 : 1));
    if (unitFor(realm.seed, "rival-heirs", k, Math.floor(day / 28)) < 0.25) begin(x!.id, y!.id, "heirs", `${x!.name} and ${y!.name} both count on the same inheritance`);
  }
  // 4. Each rivalry's monthly turn.
  for (const r of store.records.openAt<RivalryData>("rivalry", site)) {
    if (r.data.turned !== undefined && day - r.data.turned < 28) continue;
    const a = byId.get(r.a!) ?? store.people.get(r.a!);
    const b = byId.get(r.b!) ?? store.people.get(r.b!);
    if (!a || !b || a.death !== null || b.death !== null || a.site !== b.site) {
      store.records.end(r.id, day, "ended", { why: "one of them died or left" });
      continue;
    }
    turn(realm, store, r, a, b, day);
  }
}

/** Does a loss sting them enough to start a rivalry? Proud, ambitious and hot-tempered people take it to heart. */
function proudEnough(r: PersonRow, day: number, key: string, realm: Realm): boolean {
  const t = temperOf(r);
  const tr = traitsOfRow(r);
  const w = 0.35 * t.pride + 0.35 * tr.ambition + 0.3 * t.temper;
  return unitFor(realm.seed, "rival-sting", r.id, key, day) < w * 0.7;
}

/** A rivalry's month: it cools or heats by the two's tempers, then the sorer acts by its heat; a grudge past `grudgeAt`, respect when cold. */
function turn(realm: Realm, store: WorldStore, r: Rivalry, a: PersonRow, b: PersonRow, day: number): void {
  const ta = temperOf(a);
  const tb = temperOf(b);
  const site = r.site ?? a.site;
  const rng = diceFor(realm, "rival-turn", r.id, day);
  const cool = RIVALRY.cool * (0.5 + (ta.forgiveness + tb.forgiveness) / 2);
  const stoke = RIVALRY.stoke * ((ta.temper + tb.temper + ta.pride + tb.pride) / 4);
  let h = clamp01(r.data.heat - cool + stoke * rng());
  // The sorer one: the one who lost last, or the prouder.
  const sore = r.data.last === a.id ? b : r.data.last === b.id ? a : ta.pride >= tb.pride ? a : b;
  const other = sore === a ? b : a;
  const ts = sore === a ? ta : tb;
  const acts = [...r.data.acts];
  let what: string | null = null;
  let winner: string | undefined;
  const roll = rng();
  if (h >= 0.75 && ts.honesty < 0.3 && ts.temper > 0.55 && roll < 0.3) {
    what = `${sore.name} spoiled ${other.name}'s work in the night`;
    h = clamp01(h + 0.1);
    recordLifeEvent(realm, store, { kind: "sabotage", actor: sore.id, target: other.id, site, day, key: `${r.id}:sab:${day}`, details: what, importance: 4, why: `their rivalry (${r.data.why})` });
    feel(store, other.id, sore.id, { trust: -15, affection: -15 }, day);
  } else if (h >= 0.55 && roll < 0.55) {
    // A challenge, at the next market or feast: skill and nerve and the dice. The loser is sorer still.
    const sa = (sore.skill ?? 1) + 2 * ts.bravery + 2 * rng();
    const so = (other.skill ?? 1) + 2 * temperOf(other).bravery + 2 * rng();
    winner = sa >= so ? sore.id : other.id;
    const loser = winner === sore.id ? other : sore;
    what = `${sore.name} challenged ${other.name}${r.data.trade ? ` to show who is the better ${r.data.trade}` : ""}, and ${winner === sore.id ? sore.name : other.name} won`;
    h = clamp01(h + 0.08);
    recordLifeEvent(realm, store, { kind: "challenge", actor: winner, target: loser.id, site, day, key: `${r.id}:ch:${day}`, details: what, importance: 3, why: `their rivalry (${r.data.why})` });
    feel(store, loser.id, winner, { affection: -8, respect: 6 }, day);
    // A proud loser of a hot rivalry may set their heart on beating the other once and for all (N82).
    if (h >= 0.65) rivalDream(realm, store, loser, r.id, winner === sore.id ? sore.name : other.name, day);
  } else if (h >= 0.4 && ts.honesty < 0.45 && roll < 0.75) {
    what = `${sore.name} spread talk against ${other.name}`;
    h = clamp01(h + 0.05);
    recordLifeEvent(realm, store, { kind: "slight", actor: sore.id, target: other.id, site, day, key: `${r.id}:sl:${day}`, details: what, importance: 2, why: `their rivalry (${r.data.why})` });
    feel(store, other.id, sore.id, { affection: -10 }, day);
  } else if (h >= 0.3 && r.data.kind === "trade" && roll < 0.85) {
    what = `${sore.name} cut their prices to take ${other.name}'s custom`;
    winner = sore.id;
    recordLifeEvent(realm, store, { kind: "rivalry", actor: sore.id, target: other.id, site, day, key: `${r.id}:cut:${day}`, details: what, importance: 2, why: `their rivalry (${r.data.why})` });
    const amb = store.careers.ambitionOf(other.id);
    if (amb) store.careers.setAmbition({ ...amb, frustration: Math.min(1, round2((amb.frustration ?? 0) + 0.08)) });
  }
  if (what) {
    acts.push({ day, by: sore.id, what });
    if (acts.length > RIVALRY.acts) acts.splice(0, acts.length - RIVALRY.acts);
  }
  const warm = h >= RIVALRY.respectBelow ? day : r.data.warm;
  store.records.patch<RivalryData>(r.id, { data: { heat: round2(h), acts, warm, turned: day, ...(winner ? { last: winner } : {}) } });
  if (h >= RIVALRY.grudgeAt) {
    // Past words: each holds it against the other (N37), and two families with grudges both ways are at feud by N45's own scan.
    const cause = `rival:${r.id}`;
    addGrievance(store, { who: a.id, against: b.id, cause, weight: 0.5, day });
    addGrievance(store, { who: b.id, against: a.id, cause, weight: 0.5, day });
    store.records.end(r.id, day, "grudge", { heat: round2(h) });
    recordLifeEvent(realm, store, { kind: "rivalry", actor: sore.id, target: other.id, site, day, key: `${r.id}:grudge`, details: `What was a rivalry between ${a.name} and ${b.name} has turned to hatred`, importance: 4, why: r.data.why });
  } else if (day - warm >= 360) {
    store.records.end(r.id, day, "respect", { heat: round2(h) });
    feel(store, a.id, b.id, { respect: 15, affection: 5 }, day);
    feel(store, b.id, a.id, { respect: 15, affection: 5 }, day);
    recordLifeEvent(realm, store, { kind: "rivalry", actor: a.id, target: b.id, site, day, key: `${r.id}:respect`, details: `${a.name} and ${b.name} have let their rivalry go, and speak well of each other now`, importance: 2, why: r.data.why });
  }
}

/**
 * Guild bodies of one trade with a hall in the same place (a customary body and a chartered guild, two crowns' bodies in a border town):
 * rivals for the place's custom. Monthly, the hotter takes a little of the other's coin in custom (the ledger, both named) and its heat moves.
 */
export function guildRivals(realm: Realm, store: WorldStore, day: number): void {
  const at = new Map<string, string[]>();
  for (const f of Object.values(realm.factions).sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (f.kind !== "guild" || !f.trade || f.trade === "thieves" || f.dissolved !== undefined) continue;
    for (const site of [f.seat, ...f.branches]) {
      if (!site) continue;
      const k = `${site}|${f.trade}`;
      at.set(k, [...(at.get(k) ?? []), f.id]);
    }
  }
  for (const [k, ids] of [...at].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    if (ids.length < 2) continue;
    const [site, trade] = k.split("|") as [string, string];
    const [x, y] = ids as [string, string];
    const fx = realm.factions[x]!;
    const fy = realm.factions[y]!;
    const have = store.records.get<RivalryData>(rivalryId(`f:${x}`, `f:${y}`));
    const r = have && have.status === "open" ? have : startRivalry(realm, store, site, `f:${x}`, `f:${y}`, "guilds", `two ${trade} guilds with halls in one place`, day, { trade, names: [fx.name, fy.name] });
    if (!r) continue;
    const rng = diceFor(realm, "guild-rival", r.id, day);
    const strong = fx.members.length + fx.wealth / 100 >= fy.members.length + fy.wealth / 100 ? fx : fy;
    const weak = strong === fx ? fy : fx;
    const take = Math.min(60, Math.floor(weak.wealth * 0.03 * (0.5 + r.data.heat) * rng()));
    if (take > 0) transfer(realm, `f:${weak.id}`, `f:${strong.id}`, take, `custom taken by a rival guild in ${realm.settlements[site]?.name ?? site}`, undefined, day);
    const h = clamp01(r.data.heat + (take > 20 ? 0.05 : -0.04));
    const acts = [...r.data.acts, { day, by: `f:${strong.id}`, what: take > 0 ? `${strong.name} took ${take} in custom from ${weak.name}` : `${strong.name} and ${weak.name} kept to their own` }].slice(-RIVALRY.acts);
    store.records.patch<RivalryData>(r.id, { data: { heat: round2(h), acts, warm: h >= RIVALRY.respectBelow ? day : r.data.warm, turned: day, last: `f:${strong.id}` } });
    if (h >= RIVALRY.grudgeAt && (fx.stances[y] ?? 0) > -60) {
      fx.stances[y] = Math.max(-100, (fx.stances[y] ?? 0) - 20);
      fy.stances[x] = Math.max(-100, (fy.stances[x] ?? 0) - 20);
      realmNews(realm, day, site, "society", `${fx.name} and ${fy.name} are at open odds in ${realm.settlements[site]?.name ?? site} over the ${trade}s' custom.`, 3, []);
    }
  }
}

/** Counts for the admin: open rivalries by kind, and how the closed ones ended. */
export function rivalryCounts(store: Pick<WorldStore, "records">): { open: Record<string, number>; ended: Record<string, number> } {
  const open: Record<string, number> = {};
  const ended: Record<string, number> = {};
  for (const r of store.records.list<RivalryData>("rivalry")) {
    if (r.status === "open") open[r.data.kind] = (open[r.data.kind] ?? 0) + 1;
    else ended[r.status] = (ended[r.status] ?? 0) + 1;
  }
  return { open, ended };
}
