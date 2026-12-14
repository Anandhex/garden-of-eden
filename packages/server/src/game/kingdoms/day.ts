import { config } from "../../config.js";
import { seededRng, unitFor } from "../dice.js";
import { leave } from "../realm/factions.js";
import { addFaction } from "../realm/generate.js";
import { armyOf, declareWar, shiftOpinion, sign, warOf } from "../realm/diplomacy.js";
import { addDeed, addRenown } from "../realm/figures.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { settlementSide } from "../realm/military.js";
import { COLORS, factionName, kingdomName } from "../realm/names.js";
import { policyDef, policyKeysOf, policyOf, rulerLean, pickValue, TEMPORARY_KEYS } from "../realm/policy.js";
import { KIND_POPULATION, type Kingdom, type Realm, type Settlement } from "../realm/types.js";
import { bornCulture, cultureYear } from "./culture.js";
import { leagueOf, leagueSeat, leaguesWeek } from "./league.js";
import { unionsYear } from "./union.js";
import { BIRTH_WORDS, kingdomsOf, OFFER_DAYS, standing, type Birth, type KingdomsState, type NewKingdom } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * New kingdoms (N64), the realm's day, run by society/day.ts:
 *
 * 1. **The trigger** (weekly): a free place at the head of its own (no liege, no kingdom) that has held out 60 days with no war on it now,
 *    with a town's people, coin, defenders and a head with renown. At the cap (`config.maxKingdoms`) it stays a free city.
 * 2. **Founding:** a kingdom with the place as its capital, its head crowned, a crown faction (the band that won it, and the heads of the
 *    places under it), the places under it joining, opinions of the old kingdom starting hostile (and the old kingdom's of it worse).
 * 3. **Laws from its birth:** a liberation kingdom keeps no slaves and shelters runaways; a rising of common folk or rebels who won frees
 *    serfs; a lord's breakaway keeps the old laws. Every other law is kept from the old kingdom, unless the new laws forbid it.
 * 4. **Recognition:** within a few weeks each other kingdom answers: the old liege goes to war to take it back unless worn out; others who
 *    dislike the old liege, or trade with the place, recognise it (a pact of non-aggression); the rest ignore it.
 * 5. **Endings:** a new kingdom whose places are all taken in war has fallen; one at long peace and on warm terms with its old crown
 *    merges back into it. (Splitting again is the ordinary breakaway, N13/N56.)
 */

/** Days a free place must have held out. */
export const HELD_OUT = knob("kingdoms.held_out", 60, [0, 240], "New kingdoms (N64), the realm's day, run by society/day.ts: 1. **The trigger** (weekly): a free place at the head of its own (no liege, no kingdom) that has held out 60 days with no war on it now, with a town's people, coin, defenders...", { int: true });
/** What it needs: people (a town's), coin, defenders (in defence), and a head with this much renown. */
export const NEEDS = { population: KIND_POPULATION.town, treasury: 1000, defenders: 60, renown: 30 };
/** An old liege this weary of war lets it go. */
export const WEARY = knob("kingdoms.weary", 60, [0, 240], "An old liege this weary of war lets it go.", { int: true });
/** Years of peace and the opinion both ways for a merger back. */
export const MERGE = { years: 2, opinion: 50 };

const EXTRA_COLORS = ["#5f8f8a", "#a04a3f", "#6b6b9a", "#9a8a5a", "#4f7f4f", "#8a4f6f"];

export function newKingdomsDay(realm: Realm, day: number): void {
  const st = kingdomsOf(realm);
  if (day % 7 === 0) leaguesWeek(realm, day);
  if (day % config.daysPerYear === 0) {
    cultureYear(realm, day);
    unionsYear(realm, day);
  }
  if (day % 7 === 0) for (const s of candidates(realm, day, { player: true })) {
    // A place where the player's band sits: the crown is the player's to take (they're asked; the head is crowned if they decline).
    const band = playerBandAt(realm, s.id);
    if (band) {
      const o = (st.offers ??= {})[s.id];
      if (!o) {
        st.offers[s.id] = { day, faction: band };
        realmNews(realm, day, s.id, "politics", `${s.name} has held out long enough to be a kingdom, and its people look to the band that holds it for a crown.`, 6, [s.name]);
        continue;
      }
      if (o.declined === undefined && day - o.day < OFFER_DAYS()) continue;
    }
    if (!qualifies(realm, s, day)) continue;
    if (standing(realm) >= config.maxKingdoms) {
      if (st.waiting[s.id] === undefined) {
        st.waiting[s.id] = day;
        realmNews(realm, day, s.id, "politics", `${s.name} governs itself as a free city: there is no room in the world for another crown.`, 5, [s.name]);
      }
      continue;
    }
    foundKingdom(realm, s, day);
  }
  for (const nk of st.born) {
    if (nk.ended) continue;
    for (const a of nk.answers) if (!a.did && day >= a.due) answer(realm, nk, a, day);
    endings(realm, st, nk, day);
  }
}

/** Free places that meet every rule today, best first. `player`: also those that meet them but the head's renown, where the player's band sits. */
export function candidates(realm: Realm, day: number, o: { player?: boolean } = {}): Settlement[] {
  const out: Settlement[] = [];
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!qualifies(realm, s, day) && !(o.player && playerBandAt(realm, s.id) && qualifies(realm, s, day, { anyHead: true }))) continue;
    out.push(s);
  }
  return out;
}

