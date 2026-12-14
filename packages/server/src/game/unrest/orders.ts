import type { PlayerState } from "../../npc/types.js";
import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { addGrievance } from "../chatter/grievance.js";
import { seededRng, unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { traitsOfRow } from "../people/traits.js";
import { foundFaction } from "../realm/factions.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { policyOf } from "../realm/policy.js";
import type { Realm } from "../realm/types.js";
import { peekArmies, type SoldierData } from "../war/armies.js";
import { payerOf, SIGNING, WAGE } from "../war/pay.js";
import { riseRow } from "./bands.js";
import { defended, note, playerFactionOf, type PlayerFactionState } from "./player.js";
import { moveRows } from "../people/migration.js";
import { killPerson } from "../people/index.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The rest of N57: orders beyond a raid, splits, and how the realm treats a player's faction.
 *
 * - **Trade** (a trading house): the members who go buy and sell at a place; the house's profit comes out of that place's market (its
 *   coffers) into the faction's purse, more with greedy, able members. Wages are paid from that purse first (`payWages`).
 * - **Go to war** (a company): hired out to a crown at war, every member who goes is a sellsword on that army's roll (a soldier record,
 *   `how: "mercenary"`), and the crown pays the company's signing money; they come home at the peace like anyone.
 * - **Spread a rumour** (a rebel band): members talk against the head of the place in its taverns; a few who hear it come to hold it against
 *   the head (grievances, which N56 counts).
 * - **Splits**: a passed-over lieutenant, ambitious and cooling on the player but not greedy enough to sell them, walks out with the members
 *   who think as little of the player, and founds a faction of their own (a realm faction, its leader a figure risen from their row).
 * - **How the realm treats it**: each season the crown of its seat and the other factions weigh it: a rebel band that has won raids gets a
 *   price on its head from a crown that represses; a trading house's rival guilds turn against it as it grows; a company's paymaster thinks
 *   better of it and that crown's enemies worse.
 */

const membersOf = (ctx: LifeCtx, st: PlayerFactionState): PersonRow[] =>
  Object.keys(st.members)
    .sort()
    .map((id) => ctx.store.people.get(id))
    .filter((r): r is PersonRow => !!r && r.death === null && !r.away);

/** Who goes when ordered: loyal enough, by their own lot. */
function whoGoes(ctx: LifeCtx, st: PlayerFactionState, what: string, day: number): PersonRow[] {
  return membersOf(ctx, st).filter((r) => {
    const m = st.members[r.id]!;
    return unitFor(ctx.realm.seed, "pf-order", st.id, what, r.id, day) < (m.loyalty / 100) * (m.rank === "member" ? 1 : 1.2) + 0.2;
  });
}

/** A trading house trades at a place: the profit comes out of the place's coffers into the house's purse. */
export function orderTrade(ctx: LifeCtx, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; profit: number } {
  const { realm } = ctx;
  const st = playerFactionOf(realm, p);
  const s = realm.settlements[site];
  if (!st || !s) return { ok: false, lines: ["You lead no house, or there's no market there."], profit: 0 };
  if (st.kind !== "trading_house") return { ok: false, lines: ["Only a trading house trades."], profit: 0 };
  if (st.tradedOn === day) return { ok: false, lines: ["Your people have traded today already."], profit: 0 };
  const went = whoGoes(ctx, st, `trade:${site}`, day);
  if (went.length === 0) return { ok: false, lines: ["Nobody comes."], profit: 0 };
  const skill = went.reduce((a, r) => a + 0.5 + traitsOfRow(r).greed, 0);
  const want = Math.round(Math.min(s.treasury * 0.03, 3 * skill) * (0.5 + s.prosperity / 100));
  const profit = transfer(realm, `s:${site}`, `f:${st.id}`, want, "a trading house's profit", undefined, day);
  st.tradedOn = day;
  for (const r of went) st.members[r.id]!.loyalty = Math.min(100, st.members[r.id]!.loyalty + (profit > 0 ? 2 : 0));
  const lines = [`${went.length} of your house trade in ${s.name}: ${profit} copper of profit to the house.`];
  note(st, day, lines[0]!);
  return { ok: true, lines, profit };
}

