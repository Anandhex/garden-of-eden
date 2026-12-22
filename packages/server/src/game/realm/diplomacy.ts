import { config } from "../../config.js";
import { heldToday, livePlace } from "../live/model.js";
import { newId } from "./ids.js";
import { noteBirth } from "../kingdoms/model.js";
import { soldierOrders } from "../war/armies.js";
import { attackerReady, sideMod, starvedOut } from "../war/campaign.js";
import { hiredMagesFor } from "../magic/model.js";
import { broken } from "../../balance/break.js";
import { sink, transfer } from "./ledger.js";
import type { Rng } from "../dice.js";
import { dailyChance } from "../weather.js";
import { addDeed, addRenown, titled } from "./figures.js";
import { distance, neighbours } from "./generate.js";
import { realmNews, tally } from "./log.js";
import { casualty, fight, gangSide, settlementSide, type Side } from "./military.js";
import type { Kingdom, Party, Realm, RealmFaction, Settlement, Treaty, TreatyKind, War } from "./types.js";
import { noteCapture, restingOpinion, TIE_SOURCES, tiesSeason } from "./ties.js";
import { causeOpen, causeRolls, crownsDay, peaceAims, warCauses, type WarAim } from "./crowns.js";
import { sendArrival } from "./arrivals.js";
import { install } from "./politics.js";
import { warVote } from "../rule/council.js";
import { aimOfCreed, seize } from "../rule/change.js";
import { brokeOath } from "../office/epithets.js";
import { memberCount } from "../office/members.js";
import { callerOf, captainOf, conquered, factionOfParty, sackedSurrendered, ventureOutcome } from "../office/ventures.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Treaties, raids and wars (N13.5), in code.
 *
 * Treaties bind any two parties: a kingdom, a settlement, a faction or a person
 * ("k:", "s:", "f:", "p:"). Non-aggression and mutual defence stop raids and wars
 * between them; mutual defence brings an ally's men to a fight; trade makes both
 * richer (game/realm/economy.ts); tribute moves coin every tax day; service binds
 * a person to fight for a kingdom for a wage. Breaking one costs the breaker's
 * renown and the other side's goodwill.
 *
 * Raids: a hungry, poor or greedy settlement (or a gang) raids a weaker neighbour
 * it has no treaty with, for food and coin. Wars: kingdoms that hate each other
 * fight battles every few days at the border until one side wins or both are
 * worn out; rebels and places that broke away fight their crown.
 */

/** Days between battles in a war. */
export const BATTLE_EVERY = knob("realm.battle_every", 3, [0, 12], "Treaties, raids and wars (N13.5), in code. Treaties bind any two parties: a kingdom, a settlement, a faction or a person (\"k:\", \"s:\", \"f:\", \"p:\"). Non-aggression and mutual defence stop raids and wars between them; mutual defence brings...", { int: true });
/** Score at which a war is won. */
export const WAR_WON = knob("realm.war_won", 70, [0, 280], "Score at which a war is won.", { int: true });
/** Score at which the attackers take the settlement they're fighting over. */
export const CAPTURE_SCORE = knob("realm.capture_score", 35, [0, 140], "Score at which the attackers take the settlement they're fighting over.", { int: true });
/** Daily chance a kingdom that hates a weaker neighbour declares war. */
export const WAR_CHANCE = knob("realm.war_chance", 0.026, [0, 1], "Daily chance a kingdom that hates a weaker neighbour declares war.");
/** Daily chance a crown moves against rebels or a place that broke away. */
export const REBEL_WAR_CHANCE = knob("realm.rebel_war_chance", 0.05, [0, 1], "Daily chance a crown moves against rebels or a place that broke away.");
/**
 * Yearly chance a hard-pressed settlement raids a neighbour, and a gang goes raiding. Raids kill townsfolk, so how many a
 * year a place suffers is stated over the year (wars stay a daily story: a war is told in days, not in years).
 */
export const RAID_YEARLY = knob("realm.raid_yearly", 0.39, [0, 1], "Yearly chance a hard-pressed settlement raids a neighbour, and a gang goes raiding. Raids kill townsfolk, so how many a year a place suffers is stated over the year (wars stay a daily story: a war is told in days, not in years).");
export const GANG_RAID_YEARLY = knob("realm.gang_raid_yearly", 0.72, [0, 1], "GANG_RAID_YEARLY in game/realm/diplomacy.ts");

/** The parties a settlement counts as: itself, its kingdom, and its liege chain. */
/**
 * Has a crown rested a year since its last war? It marches on its own rebels, breakaways and lost towns, or answers a call for help, only
 * then (ten-year runs, 2026-12-17: one crown fought 17 breakaways, 10 retakings and 5 crushings one after another, at most 42 days of peace
 * running in ten years; with half a year's rest another still had at most 40).
 */
export function crownRested(realm: Realm, k: string, day: number): boolean {
  let last = -Infinity;
  for (const w of realm.wars) if (w.end !== undefined && w.end > last && (w.attackers.includes(`k:${k}`) || w.defenders.includes(`k:${k}`))) last = w.end;
  return day - last >= config.daysPerYear;
}

export function partiesOf(realm: Realm, s: Settlement): Party[] {
  const out: Party[] = [`s:${s.id}`];
  if (s.kingdom) out.push(`k:${s.kingdom}`);
  return out;
}

/** Treaties of a kind in force between any party in `a` and any in `b`. */
export function treatiesBetween(realm: Realm, a: Party[], b: Party[], day: number, kinds?: TreatyKind[]): Treaty[] {
  return realm.treaties.filter((t) => !t.broken && t.until >= day && t.since <= day && (!kinds || kinds.includes(t.kind)) && ((a.includes(t.a) && b.includes(t.b)) || (a.includes(t.b) && b.includes(t.a))));
}

/** Are they sworn not to fight? */
export function atPeace(realm: Realm, a: Party[], b: Party[], day: number): boolean {
  return treatiesBetween(realm, a, b, day, ["non_aggression", "mutual_defense", "tribute", "marriage_alliance"]).length > 0;
}