/** The player's band (N57) seated at a place, if any, still standing. */
export function playerBandAt(realm: Realm, site: string): string | null {
  const all = (realm.society?.playerFactions ?? {}) as Record<string, { id: string; seat: string }>;
  const hit = Object.values(all)
    .filter((b) => b.seat === site && realm.factions[b.id] && realm.factions[b.id]!.dissolved === undefined)
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  return hit?.id ?? null;
}

/** `anyHead`: the head need not have the renown (the player's own renown is weighed when they take the crown). */
export function qualifies(realm: Realm, s: Settlement, day: number, o: { anyHead?: boolean } = {}): boolean {
  if (s.kingdom !== null || s.liege !== null || s.freeSince === undefined || day - s.freeSince < HELD_OUT()) return false;
  if (s.abandoned || s.way || s.fallen || s.species || s.nomadic) return false;
  if (warOf(realm, `s:${s.id}`)) return false;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  if (!lead?.alive || (lead.renown < NEEDS.renown && !o.anyHead)) return false;
  // A league of free places (kingdoms/league.ts) rises through its strongest place, and its defenders all count.
  const lg = leagueOf(realm, s.id);
  if (lg && leagueSeat(realm, lg)?.id !== s.id) return false;
  const under = cluster(realm, s);
  if (under.reduce((n, x) => n + x.population, 0) < NEEDS.population) return false;
  if (under.reduce((n, x) => n + x.treasury, 0) < NEEDS.treasury) return false;
  const guards = lg ? under.filter((x) => lg.members.includes(x.id)) : [s];
  return guards.reduce((n, x) => n + settlementSide(realm, x).strength, 0) >= NEEDS.defenders;
}

/** The place, the free places of its league, and the free places under any of them (those that broke away with them). */
function cluster(realm: Realm, s: Settlement): Settlement[] {
  const out = [s];
  const lg = leagueOf(realm, s.id);
  if (lg) for (const m of lg.members) { const x = realm.settlements[m]; if (x && x !== s && x.kingdom === null && x.liege === null && !x.abandoned) out.push(x); }
  for (let i = 0; i < out.length; i++) for (const x of Object.values(realm.settlements)) if (x.liege === out[i]!.id && x.kingdom === null && !x.abandoned && !out.includes(x)) out.push(x);
  return out.sort((a, b) => (a === s ? -1 : b === s ? 1 : a.id < b.id ? -1 : 1));
}

/** The kingdom a free place broke from (the one that holds it a grudge). */
function oldCrownOf(realm: Realm, s: Settlement): Kingdom | undefined {
  return Object.values(realm.kingdoms)
    .filter((k) => k.opinion[`free:${s.id}`] !== undefined)
    .sort((a, b) => (a.opinion[`free:${s.id}`] ?? 0) - (b.opinion[`free:${s.id}`] ?? 0) || (a.id < b.id ? -1 : 1))[0];
}