/** A company goes to war for a crown at war: each member who goes is a sellsword on that army's roll. */
export function orderWar(ctx: LifeCtx, p: PlayerState, kingdomId: string, day: number): { ok: boolean; lines: string[]; went: string[] } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  if (!st) return { ok: false, lines: ["You lead no company."], went: [] };
  if (st.kind !== "company") return { ok: false, lines: ["Only a company hires out to a war."], went: [] };
  const a = peekArmies(realm).find((x) => x.party === `k:${kingdomId}` && x.status !== "disbanded");
  if (!a) return { ok: false, lines: ["That crown has no war to pay for."], went: [] };
  const went = whoGoes(ctx, st, `war:${kingdomId}`, day);
  if (went.length === 0) return { ok: false, lines: ["Nobody comes."], went: [] };
  const payer = payerOf(realm, a.party);
  let signed = 0;
  for (const r of went) {
    store.people.update(r.id, { away: JSON.stringify({ journey: a.id, since: (day - 1) * 1440 + 8 * 60, purpose: "war", returns: true }) });
    store.careers.startJob(r.id, "soldier:soldier", r.site, day);
    store.records.put<SoldierData>({ id: `soldier:${r.id}:${a.war}`, kind: "soldier", site: r.site, a: r.id, b: a.id, since: day, status: "serving", ended: null, data: { army: a.id, war: a.war, home: r.site, rank: "soldier", joined: day, how: "mercenary", battles: 0, status: "serving", wage: WAGE.mercenary, paid: 0, owed: 0 } });
    if (payer) signed += transfer(realm, payer, `f:${st.id}`, SIGNING(), "a company's signing money", undefined, day);
    recordLifeEvent(realm, store, { kind: "levied", actor: r.id, site: r.site, day, details: `${r.name} marched to the war with ${realm.factions[st.id]?.name ?? "a company"}`, importance: 3 });
  }
  (a.hired ??= {})[st.seat] = (a.hired[st.seat] ?? 0) + went.length;
  const k = realm.kingdoms[kingdomId];
  (st.served ??= []).push({ kingdom: kingdomId, war: a.war, day, n: went.length });
  const lines = [`${went.length} of your company take ${k?.name ?? "the crown"}'s coin and march to its war; ${signed} copper of signing money to the company.`];
  note(st, day, lines[0]!);
  realmNews(realm, day, st.seat, "war", `${realm.factions[st.id]?.name ?? "A company"} has gone to fight for ${k?.name ?? "a crown"}.`, 4, [], { why: "hired for the war" });
  return { ok: true, lines, went: went.map((r) => r.id) };
}

/** A rebel band spreads a rumour against the head of a place: some who hear it come to hold it against the head. */
export function orderRumour(ctx: LifeCtx, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; turned: string[] } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  const s = realm.settlements[site];
  if (!st || !s) return { ok: false, lines: ["You lead no band."], turned: [] };
  if (st.kind !== "rebels" && st.kind !== "liberation") return { ok: false, lines: ["Only a band sworn against someone spreads that kind of talk."], turned: [] };
  const head = s.leader;
  if (!head) return { ok: false, lines: ["Nobody rules here to talk against."], turned: [] };
  const went = whoGoes(ctx, st, `rumour:${site}`, day).filter((r) => r.site === site);
  if (went.length === 0) return { ok: false, lines: ["None of your people here will talk."], turned: [] };
  const turned: string[] = [];
  const hearers = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && r.job !== "child" && !st.members[r.id] && !["noble", "royal", "gentry"].includes(r.cls));
  for (const r of hearers) {
    if (turned.length >= 2 * went.length) break;
    if (unitFor(realm.seed, "pf-rumour", st.id, r.id, day) >= 0.04 * went.length) continue;
    if (config.chatter && addGrievance(store, { who: r.id, against: head, cause: `rumour:${st.id}:${day}`, weight: 0.15, day })) turned.push(r.id);
  }
  const lines = [`${went.length} of your band talk against ${realm.figures[head]?.name ?? "the head"} in the taverns of ${s.name}; ${turned.length} come away angry.`];
  note(st, day, lines[0]!);
  return { ok: true, lines, turned };
}