/** A display name for a party. */
export function partyName(realm: Realm, p: Party): string {
  const [kind, id] = [p[0], p.slice(2)];
  if (kind === "k") return realm.kingdoms[id]?.name ?? id;
  if (kind === "s") return realm.settlements[id]?.name ?? id;
  if (kind === "f") return realm.factions[id]?.name ?? id;
  const f = realm.figures[id];
  return f ? titled(f) : id;
}

/** Sign a treaty. Returns it (or the one already in force). */
export function sign(realm: Realm, kind: TreatyKind, a: Party, b: Party, day: number, days: number, why: string, amount?: number): Treaty {
  const existing = treatiesBetween(realm, [a], [b], day, [kind])[0];
  if (existing) {
    existing.until = Math.max(existing.until, day + days);
    return existing;
  }
  const t: Treaty = { id: newId(realm, "t"), kind, a, b, since: day, until: day + days, why, ...(amount !== undefined ? { amount } : {}) };
  realm.treaties.push(t);
  tally(realm, "treaties");
  const words: Record<TreatyKind, string> = { non_aggression: "a pact of non-aggression", mutual_defense: "a pact of mutual defence", trade: "a trade agreement", tribute: "a tribute", service: "an oath of service", revolt_pact: "a pact to put down each other's risings", marriage_alliance: "a marriage alliance" };
  const where = a.startsWith("s:") ? a.slice(2) : b.startsWith("s:") ? b.slice(2) : a.startsWith("k:") ? realm.kingdoms[a.slice(2)]?.capital ?? null : null;
  realmNews(realm, day, where, "treaty", `${cap(partyName(realm, a))} and ${partyName(realm, b)} have sworn ${words[kind]} (${why}).`, kind === "service" ? 4 : 5, [partyName(realm, a), partyName(realm, b)], { why });
  // Old, finished treaties go.
  if (realm.treaties.length > 80) realm.treaties = realm.treaties.filter((x) => x.until >= day - 30 || x === t);
  return t;
}

/** Break a treaty: the breaker loses renown, the other side's goodwill. */
export function breakTreaty(realm: Realm, t: Treaty, by: Party, day: number, why: string): void {
  if (t.broken) return;
  t.broken = { by, day };
  const other = t.a === by ? t.b : t.a;
  if (by.startsWith("k:") && other.startsWith("k:")) shiftOpinion(realm, other.slice(2), by.slice(2), -35);
  const leader = leaderOfParty(realm, by);
  if (leader) {
    addRenown(leader, -10);
    addDeed(leader, `broke faith with ${partyName(realm, other)}`);
    brokeOath(leader);
  }
  tally(realm, "broken");
  realmNews(realm, day, null, "treaty", `${cap(partyName(realm, by))} has broken its ${t.kind.replace("_", "-")} treaty with ${partyName(realm, other)}: ${why}.`, 6, [partyName(realm, by), partyName(realm, other)], { why });
}

function leaderOfParty(realm: Realm, p: Party) {
  const id = p.slice(2);
  const fid = p[0] === "k" ? realm.kingdoms[id]?.ruler : p[0] === "s" ? realm.settlements[id]?.leader : p[0] === "f" ? realm.factions[id]?.leader : id;
  return fid ? realm.figures[fid] : undefined;
}

export function shiftOpinion(realm: Realm, of: string, about: string, delta: number): void {
  const k = realm.kingdoms[of];
  if (!k || of === about) return;
  k.opinion[about] = Math.max(-100, Math.min(100, Math.round((k.opinion[about] ?? 0) + delta)));
}

/** Allies sworn to defend `defender`: their men join (a share of their strength). */
export function alliedHelp(realm: Realm, defender: Settlement, day: number): { strength: number; names: string[] } {
  const mine = partiesOf(realm, defender);
  let strength = 0;
  const names: string[] = [];
  for (const t of realm.treaties.filter((x) => (x.kind === "mutual_defense" || x.kind === "marriage_alliance") && !x.broken && x.until >= day)) {
    const other = mine.includes(t.a) ? t.b : mine.includes(t.b) ? t.a : null;
    if (!other) continue;
    const s = other.startsWith("s:") ? realm.settlements[other.slice(2)] : other.startsWith("k:") ? realm.settlements[realm.kingdoms[other.slice(2)]?.capital ?? ""] : undefined;
    if (!s || s.abandoned || s.id === defender.id) continue;
    strength += settlementSide(realm, s, { defending: false }).strength * 0.35;
    names.push(s.name);
  }
  // A liege sends a few men to its own.
  if (defender.liege) {
    const l = realm.settlements[defender.liege];
    if (l) strength += settlementSide(realm, l, { defending: false }).strength * 0.1;
  }
  return { strength, names };
}

/**
 * A raid on `target` by a side. Win: loot (coin and food), damage, fear. Lose:
 * the raiders limp home. Either way the dead are buried and it's news. The raiders are queued for the
 * target's own map (game/realm/arrivals.ts).
 */