/** A free place becomes a kingdom. Exported for tests and for the player's own (not built: N64 step 6). */
export function foundKingdom(realm: Realm, seat: Settlement, day: number, o: { player?: string } = {}): Kingdom {
  const st = kingdomsOf(realm);
  const old = oldCrownOf(realm, seat);
  const how: Birth = st.births[seat.id] ?? "breakaway";
  const lead = realm.figures[seat.leader!]!;
  const rng = seededRng(Math.floor(unitFor(realm.seed, "new-kingdom", seat.id, day) * 2 ** 31));
  const name = kingdomName(rng, new Set(Object.values(realm.kingdoms).map((k) => k.name)));
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `kingdom_${seat.id}`;
  while (realm.kingdoms[id]) id = `${id}_${seat.id}`;
  const used = new Set(Object.values(realm.kingdoms).map((k) => k.color));
  const color = [...COLORS, ...EXTRA_COLORS].find((c) => !used.has(c)) ?? EXTRA_COLORS[Object.keys(realm.kingdoms).length % EXTRA_COLORS.length]!;
  const laws = { slavery: old?.laws.slavery ?? false, serfdom: old?.laws.serfdom ?? false };
  if (how === "liberation") laws.slavery = false;
  if (how === "revolt" || how === "rebels" || how === "liberation") laws.serfdom = false;
  const k: Kingdom = { id, name, capital: seat.id, crown: `crown_${id}`, ruler: lead.id, color, opinion: {}, weariness: 0, laws, founded: { day, from: old?.id ?? "none", how }, ...(old?.culture ? { culture: old.culture } : {}) };
  realm.kingdoms[id] = k;
  const places = cluster(realm, seat);
  const lg = leagueOf(realm, seat.id);
  if (lg) lg.ended = { day, how: "kingdom", kingdom: id };
  for (const x of places) {
    x.kingdom = id;
    x.freeSince = undefined;
    if (x !== seat && x.liege === null) x.liege = seat.id;
    for (const o of Object.values(realm.kingdoms)) delete o.opinion[`free:${x.id}`];
  }
  // How the realm feels about it: the old crown hates it, it hates the old crown back; the old crown's enemies warm to it.
  for (const o of Object.values(realm.kingdoms)) {
    if (o.id === id || o.fallen) continue;
    if (o.id === old?.id) {
      k.opinion[o.id] = -60;
      o.opinion[id] = -80;
    } else {
      const ofOld = old ? (o.opinion[old.id] ?? 0) : 0;
      o.opinion[id] = Math.max(-100, Math.min(100, Math.round(-ofOld / 2)));
      k.opinion[o.id] = Math.max(-100, Math.min(100, Math.round(-ofOld / 2)));
    }
  }
  // The crown: its ruler, the band that won the place (if any), and the heads of the places under it.
  lead.role = "ruler";
  lead.superior = null;
  addRenown(lead, 15);
  addDeed(lead, o.player ? `was made steward of ${name} for ${o.player}` : `was crowned the first ruler of ${name}`);
  const band = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "rebels" && f.seat === seat.id && (f.leader === lead.id || f.members.includes(lead.id)));
  const members = [...new Set([lead.id, ...(band?.members ?? []), ...places.slice(1).map((x) => x.leader).filter((x): x is string => !!x)])].map((m) => realm.figures[m]).filter((f) => f?.alive);
  for (const f of members) if (f!.faction && f!.faction !== k.crown) leave(realm, f!);
  if (band) band.dissolved = day;
  addFaction(realm, { id: k.crown, name: factionName(rng, "crown", { place: seat.name, kingdom: name }, new Set(Object.values(realm.factions).map((f) => f.name))), kind: "crown", creed: `the rule of ${name}`, leader: lead.id, members: members.map((f) => f!.id), seat: seat.id, branches: [seat.id], wealth: 0, founded: day, kingdom: id, stances: {} });
  for (const f of members) {
    f!.faction = k.crown;
    if (f!.id !== lead.id) f!.superior = lead.id;
  }
  transfer(realm, `s:${seat.id}`, `f:${k.crown}`, Math.floor(seat.treasury * 0.2), `the crown of ${name}`, undefined, day);
  writeLaws(realm, k, old, how, day);
  bornCulture(realm, k, old, day);
  delete st.births[seat.id];
  delete st.waiting[seat.id];
  if (st.offers) delete st.offers[seat.id];
  if (o.player) st.player = { k: id, day, steward: lead.id, decrees: 0 };
  // Every other kingdom answers within a few weeks.
  const nk: NewKingdom = {
    id,
    seat: seat.id,
    from: old?.id ?? null,
    how,
    day,
    answers: Object.values(realm.kingdoms)
      .filter((o) => o.id !== id && !o.fallen)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((o) => ({ k: o.id, due: day + 7 + Math.floor(unitFor(realm.seed, "answer", id, o.id) * 14) })),
  };
  st.born.push(nk);
  tally(realm, "kingdoms_founded");
  if (o.player) realmNews(realm, day, seat.id, "politics", `${seat.name} has held out ${old ? `against ${old.name} ` : ""}and is a kingdom now: ${o.player} takes the crown of ${name}, with ${lead.name} to hold the seat as steward${places.length > 1 ? `, and ${places.slice(1).map((x) => x.name).join(" and ")} with it` : ""}. It was born of ${BIRTH_WORDS[how]}.`, 9, [seat.name, name, o.player, lead.name, ...(old ? [old.name] : [])]);
  else realmNews(realm, day, seat.id, "politics", `${seat.name} has held out ${old ? `against ${old.name} ` : ""}and is a kingdom now: ${lead.name} is crowned the first ruler of ${name}${places.length > 1 ? `, and ${places.slice(1).map((x) => x.name).join(" and ")} with it` : ""}. It was born of ${BIRTH_WORDS[how]}.`, 9, [seat.name, name, lead.name, ...(old ? [old.name] : [])]);
  return k;
}