/** How long a defend order holds: two paydays. */
export const GUARD_DAYS = knob("unrest.guard_days", 8, [0, 32], "How long a defend order holds: two paydays.", { int: true });

/**
 * Defend (any faction): those loyal enough stand guard over the seat for GUARD_DAYS. A raid on the seat in that time (the lord's men on a
 * traitor's word, bandits on the place) is fought by them (`defended` in unrest/player.ts).
 */
export function orderDefend(ctx: LifeCtx, p: PlayerState, day: number): { ok: boolean; lines: string[]; went: string[] } {
  const { realm } = ctx;
  const st = playerFactionOf(realm, p);
  if (!st) return { ok: false, lines: ["You lead no band."], went: [] };
  if (st.guard && day <= st.guard.until) return { ok: false, lines: [`Your people already stand guard until day ${st.guard.until}.`], went: [] };
  const went = whoGoes(ctx, st, `defend:${st.seat}`, day).filter((r) => r.site === st.seat);
  if (went.length === 0) return { ok: false, lines: ["None of your people at the seat will stand guard."], went: [] };
  st.guard = { by: went.map((r) => r.id), from: day, until: day + GUARD_DAYS() };
  const lines = [`${went.length} of your people stand guard over ${realm.settlements[st.seat]?.name ?? "the seat"} until day ${st.guard.until}.`];
  note(st, day, lines[0]!);
  return { ok: true, lines, went: went.map((r) => r.id) };
}

/**
 * A raid on the seat while the band stands guard (realm day): bandits or raiders hit the place, and those on guard fight beside the watch.
 * It doesn't change the raid's toll (the realm's raid is already worked out); it's a fight the band had, won or lost, and news.
 */
export function guardSeat(ctx: LifeCtx, st: PlayerFactionState, day: number): boolean | null {
  const { realm } = ctx;
  const s = realm.settlements[st.seat];
  if (!s || !st.guard || s.lastRaided === undefined || s.lastRaided < st.guard.from || s.lastRaided > st.guard.until) return null;
  if (st.guard.fought?.some((f) => f.day === s.lastRaided)) return null;
  const won = defended(ctx, st, "the raiders", 3, s.lastRaided);
  realmNews(realm, day, s.id, "band", won ? `${realm.factions[st.id]?.name ?? "A band"} stood with the watch of ${s.name} against the raiders.` : `${realm.factions[st.id]?.name ?? "A band"} stood against the raiders in ${s.name}, and was beaten back.`, 3, [s.name], { why: "standing guard over its seat" });
  return won;
}

/**
 * Free slaves (a liberation group, N59's own order): those loyal enough go with the player by night to a place where slavery is the law,
 * against the watch about at that hour. Won, two to four slaves (real rows) are freed and join the group; they go to its seat where its
 * people live as rows, and stay hidden where they were freed otherwise. Lost, one falls. Either way it is "liberation" news, which slave
 * kingdoms fear (N58) and slaves take hope from (N59).
 */