export function raid(realm: Realm, attacker: Side, attackerParty: Party, target: Settlement, day: number, rng: Rng, why: string): boolean {
  const defence = settlementSide(realm, target);
  const help = alliedHelp(realm, target, day);
  defence.strength += help.strength;
  const what = `the raid on ${target.name}`;
  const r = fight(realm, attacker, defence, day, rng, what);
  const raidRef = `raid:${day}:${attacker.home?.id ?? attacker.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}>${target.id}`;
  casualty(realm, attacker.home, "raid", r.lost.attackers, `${raidRef}:raiders`, day);
  casualty(realm, target, "raid", r.lost.defenders, raidRef, day);
  target.lastRaided = day;
  tally(realm, "raids");
  sendArrival(realm, target.id, {
    day,
    kind: "raid",
    count: Math.max(2, Math.min(6, Math.round(attacker.men / 4))),
    by: attacker.name,
    who: attacker.fighters.filter((f) => f.alive).map((f) => f.id),
    ...(attacker.home ? { from: attacker.home.id } : {}),
  });
  if (attackerParty.startsWith("s:") && target.kingdom) {
    const ak = realm.settlements[attackerParty.slice(2)]?.kingdom;
    if (ak && ak !== target.kingdom) shiftOpinion(realm, target.kingdom, ak, -15);
  }
  if (r.attackerWon) {
    const want = Math.round(target.treasury * (0.15 + rng() * 0.15));
    target.food = Math.max(0, target.food - 15);
    const to = attacker.home ? `s:${attacker.home.id}` : attackerParty.startsWith("f:") ? attackerParty : null;
    const coin = to ? transfer(realm, `s:${target.id}`, to, want, `the raid on ${target.name}`, undefined, day) : sink(realm, `s:${target.id}`, want, `carried off in the raid on ${target.name}`, undefined, day);
    if (attacker.home) attacker.home.food = Math.min(100, attacker.home.food + 10);
    // A gang that wins may break the place (N26I): the day's step sees whether it falls.
    if (attackerParty.startsWith("f:") && realm.factions[attackerParty.slice(2)]?.kind === "gang") (realm.falls.length < 50 ? realm.falls : []).push({ site: target.id, to: "gang", id: attackerParty.slice(2), day, how: `overrun by ${attacker.name}` });
    // Something burns.
    if (rng() < 0.35) damageBuilding(target, rng);
    realmNews(realm, day, target.id, "raid", `${cap(attacker.name)} raided ${target.name} (${why}) and carried off ${Math.round(coin / 100)} gold${r.dead.length > 0 ? `; ${r.dead.map((f) => f.name).join(" and ")} died` : ""}.`, 7, [attacker.name, target.name, ...r.dead.map((f) => f.name)], { why });
  } else {
    realmNews(realm, day, target.id, "raid", `${cap(target.name)} drove off a raid by ${attacker.name}${help.names.length > 0 ? `, with help from ${help.names.join(" and ")}` : ""}${r.dead.length > 0 ? `; ${r.dead.map((f) => f.name).join(" and ")} died` : ""}.`, 6, [attacker.name, target.name, ...help.names, ...r.dead.map((f) => f.name)], { why });
  }
  // Every venture can fail (N69): the raid's caller and captain, those who went, the gang; and the defenders' head.
  const caller = callerOf(realm, attackerParty);
  const gang = attackerParty.startsWith("f:") ? realm.factions[attackerParty.slice(2)] : undefined;
  const greedy = gang?.kind === "gang" || /wanted their coin|for plunder/.test(why);
  // A place that had given in (paying its tribute) and is sacked anyway (N26I strongholds).
  if (r.attackerWon && gang && target.tribute?.[gang.id] && target.tribute[gang.id]!.refused === undefined) sackedSurrendered(realm, caller, target.name, day);
  ventureOutcome(realm, { kind: "raid", ...(caller ? { leader: caller.id } : {}), ...(captainOf(realm, attackerParty) ? { captain: captainOf(realm, attackerParty)!.id } : {}), ...(gang ? { faction: gang.id } : {}), went: attacker.fighters.map((f) => f.id), won: r.attackerWon, just: why === "unpaid taxes", greedWeak: greedy, routed: r.lost.attackers * 2 > Math.max(1, attacker.men), against: target.name, ...(attacker.home ? { dead: { site: attacker.home.id, causes: [`${raidRef}:raiders`] } } : {}) }, day);
  const holder = target.leader ? realm.figures[target.leader] : undefined;
  if (holder?.alive) ventureOutcome(realm, { kind: "defence", leader: holder.id, ...(captainOf(realm, `s:${target.id}`) ? { captain: captainOf(realm, `s:${target.id}`)!.id } : {}), went: defence.fighters.map((f) => f.id), won: !r.attackerWon, just: true, against: attacker.name, dead: { site: target.id, causes: [raidRef] } }, day);
  return r.attackerWon;
}

/** A building loses a level (the walls first, else any). Returns which, or null. */
export function damageBuilding(s: Settlement, rng: Rng): string | null {
  const built = Object.entries(s.buildings).filter(([, l]) => (l ?? 0) > 0);
  if (built.length === 0) return null;
  const [b] = built.find(([b]) => b === "walls") ?? built[Math.floor(rng() * built.length)]!;
  s.buildings[b as keyof Settlement["buildings"]] = (s.buildings[b as keyof Settlement["buildings"]] ?? 1) - 1;
  return b;
}

/** The best target for a raid from `from`: a weaker, richer neighbour it has no treaty with. */
export function raidTarget(realm: Realm, from: Party[], near: string, attack: number, day: number): Settlement | null {
  const options = [realm.settlements[near]!, ...neighbours(realm, near)].filter((s) => s && !s.abandoned && !from.includes(`s:${s.id}`));
  const ok = options.filter((s) => !atPeace(realm, from, partiesOf(realm, s), day) && settlementSide(realm, s).strength + alliedHelp(realm, s, day).strength < attack * 0.9);
  ok.sort((a, b) => b.treasury + b.food * 10 - (a.treasury + a.food * 10));
  return ok[0] ?? null;
}

/** One day of raids: hungry or greedy settlements and gangs look for easy pickings. */
export function raidsDay(realm: Realm, day: number, rng: Rng): void {
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned || s.kind === "capital" || s.population < 20) continue;
    const lead = s.leader ? realm.figures[s.leader] : undefined;
    const pressed = s.food < 25 || s.prosperity < 30 || (lead !== undefined && lead.greed > 0.8 && lead.bravery > 0.5);
    if (!pressed || rng() >= dailyChance(RAID_YEARLY())) continue;
    const side = settlementSide(realm, s, { defending: false });
    const target = raidTarget(realm, partiesOf(realm, s), s.id, side.strength, day);
    if (!target) continue;
    raid(realm, side, `s:${s.id}`, target, day, rng, s.food < 25 ? "they were starving" : lead && lead.greed > 0.8 ? `${lead.name} wanted their coin` : "hard times");
  }
  for (const g of Object.values(realm.factions)) {
    if (g.dissolved || g.kind !== "gang" || !g.seat || rng() >= dailyChance(GANG_RAID_YEARLY())) continue;
    const side = gangSide(realm, g.id);
    // A band needs its minimum to raid (N69): three.
    if (side.fighters.length === 0 || memberCount(realm, g) < 3) continue;
    const target = raidTarget(realm, [`f:${g.id}`], g.seat, side.strength, day);
    if (target) raid(realm, side, `f:${g.id}`, target, day, rng, "for plunder");
  }
}