/** Its laws: kept from the old crown, then changed by its birth; one the new laws forbid is chosen again by the new ruler. */
function writeLaws(realm: Realm, k: Kingdom, old: Kingdom | undefined, how: Birth, day: number): void {
  const policy: NonNullable<Kingdom["policy"]> = {};
  const lean = rulerLean(realm, k);
  for (const key of policyKeysOf(realm, k)) {
    if (TEMPORARY_KEYS.has(key)) continue;
    const def = policyDef(key);
    if (!def) continue;
    let value = old && !key.startsWith("runaways:") ? policyOf(realm, old.id, key, day) : pickValue(realm, k, key, lean, "born");
    let why = old && !key.startsWith("runaways:") ? `kept from ${old.name}` : "the first ruler's choice";
    if (def.score(value, lean, k) < -1) {
      value = pickValue(realm, k, key, lean, "born");
      why = `the old law has no place in ${k.name}`;
    }
    policy[key] = { value, since: day, why };
  }
  if (how === "liberation" && old) policy[`runaways:${old.id}`] = { value: "shelter", since: day, why: "it was founded by slaves who freed themselves" };
  k.policy = policy;
  k.policyRuler = k.ruler ?? undefined;
}

/** A kingdom's answer to a new one. */
function answer(realm: Realm, nk: NewKingdom, a: NewKingdom["answers"][number], day: number): void {
  const o = realm.kingdoms[a.k];
  const k = realm.kingdoms[nk.id]!;
  const seat = realm.settlements[nk.seat];
  if (!o || o.fallen || !seat) return void ((a.did = "ignored"), (a.day = day));
  if (o.id === nk.from) {
    // The old crown wants it back, unless worn out by war. Busy with another war, it waits (up to two months).
    if (o.weariness >= WEARY()) return settle(realm, a, "ignored", day, `${o.name} is too weary of war to fight for ${seat.name}, and lets ${k.name} be.`, seat.id);
    if (warOf(realm, `k:${o.id}`) || warOf(realm, `k:${nk.id}`)) {
      if (day - nk.day < 60) a.due = day + 7;
      else settle(realm, a, "ignored", day, `${o.name} has had no army to spare for ${seat.name}, and ${k.name} stands.`, seat.id);
      return;
    }
    declareWar(realm, [`k:${o.id}`], [`k:${nk.id}`], day, `${o.name} means to take back ${seat.name}`);
    a.did = "attacked";
    a.day = day;
    return;
  }
  // Others: a covetous ruler much stronger may attack; an enemy of the old crown, or a neighbour who trades with it, recognises it.
  const ruler = o.ruler ? realm.figures[o.ruler] : undefined;
  const mine = armyOf(realm, `k:${o.id}`, day).strength;
  const theirs = armyOf(realm, `k:${nk.id}`, day).strength;
  if (ruler?.alive && ruler.ambition > 0.85 && mine > theirs * 3 && (o.opinion[nk.id] ?? 0) <= -20 && !warOf(realm, `k:${o.id}`) && !warOf(realm, `k:${nk.id}`)) {
    declareWar(realm, [`k:${o.id}`], [`k:${nk.id}`], day, `${o.name} covets ${seat.name}`);
    a.did = "attacked";
    a.day = day;
    return;
  }
  const trades = Object.values(realm.settlements).some((x) => x.kingdom === o.id && x.roads.some((r) => realm.settlements[r]?.kingdom === nk.id));
  const ofOld = nk.from ? (o.opinion[nk.from] ?? 0) : 0;
  if (ofOld <= -10 || (trades && ofOld < 40)) {
    sign(realm, "non_aggression", `k:${o.id}`, `k:${nk.id}`, day, config.daysPerYear * 2, `${o.name} recognises ${k.name}`);
    if (trades) sign(realm, "trade", `k:${o.id}`, `k:${nk.id}`, day, config.daysPerYear, "trade across the new border");
    shiftOpinion(realm, o.id, nk.id, 15);
    shiftOpinion(realm, nk.id, o.id, 15);
    a.did = "recognised";
    a.day = day;
    tally(realm, "kingdoms_recognised");
    return;
  }
  settle(realm, a, "ignored", day, `${o.name} does not recognise ${k.name}, and sends no word to ${seat.name}.`, seat.id);
}