export function orderFree(ctx: LifeCtx, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[]; freed: string[]; won?: boolean } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  const s = realm.settlements[site];
  if (!st || !s) return { ok: false, lines: ["You lead no band."], freed: [] };
  if (st.kind !== "liberation") return { ok: false, lines: ["Only a liberation group goes to free slaves."], freed: [] };
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (!k?.laws.slavery) return { ok: false, lines: ["Nobody is a slave here."], freed: [] };
  if (st.freedOn === day) return { ok: false, lines: ["Your people went out last night already."], freed: [] };
  const rows = store.people.loadSite(site, "full") as PersonRow[];
  const slaves = rows.filter((r) => r.death === null && r.cls === "slave" && !r.away && r.job !== "child" && !st.members[r.id]).sort((a, b) => a.id.localeCompare(b.id));
  if (slaves.length === 0) return { ok: false, lines: ["You find no slaves here to free."], freed: [] };
  const went = whoGoes(ctx, st, `free:${site}`, day);
  if (went.length === 0) return { ok: false, lines: ["Nobody comes."], freed: [] };
  st.freedOn = day;
  const rng = seededRng(Math.floor(unitFor(realm.seed, "pf-free", st.id, site, day) * 2 ** 31));
  const guards = rows.filter((r) => r.death === null && r.job === "guard" && !r.away).length;
  const strength = went.length + 1;
  const force = Math.max(1, Math.round(guards * 0.25));
  const won = rng() < Math.max(0.15, Math.min(0.85, strength / (strength + force)));
  const fac = realm.factions[st.id]!;
  const freed: string[] = [];
  const lines = [`${went.length} of ${fac.name} go with you by night into ${s.name}.`];
  if (won) {
    const pool = [...slaves];
    const n = Math.min(pool.length, 2 + Math.floor(rng() * 3));
    const chosen: PersonRow[] = [];
    for (let i = 0; i < n; i++) chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
    const seat = realm.settlements[st.seat];
    const toSeat = seat && seat.id !== site && store.people.count(seat.id) > 0;
    if (toSeat) moveRows(ctx, chosen, s, seat, day);
    for (const r of chosen) {
      store.people.update(r.id, { cls: "commoner", master: null, master_id: null, job: "labourer", faction: st.id, origin: JSON.stringify({ site, day, why: `freed by ${fac.name}` }) });
      st.members[r.id] = { joined: day, wage: 0, loyalty: 75, rank: "member", why: [[`freed by ${fac.name}`, 1]] };
      recordLifeEvent(realm, store, { kind: "manumission", actor: r.id, site, day, key: `${st.id}:freed:${r.id}`, details: `${r.name} was freed from slavery in ${s.name} by ${fac.name}${toSeat ? ` and taken to ${seat!.name}` : ""}`, importance: 4 });
      freed.push(r.id);
    }
    st.victories++;
    st.freed = (st.freed ?? 0) + freed.length;
    for (const r of went) st.members[r.id]!.loyalty = Math.min(100, st.members[r.id]!.loyalty + 6);
    lines.push(`You beat off the ${force} of the watch about and bring out ${freed.length} slaves, who swear to the group${toSeat ? ` and go to ${seat!.name}` : ""}.`);
  } else {
    st.defeats++;
    const fell = went[went.length - 1]!;
    if (killPerson(realm, store, fell.id, { cause: "raid", day, note: `fell freeing slaves in ${s.name}` })) delete st.members[fell.id];
    for (const m of Object.values(st.members)) m.loyalty = Math.max(0, m.loyalty - 5);
    lines.push(`The watch is out in force; you're driven off, and ${fell.name} falls.`);
  }
  fac.rows = Object.keys(st.members).length;
  realmNews(realm, day, site, "liberation", won ? `Liberators raided ${s.name} by night and freed ${freed.length} slaves.` : `Liberators raided ${s.name} by night and were driven off.`, won ? 6 : 4, [s.name], { why: fac.creed });
  tally(realm, won ? "liberation_raids_won" : "liberation_raids_lost");
  note(st, day, lines.join(" "));
  return { ok: true, lines, freed, won };
}

/**
 * A season's weighing of each player faction (realm day): splits, and how the crown and other factions treat it. Called from
 * playerFactionsDay.
 */