/** Every tax day: tributes paid, servants' wages paid. */
export function payTreaties(realm: Realm, day: number): void {
  for (const t of realm.treaties) {
    if (t.broken || t.until < day || !t.amount) continue;
    const from = t.kind === "tribute" ? t.a : t.b;
    const to = t.kind === "tribute" ? t.b : t.a;
    const paid = transfer(realm, purseOf(realm, from), purseOf(realm, to), t.amount, t.kind, undefined, day);
    if (paid < t.amount && t.kind === "tribute") breakTreaty(realm, t, from, day, "it couldn't pay");
  }
}

/** The ledger holder for a party: a kingdom pays from its capital's treasury. */
function purseOf(realm: Realm, p: Party): string {
  return p[0] === "k" ? `s:${realm.kingdoms[p.slice(2)]?.capital ?? ""}` : p;
}

// ---- Wars ----

/** Wars going on now. */
export const ongoing = (realm: Realm) => realm.wars.filter((w) => w.end === undefined);

/** Is a party in a war now, and on which side? */
export function warOf(realm: Realm, p: Party): { war: War; side: "attackers" | "defenders" } | null {
  for (const w of ongoing(realm)) {
    if (w.attackers.includes(p)) return { war: w, side: "attackers" };
    if (w.defenders.includes(p)) return { war: w, side: "defenders" };
  }
  return null;
}

/** A kingdom's (or rebel faction's, or free settlement's) army. */
export function armyOf(realm: Realm, p: Party, day: number): Side & { seats: Settlement[] } {
  const id = p.slice(2);
  let seats: Settlement[] = [];
  let base: Side;
  if (p[0] === "k") {
    seats = Object.values(realm.settlements).filter((s) => s.kingdom === id && !s.abandoned);
    const sides = seats.map((s) => settlementSide(realm, s, { defending: false }));
    base = { name: realm.kingdoms[id]?.name ?? id, strength: sides.reduce((a, s) => a + s.strength, 0) * 0.3, fighters: sides.flatMap((s) => s.fighters), men: Math.round(sides.reduce((a, s) => a + s.men, 0) * 0.3), home: realm.settlements[realm.kingdoms[id]?.capital ?? ""] ?? null, species: "human", rank: "F" };
  } else if (p[0] === "f") {
    base = gangSide(realm, id);
    const seat = realm.factions[id]?.seat;
    if (seat && realm.settlements[seat]) seats = [realm.settlements[seat]!];
  } else {
    const s = realm.settlements[id]!;
    seats = [s];
    base = settlementSide(realm, s, { defending: false });
  }
  // Those sworn to serve it come too.
  for (const t of realm.treaties.filter((x) => x.kind === "service" && !x.broken && x.until >= day && x.b === p)) {
    const f = realm.figures[t.a.slice(2)];
    if (f?.alive && !base.fighters.includes(f)) {
      base.fighters.push(f);
      base.strength += 6 + 4 * ["G", "F", "E", "D", "C", "B", "A", "S", "SS", "SSS"].indexOf(f.life.tier);
    }
  }
  return { ...base, seats };
}

/** Declare a war. Allies with mutual defence join the defenders. */
export function declareWar(realm: Realm, attackers: Party[], defenders: Party[], day: number, cause: string, aim?: WarAim): War {
  const allies: Party[] = [];
  for (const d of defenders) {
    for (const t of realm.treaties.filter((x) => (x.kind === "mutual_defense" || x.kind === "marriage_alliance") && !x.broken && x.until >= day && (x.a === d || x.b === d))) {
      const ally = t.a === d ? t.b : t.a;
      if (!attackers.includes(ally) && !defenders.includes(ally) && !allies.includes(ally) && ally.startsWith("k:")) allies.push(ally);
    }
    // Breaking a promise not to fight.
    for (const t of treatiesBetween(realm, attackers, [d], day, ["non_aggression", "trade"])) breakTreaty(realm, t, attackers[0]!, day, "it went to war");
  }
  const w: War = { id: newId(realm, "w"), attackers, defenders: [...defenders, ...allies], cause, start: day, score: 0, battles: [], ...(aim ? { aim } : {}) };
  realm.wars.push(w);
  tally(realm, "wars");
  const capitalOf = (p: Party) => (p[0] === "k" ? realm.kingdoms[p.slice(2)]?.capital ?? null : p[0] === "s" ? p.slice(2) : (realm.factions[p.slice(2)]?.seat ?? null));
  realmNews(realm, day, capitalOf(defenders[0]!), "war", `War! ${cap(attackers.map((p) => partyName(realm, p)).join(" and "))} has gone to war with ${defenders.map((p) => partyName(realm, p)).join(" and ")} (${cause})${allies.length > 0 ? `; ${allies.map((p) => partyName(realm, p)).join(" and ")} stand${allies.length === 1 ? "s" : ""} with them` : ""}.`, 9, [...attackers, ...defenders, ...allies].map((p) => partyName(realm, p)), { why: cause });
  return w;
}

/** Where the fighting is: the defenders' settlement nearest the attackers. */
export function front(realm: Realm, w: War, day: number): Settlement | null {
  // A war for a town fights at that town while the defenders hold it (N78).
  const aimed = w.aim?.kind === "border" && w.aim.town ? realm.settlements[w.aim.town] : undefined;
  if (aimed && aimed.kingdom && w.defenders.includes(`k:${aimed.kingdom}`) && !aimed.abandoned) return aimed;
  const att = armyOf(realm, w.attackers[0]!, day).seats;
  const def = w.defenders.flatMap((p) => armyOf(realm, p, day).seats);
  let best: { s: Settlement; d: number } | null = null;
  for (const d of def) for (const a of att) {
    const dd = distance(realm, a.id, d.id);
    if (!best || dd < best.d) best = { s: d, d: dd };
  }
  return best?.s ?? def[0] ?? null;
}

/**
 * One battle of a war, fought and settled: who won, the dead, the ground taken, and whether the war is over for it. `push`: what the player's
 * part was worth to the attackers; `saved`: whom they carried out of it (N110).
 */