function settle(realm: Realm, a: NewKingdom["answers"][number], did: "ignored", day: number, text: string, at: string): void {
  a.did = did;
  a.day = day;
  realmNews(realm, day, at, "politics", text, 4, []);
}

/** Fallen (every place taken) or merged back (long peace and warm terms). Its capital moves if only the capital was taken. */
function endings(realm: Realm, st: KingdomsState, nk: NewKingdom, day: number): void {
  const k = realm.kingdoms[nk.id];
  if (!k || k.fallen) return;
  const places = Object.values(realm.settlements).filter((x) => x.kingdom === k.id && !x.abandoned);
  if (places.length === 0) {
    const by = realm.settlements[nk.seat]?.kingdom ?? "none";
    end(realm, nk, k, day, "conquered", by, `${k.name} is no more: ${realm.settlements[nk.seat]?.name ?? "its capital"} has fallen to ${realm.kingdoms[by]?.name ?? "its enemies"}.`);
    return;
  }
  if (!places.some((x) => x.id === k.capital)) {
    const next = [...places].sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0]!;
    k.capital = next.id;
    realmNews(realm, day, next.id, "politics", `${k.name}'s court has fled to ${next.name}, its new capital.`, 6, [k.name, next.name]);
  }
  const old = nk.from ? realm.kingdoms[nk.from] : undefined;
  if (!old || old.fallen || day % 7 !== 0 || day - nk.day < MERGE.years * config.daysPerYear) return;
  if (warOf(realm, `k:${k.id}`) || (k.opinion[old.id] ?? 0) < MERGE.opinion || (old.opinion[k.id] ?? 0) < MERGE.opinion) return;
  const capital = realm.settlements[old.capital];
  for (const x of places) x.kingdom = old.id;
  const seat = realm.settlements[k.capital]!;
  seat.liege = capital?.id ?? null;
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  if (ruler) {
    ruler.role = "lord";
    ruler.superior = old.ruler;
  }
  end(realm, nk, k, day, "merged", old.id, `${k.name} has rejoined ${old.name} by treaty: ${seat.name} answers to ${capital?.name ?? old.name} again.`);
  void st;
}

function end(realm: Realm, nk: NewKingdom, k: Kingdom, day: number, how: "conquered" | "merged", by: string, text: string): void {
  k.fallen = true;
  nk.ended = { day, how, by };
  const crown = realm.factions[k.crown];
  if (crown && !crown.dissolved) crown.dissolved = day;
  tally(realm, how === "conquered" ? "kingdoms_conquered" : "kingdoms_merged");
  realmNews(realm, day, nk.seat, "politics", text, 9, [k.name]);
}