export function factionSeason(realm: Realm, store: WorldStore, st: PlayerFactionState, day: number): void {
  const ctx: LifeCtx = { realm, store };
  const fac = realm.factions[st.id];
  if (!fac || fac.dissolved !== undefined) return;
  const seat = realm.settlements[st.seat];
  const k = seat?.kingdom ? realm.kingdoms[seat.kingdom] : undefined;
  const crown = k ? realm.factions[k.crown] : undefined;
  const stance = (a: string, b: string, by: number) => {
    const fa = realm.factions[a];
    const fb = realm.factions[b];
    if (!fa || !fb) return;
    fa.stances[b] = Math.max(-100, Math.min(100, (fa.stances[b] ?? 0) + by));
    fb.stances[a] = Math.max(-100, Math.min(100, (fb.stances[a] ?? 0) + by));
  };
  if ((st.kind === "rebels" || st.kind === "liberation") && st.victories > 0 && k && crown && seat?.leader && !st.bounty && policyOf(realm, k.id, "unrest", day) === "repress") {
    st.bounty = { by: seat.leader, amount: 80 + 30 * st.victories, day, why: `${k.name} puts down unrest` };
    note(st, day, `${k.name} put a price on the band (${st.bounty.amount})`);
  }
  if (st.kind === "trading_house") {
    for (const g of Object.values(realm.factions).filter((x) => x.id !== st.id && x.dissolved === undefined && x.kind === "guild" && x.branches.includes(st.seat)).sort((a, b) => a.id.localeCompare(b.id))) {
      if ((fac.wealth ?? 0) > 100 && (g.stances[st.id] ?? 0) > -60) {
        stance(st.id, g.id, -5);
        note(st, day, `${g.name} think the worse of the house as it grows`);
      }
    }
  }
  if (st.kind === "company") {
    for (const s of (st.served ?? []).filter((x) => !x.weighed)) {
      const sk = realm.kingdoms[s.kingdom];
      const w = realm.wars.find((x) => x.id === s.war);
      if (sk) stance(st.id, sk.crown, 10);
      for (const p of w ? [...w.attackers, ...w.defenders] : []) {
        const ok = p.startsWith("k:") ? realm.kingdoms[p.slice(2)] : undefined;
        if (!ok || ok.id === s.kingdom) continue;
        const sameSide = w!.attackers.includes(`k:${s.kingdom}`) === w!.attackers.includes(p);
        if (!sameSide) stance(st.id, ok.crown, -20);
      }
      s.weighed = true;
    }
  }
  split(ctx, st, day);
}

/** A passed-over lieutenant walks out with those who think as little of the player, and founds a faction of their own. */
export function split(ctx: LifeCtx, st: PlayerFactionState, day: number): string | null {
  const { realm, store } = ctx;
  const fac = realm.factions[st.id];
  if (!fac) return null;
  const rows = membersOf(ctx, st);
  for (const r of rows) {
    const m = st.members[r.id]!;
    const t = traitsOfRow(r);
    if (m.rank === "member" || m.loyalty >= 40 || t.ambition < 0.7 || t.greed >= 0.6) continue;
    if (unitFor(realm.seed, "pf-split", st.id, r.id, day) >= 0.35) continue;
    const followers = rows.filter((x) => x.id !== r.id && st.members[x.id]!.loyalty < 45);
    const fig = riseRow(ctx, r, st.seat, day, `split from ${fac.name}`);
    const rng = seededRng(Math.floor(unitFor(realm.seed, "pf-split-name", st.id, r.id) * 2 ** 31));
    const kind = fac.kind === "guild" ? "guild" : fac.kind;
    const nf = foundFaction(realm, rng, { kind, founder: fig, seat: st.seat, creed: fac.creed, why: `${r.name} would not be passed over again`, parent: fac.id, ...(fac.trade ? { trade: fac.trade } : {}) }, day);
    for (const f of [r, ...followers]) {
      delete st.members[f.id];
      store.people.update(f.id, { faction: nf.id });
    }
    nf.rows = 1 + followers.length;
    fac.rows = Object.keys(st.members).length;
    fac.stances[nf.id] = -40;
    nf.stances[fac.id] = -40;
    recordLifeEvent(realm, store, { kind: "split", actor: r.id, site: st.seat, day, key: `${st.id}:split:${r.id}`, details: `${r.name} walked out of ${fac.name} with ${followers.length} others and founded ${nf.name}.`, importance: 5 });
    realmNews(realm, day, st.seat, "faction", `${r.name} split from ${fac.name}, taking ${followers.length} with them, and founded ${nf.name}.`, 4, [r.name, fac.name], { why: "passed over and cooling on its leader" });
    note(st, day, `${r.name} split off with ${followers.length} and founded ${nf.name}`);
    tally(realm, "player_faction_splits");
    return nf.id;
  }
  return null;
}