export function battleDay(realm: Realm, w: War, day: number, rng: Rng, o: { push?: number; saved?: number } = {}): void {
  const at = front(realm, w, day);
  const attack = armyOf(realm, w.attackers[0]!, day);
  for (const extra of w.attackers.slice(1)) attack.strength += armyOf(realm, extra, day).strength * 0.5;
  if (!at || attack.strength <= 0) {
    endWar(realm, w, day, "defenders", "the attackers had no one left to fight");
    return;
  }
  attack.strength *= sideMod(realm, w, "attackers") * (1 + (o.push ?? 0));
  const defence = settlementSide(realm, at);
  for (const d of w.defenders) defence.strength += armyOf(realm, d, day).strength * (d === w.defenders[0] ? 0.4 : 0.25) * sideMod(realm, w, "defenders");
  // Guild mages each crown has hired for this war (N51 hiring).
  attack.hiredMages = hiredMagesFor(realm, w.attackers[0]!, day);
  defence.hiredMages = w.defenders.reduce((n, p) => n + hiredMagesFor(realm, p, day), 0);
  const r = fight(realm, attack, defence, day, rng, `the battle of ${at.name}`);
  // Those the player got clear in time live.
  for (const side of ["defenders", "attackers"] as const) for (let k = o.saved ?? 0; k > 0 && r.lost[side] > 0; k -= 2) r.lost[side]--;
  casualty(realm, attack.home, "battle", r.lost.attackers, `battle:${day}:${at.id}:attackers`, day, undefined, { war: w.id, side: "attackers" });
  casualty(realm, at, "battle", r.lost.defenders, `battle:${day}:${at.id}`, day, undefined, { war: w.id, side: "defenders" });
  // The levies of each side's other places fall too (N55): a share of its dead come from wherever its soldiers were raised.
  for (const [side, lost] of [["attackers", r.lost.attackers], ["defenders", r.lost.defenders]] as const) for (const o of soldierOrders(realm, w, side, lost, day, at.id)) casualty(realm, realm.settlements[o.site] ?? null, "battle", o.n, `battle:${day}:${at.id}:${side}:${o.site}`, day, undefined, { war: w.id, side });
  at.lastRaided = day;
  // A battle lost at the walls leaves its mark.
  if (r.attackerWon && rng() < 0.5) damageBuilding(at, rng);
  w.score = Math.max(-100, Math.min(100, w.score + (r.attackerWon ? 18 : -18)));
  w.battles.push({ day, at: at.id, winner: r.attackerWon ? "attackers" : "defenders", losses: r.lost.attackers + r.lost.defenders, text: `${r.attackerWon ? attack.name : at.name} won at ${at.name}` });
  tally(realm, "battles");
  if (!broken("no-war-fatigue")) for (const p of [...w.attackers, ...w.defenders]) if (p.startsWith("k:")) realm.kingdoms[p.slice(2)]!.weariness = Math.min(100, realm.kingdoms[p.slice(2)]!.weariness + 6);
  sendArrival(realm, at.id, { day, kind: "war_levy", count: r.lost.defenders, by: attack.name });
  realmNews(realm, day, at.id, "battle", `The battle of ${at.name}: ${r.attackerWon ? `${attack.name} won` : `${at.name} held`}; ${r.lost.attackers + r.lost.defenders} fell${r.dead.length > 0 ? `, ${r.dead.map((f) => f.name).join(" and ")} among them` : ""}.`, 7, [at.name, attack.name, ...r.dead.map((f) => f.name)]);
  // Taken: it changes hands.
  if (r.attackerWon && w.score >= CAPTURE_SCORE() && at.kind !== "capital" && w.attackers[0]!.startsWith("k:")) capture(realm, at, w.attackers[0]!.slice(2), day);
  const weary = w.attackers.concat(w.defenders).filter((p) => p.startsWith("k:")).every((p) => realm.kingdoms[p.slice(2)]!.weariness >= 60);
  if (broken("no-peace")) return;
  if (w.score >= WAR_WON()) endWar(realm, w, day, "attackers", "they won the field");
  else if (w.score <= -WAR_WON()) endWar(realm, w, day, "defenders", "they threw the attackers back");
  else if (weary || (day - w.start > 45 && !broken("no-war-fatigue"))) endWar(realm, w, day, Math.abs(w.score) < 20 ? "none" : w.score > 0 ? "attackers" : "defenders", "both sides were worn out");
}

/** One day of every war: battles every few days, captures, and peace. Also declarations. */
export function warsDay(realm: Realm, day: number, rng: Rng): void {
  for (const w of ongoing(realm)) {
    // A besieged place that has eaten its stores gives in (N55 step 2), on whatever day it comes to that.
    const starved = starvedOut(realm, w);
    if (starved && w.attackers[0]!.startsWith("k:") && starved.kind !== "capital" && !broken("no-peace")) {
      w.score = Math.min(100, w.score + 25);
      realmNews(realm, day, starved.id, "siege", `${starved.name}, starved, opened its gates to ${realm.kingdoms[w.attackers[0]!.slice(2)]?.name ?? "the besiegers"}.`, 8, [starved.name], { why: "its stores ran out under the siege" });
      capture(realm, starved, w.attackers[0]!.slice(2), day);
      if (w.score >= WAR_WON()) endWar(realm, w, day, "attackers", "they starved out the enemy's walls");
      continue;
    }
    if ((day - w.start) % BATTLE_EVERY() !== 0 || day === w.start) continue;
    // The attackers' army must reach the field first (N55 step 2).
    if (!attackerReady(realm, w)) {
      // An army that never reaches the field (it can't march there, or was never raised) doesn't keep a war going for ever: past the
      // point where a fought war wears out, it is given up (N22's war-not-permanent; an orc crown's war on the elves ran for years).
      if (day - w.start > 45 && !broken("no-peace") && !broken("no-war-fatigue")) endWar(realm, w, day, "none", "the attackers never came to the field");
      continue;
    }
    const at = front(realm, w, day);
    // Where the player is, it is fought at its hour, in front of them (N110, live/battle.ts).
    if (at && heldToday(realm, at.id, day)) {
      livePlace(realm, at.id).battle ??= { war: w.id, at: Math.floor((10 + rng() * 5) * 60), state: "waiting", attackers: [], defenders: [], push: 0, stood: 0, carried: 0 };
      continue;
    }
    battleDay(realm, w, day, rng);
  }
  // Rebels whose leader is gone, or with nobody left, give up.
  for (const w of ongoing(realm)) {
    for (const p of [...w.attackers, ...w.defenders]) {
      const f = p.startsWith("f:") ? realm.factions[p.slice(2)] : undefined;
      if (f && (f.dissolved || f.members.length === 0)) endWar(realm, w, day, w.attackers.includes(p) ? "defenders" : "attackers", `${f.name} was broken`);
    }
  }
  // Kingdoms rest when not fighting; opinions drift back.
  tiesSeason(realm, day);
  crownsDay(realm, day);
  for (const k of Object.values(realm.kingdoms)) {
    if (!warOf(realm, `k:${k.id}`)) k.weariness = Math.max(0, k.weariness - 1.5);
    for (const o of Object.keys(k.opinion)) {
      // N78: opinion drifts toward the standing ties between the crowns (nothing for a place that broke away), at the old speeds. Trade
      // is one of the ties (below): it once pushed 0.4 a day on top, past the 0.2 a day drift down, so trading crowns rose to 100 and stayed
      // there whatever their ties (ties-explain-opinion, 2026-12-17: opinion 100, ties -6).
      const rest = realm.kingdoms[o] && !k.fallen && !realm.kingdoms[o]!.fallen ? restingOpinion(realm, k.id, o, day) : 0;
      const at = k.opinion[o]!;
      // Far from the ties it comes back faster, a fiftieth of the gap a day: a peace, a marriage or a shared foe lifts it at a stroke, and at
      // the old fixed speed a few such strokes held it for most of a decade (2026-12-17: opinion 96 against ties 15 after ten years).
      const gap = Math.abs(rest - at);
      k.opinion[o] = Math.max(-100, Math.min(100, at + (at < rest ? Math.min(Math.max(0.3, gap / 50), rest - at) : at > rest ? -Math.min(Math.max(0.2, gap / 50), at - rest) : 0)));
    }
  }
  declareWars(realm, day, rng);
}

/** Kingdoms that hate each other and feel strong enough go to war; crowns fight rebels and places that broke away. */
function declareWars(realm: Realm, day: number, rng: Rng): void {
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  for (const a of ks) {
    if (warOf(realm, `k:${a.id}`) || a.weariness > 30) continue;
    const ruler = a.ruler ? realm.figures[a.ruler] : undefined;
    // N78 step 3: a claim, a town to take back, a revolution abroad; each with its own chance, the strength check and the council's vote.
    for (const c of warCauses(realm, a, day)) {
      if (!causeOpen(realm, a, c, day) || !causeRolls(realm, a, c, day)) continue;
      const b = realm.kingdoms[c.against]!;
      if (armyOf(realm, `k:${a.id}`, day).strength < armyOf(realm, `k:${b.id}`, day).strength) continue;
      const vote = warVote(realm, a, b, day);
      if (!vote.ok) continue;
      declareWar(realm, [`k:${a.id}`], [`k:${b.id}`], day, `${c.text}${vote.text ? ` (${vote.text})` : ""}`, c.aim);
      return;
    }
    for (const b of ks) {
      if (a === b || warOf(realm, `k:${b.id}`)) continue;
      const hate = (a.opinion[b.id] ?? 0) <= -50;
      const sworn = atPeace(realm, [`k:${a.id}`], [`k:${b.id}`], day);
      const bold = ruler !== undefined && ruler.ambition > 0.8 && ruler.bravery > 0.6;
      if (!hate || (sworn && !(bold && ruler!.loyalty < 0.3))) continue;
      const mine = armyOf(realm, `k:${a.id}`, day).strength;
      const theirs = armyOf(realm, `k:${b.id}`, day).strength;
      if (mine < theirs * (bold ? 0.9 : 1.15) || rng() >= WAR_CHANCE()) continue;
      // A council kingdom (or a crown under a charter, N77) goes to war only if its council votes for it (N75 step 2).
      const vote = warVote(realm, a, b, day);
      if (!vote.ok) continue;
      declareWar(realm, [`k:${a.id}`], [`k:${b.id}`], day, `${a.name} has had enough of ${b.name}${vote.text ? ` (${vote.text})` : ""}`);
      return;
    }
  }
  const rested = (k: string) => crownRested(realm, k, day);
  for (const f of Object.values(realm.factions)) {
    if (f.dissolved || f.kind !== "rebels" || warOf(realm, `f:${f.id}`) || !f.seat) continue;
    const seat = realm.settlements[f.seat];
    const crown = seat?.kingdom ? realm.kingdoms[seat.kingdom] : undefined;
    // A liberation group (N59) fights the slave kingdom it ran from, not the crown that shelters it.
    const against = (realm.society as { liberators?: Record<string, string> } | undefined)?.liberators?.[f.id];
    if (!crown || (against !== undefined && against !== crown.id) || f.members.length < 3 || rng() >= REBEL_WAR_CHANCE()) continue;
    // A crown that failed to crush a band waits two years before it marches on them again, as for a free town (ten-year runs: a crown
    // at war with its own rebels so often it had at most 39 days of peace running in ten years).
    const lastCrush = realm.wars.filter((w) => w.end !== undefined && w.defenders.includes(`f:${f.id}`)).reduce((m, w) => Math.max(m, w.end!), -Infinity);
    if (day - lastCrush < 2 * config.daysPerYear) continue;
    if (!rested(crown.id)) continue;
    declareWar(realm, [`k:${crown.id}`], [`f:${f.id}`], day, `${crown.name} moves to crush ${f.name}`);
  }
  for (const s of Object.values(realm.settlements)) {
    if (s.freeSince === undefined || s.kingdom !== null || warOf(realm, `s:${s.id}`) || s.abandoned) continue;
    const was = Object.values(realm.kingdoms).find((k) => (k.opinion[`free:${s.id}`] ?? 0) < 0);
    if (!was || warOf(realm, `k:${was.id}`) || rng() >= REBEL_WAR_CHANCE()) continue;
    // A crown that fought for the town and failed licks its wounds for two years before it tries again (ten-year runs: one crown went
    // to war for the same free town 21 times).
    const lastTry = realm.wars.filter((w) => w.end !== undefined && w.attackers.includes(`k:${was.id}`) && w.defenders.includes(`s:${s.id}`)).reduce((m, w) => Math.max(m, w.end!), -Infinity);
    if (day - lastTry < 2 * config.daysPerYear) continue;
    if (!rested(was.id)) continue;
    declareWar(realm, [`k:${was.id}`], [`s:${s.id}`], day, `${was.name} wants ${s.name} back`);
  }
}

/** A settlement taken in war: it now answers to the winner's nearest town, city or capital. */
export function capture(realm: Realm, s: Settlement, kingdom: string, day: number): void {
  const from = s.kingdom;
  // Another people's last hold is sacked, not kept: a crown of another people can't rule a dwarf hold or an orc stronghold and its folk,
  // so it takes plunder and goes home, and the people keep their home (N54's peoples-survive; seed 3's ten years: one human crown
  // took all three peoples' only holds, the dwarves' on day 73).
  const people = from ? realm.kingdoms[from] : undefined;
  const winner = realm.kingdoms[kingdom];
  if (people?.species && !people.fallen && winner && winner.species !== people.species && !Object.values(realm.settlements).some((x) => x.kingdom === from && x.id !== s.id && !x.abandoned)) {
    s.prosperity = Math.max(0, s.prosperity - 15);
    transfer(realm, `s:${s.id}`, purseOf(realm, `k:${kingdom}`), s.treasury * 0.3, `the sack of ${s.name}`, undefined, day);
    noteCapture(realm, kingdom, from, day);
    realmNews(realm, day, s.id, "war", `${winner.name} sacked ${s.name} and carried off what it could; ${people.name} holds its home still.`, 8, [s.name, winner.name, people.name], { why: `${winner.name} could not hold another people's home` });
    return;
  }
  const lieges = Object.values(realm.settlements).filter((x) => x.kingdom === kingdom && (x.kind === "town" || x.kind === "city" || x.kind === "capital") && x.id !== s.id);
  lieges.sort((a, b) => distance(realm, a.id, s.id) - distance(realm, b.id, s.id));
  const liege = lieges[0];
  // A kingdom's capital taken: the court goes on from its next town (N75 bounds capital-held and crown-not-headless; a run had a kingdom
  // standing 867 days with its capital the enemy's and no ruler). Its towns and cities stay its own; only the capital's own villages go.
  const lost = from ? realm.kingdoms[from] : undefined;
  const wasCapital = !!lost && !lost.fallen && lost.capital === s.id;
  const moved = [s, ...Object.values(realm.settlements).filter((x) => x.liege === s.id && (!wasCapital || x.kind === "hamlet" || x.kind === "village"))];
  for (const x of moved) x.kingdom = kingdom;
  s.liege = liege?.id ?? null;
  s.freeSince = undefined;
  const lead = s.leader ? realm.figures[s.leader] : undefined;
  if (lead) lead.superior = liege?.leader ?? null;
  // The ruler who took it is a conqueror (N69).
  conquered(realm, callerOf(realm, `k:${kingdom}`), s.name, day);
  tally(realm, "captured");
  noteCapture(realm, kingdom, from, day, s.id);
  realmNews(realm, day, s.id, "war", `${s.name} has fallen to ${realm.kingdoms[kingdom]!.name}${from ? `, taken from ${realm.kingdoms[from]?.name ?? from}` : ""}.`, 8, [s.name, realm.kingdoms[kingdom]!.name], { why: "its defenders lost the war" });
  if (wasCapital) moveCapital(realm, lost!, s, day);
}

const KIND_RANK: Record<string, number> = { capital: 5, city: 4, town: 3, village: 2, hamlet: 1 };

/**
 * A kingdom whose capital fell: its greatest remaining place (by kind, then people) becomes its seat, the places that answered to the old
 * capital answer to it, and the ruler (if they live) holds court there; with the ruler dead, the head of the new seat is crowned. With
 * nowhere left, nothing moves (the kingdom's fall is N64's).
 */
export function moveCapital(realm: Realm, k: Kingdom, old: Settlement, day: number): void {
  const left = Object.values(realm.settlements).filter((x) => x.kingdom === k.id && !x.abandoned && x.id !== old.id).sort((a, b) => (KIND_RANK[b.kind] ?? 0) - (KIND_RANK[a.kind] ?? 0) || b.population - a.population || a.id.localeCompare(b.id));
  const seat = left[0];
  if (!seat) {
    // Nowhere left: the kingdom is no more (a kingdom founded in play falls through N64's `endings`; this is the same for the first ones).
    if (!k.founded) {
      k.fallen = true;
      const crown = realm.factions[k.crown];
      if (crown && !crown.dissolved) crown.dissolved = day;
      tally(realm, "kingdoms_conquered");
      realmNews(realm, day, old.id, "politics", `${k.name} is no more: ${old.name} has fallen to ${realm.kingdoms[old.kingdom ?? ""]?.name ?? "its enemies"}.`, 9, [k.name, old.name], { why: "its last town was lost" });
    }
    return;
  }
  for (const x of left) if (x.liege === old.id) x.liege = x.id === seat.id ? null : seat.id;
  seat.liege = null;
  k.capital = seat.id;
  const crown = realm.factions[k.crown];
  if (crown) {
    crown.seat = seat.id;
    if (!crown.branches.includes(seat.id)) crown.branches.push(seat.id);
  }
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  const head = seat.leader ? realm.figures[seat.leader] : undefined;
  if (ruler?.alive) {
    if (head?.alive && head.id !== ruler.id) head.role = "noble";
    seat.leader = ruler.id;
    ruler.home = seat.id;
  } else if (head?.alive) {
    install(realm, seat, head, day, "the old capital fell");
  }
  tally(realm, "capitals_moved");
  realmNews(realm, day, seat.id, "politics", `With ${old.name} lost, the court of ${k.name} moves to ${seat.name}.`, 7, [k.name, seat.name, old.name], { why: `${old.name} fell to the enemy` });
}

/**
 * Rebels who won their war at their kingdom's own capital take the throne (N75 step 0, A2): their leader is installed as ruler, the old ruler
 * is driven out (alive, to the nearest other kingdom's capital, or nowhere), and the band is folded into the crown. Returns false when it is
 * not that case (the seat is not a standing kingdom's capital, or the band has no leader left), and the old breakaway runs instead.
 */
export function takeThrone(realm: Realm, f: RealmFaction, seat: Settlement, day: number): boolean {
  const k = seat.kingdom ? realm.kingdoms[seat.kingdom] : undefined;
  const lead = f.leader ? realm.figures[f.leader] : undefined;
  if (!k || k.fallen || k.capital !== seat.id || !lead?.alive) return false;
  // N77: what they set up is what their creed names (a crown for them, a free council, the faith's rule, the old laws): rule/change.ts. The
  // one driven out keeps a claim on the throne, and the rebels' leader founds a house of their own (N75 decisions 4 and 5).
  seize(realm, k, { kind: "revolution", aim: aimOfCreed(f.creed), leader: lead, by: f.name, day, why: `${f.name} won its war against the crown: "${f.creed}"` });
  f.dissolved = day;
  f.mergedInto = k.crown;
  tally(realm, "thrones_taken");
  return true;
}

/** Peace: the loser pays tribute, and both swear not to fight for a while. */
export function endWar(realm: Realm, w: War, day: number, winner: "attackers" | "defenders" | "none", why: string): void {
  if (w.end !== undefined) return;
  w.end = day;
  w.winner = winner;
  const a = w.attackers[0]!;
  const d = w.defenders[0]!;
  const winnerName = winner === "none" ? null : partyName(realm, winner === "attackers" ? a : d);
  w.outcome = winner === "none" ? `a peace with no winner (${why})` : `${winnerName} won (${why})`;
  tally(realm, "wars_ended");
  // N78: peace that remembers: a won war's aim (a claimant on the throne, a town moved back).
  const gave = peaceAims(realm, w, day);
  if (gave) w.outcome = `${w.outcome}; ${gave}`;
  if (a.startsWith("k:") && d.startsWith("k:")) {
    sign(realm, "non_aggression", a, d, day, 40, `the peace after the war`);
    if (winner !== "none") sign(realm, "tribute", winner === "attackers" ? d : a, winner === "attackers" ? a : d, day, 30, "the price of losing the war", 600);
    shiftOpinion(realm, a.slice(2), d.slice(2), 20);
    shiftOpinion(realm, d.slice(2), a.slice(2), 20);
  }
  // Rebels: broken, or free.
  for (const p of [a, d]) {
    const f = p.startsWith("f:") ? realm.factions[p.slice(2)] : undefined;
    if (!f) continue;
    const won = (winner === "attackers" && p === a) || (winner === "defenders" && p === d);
    const seat = f.seat ? realm.settlements[f.seat] : undefined;
    if (won && seat && seat.kingdom && takeThrone(realm, f, seat, day)) {
      // A rising at the capital that won: its leader is crowned, not the capital set free under its own king (N75 step 0, A2).
    } else if (won && seat && seat.kingdom) {
      const crown = realm.kingdoms[seat.kingdom];
      if (crown) crown.opinion[`free:${seat.id}`] = -60;
      seat.kingdom = null;
      seat.liege = null;
      seat.freeSince = day;
      noteBirth(realm, seat.id, (realm.society as { liberators?: Record<string, string> } | undefined)?.liberators?.[f.id] ? "liberation" : "rebels");
      const lead = f.leader ? realm.figures[f.leader] : undefined;
      if (lead) {
        seat.leader = lead.id;
        lead.home = seat.id;
        lead.role = "lord";
        lead.superior = null;
      }
    } else if (!won) {
      f.dissolved = day;
    }
  }
  // Every venture can fail (N69): a war of conquest lost costs the ruler who called it the most, and their marshal half that.
  {
    for (const [p, side] of [[a, "attackers"], [d, "defenders"]] as const) {
      // A peace with no winner: the attackers failed to win what they came for, the defenders held.
      const won = winner === side || (winner === "none" && side === "defenders");
      const caller = callerOf(realm, p);
      if (!caller) continue;
      const attacking = side === "attackers";
      const fac = factionOfParty(realm, p);
      const kind = attacking && (d.startsWith("k:") || (p.startsWith("f:") && !d.startsWith("f:"))) ? "conquest" : "war";
      const home = p[0] === "k" ? realm.kingdoms[p.slice(2)]?.capital : p[0] === "s" ? p.slice(2) : (realm.factions[p.slice(2)]?.seat ?? null);
      const lost = w.battles.reduce((n, b) => n + ((b.winner === side) ? 0 : 1), 0);
      ventureOutcome(realm, { kind, leader: caller.id, ...(captainOf(realm, p) ? { captain: captainOf(realm, p)!.id } : {}), ...(fac && fac.kind !== "crown" ? { faction: fac.id } : {}), won, just: !attacking || p.startsWith("k:") && d.startsWith("f:"), routed: !won && lost * 2 > Math.max(1, w.battles.length) && w.battles.length >= 2, against: partyName(realm, attacking ? d : a), ...(home ? { dead: { site: home, causes: [attacking ? "battle:*:attackers" : "battle:*"] } } : {}) }, day);
      // Rebels who won took their seat: their leader is a conqueror.
      if (won && attacking && p.startsWith("f:")) conquered(realm, caller, partyName(realm, d), day);
    }
  }
  const where = a.startsWith("k:") ? realm.kingdoms[a.slice(2)]?.capital ?? null : null;
  realmNews(realm, day, where, "peace", `The war between ${partyName(realm, a)} and ${partyName(realm, d)} is over: ${w.outcome}.`, 8, [partyName(realm, a), partyName(realm, d)], { why: w.outcome ?? "the fighting ended" });
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// N78 ties: crowns that trade warm to each other.
TIE_SOURCES.push((realm, a, b, day) => (treatiesBetween(realm, [`k:${a}`], [`k:${b}`], day, ["trade"]).length > 0 ? [{ words: "trade between them", n: 15 }] : []));
