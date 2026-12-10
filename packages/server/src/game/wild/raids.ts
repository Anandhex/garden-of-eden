import { config } from "../../config.js";
import { streamFor, unitFor } from "../dice.js";
import { peekEcology, type Region } from "../ecology/model.js";
import { take } from "../ecology/step.js";
import { lose } from "../realm/beasts.js";
import { payOut, putUp } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { casualty, fight, settlementSide } from "../realm/military.js";
import type { Dungeon, Pack, Realm, Settlement } from "../realm/types.js";
import { crownAlpha, packSide } from "../realm/wilds.js";
import { seasonDays, seasonOf } from "../weather.js";
import { bandsList, bandsOf, cellsNear, newBand, sizeOf, STOCK_KINDS } from "./bands.js";
import { homeCell, type Cell } from "./cells.js";
import { fitOf } from "./fit.js";
import { kindOf, type WildKind } from "./roster.js";
import { note, peekWild, type WildState } from "./state.js";

/**
 * Hunting and raiding (N79 decisions 13–15).
 *
 * - **Hunting.** Every band that eats (not the wild's wolves and bears, whose hunting is N60's own equations, nor the undead) takes
 *   its day's food from the herds of its cell and the cells round it, through N60's `take` with the band's id as the taker, so the
 *   herd that loses the head says which band ate it. A band that finds too little grows hungry, and a hungry band looks further.
 * - **Raiding.** Once a day a band that raids may choose a place in reach: for food when it is hungry, for loot (a warband), at its
 *   master's word (a necromancer's host), or because the dead walk at night (a barrow's). It weighs the place's walls, watch and
 *   fighters against its own strength (N13's `fight` sides), and does not go at a place raided in the last fortnight. A raid is a
 *   fight: the dead are the place's (N26 casualties, so named townsfolk rows where the place is live), the band's dead are its rows.
 *   A band that wins carries off food and coin (its lair's hoard, by whose it was), and the place puts a bounty on it, which the
 *   boards post as a cull. A warband's chief is named at its first raid; a band that loses its shaman is timid for a season.
 * - **Lairs and loot.** What a band took stays at its lair until it is broken (down to one, or gone): then it goes back to the
 *   places it came from.
 * - **Signs.** Each raid leaves tracks from the band's cell toward the place, which the player can read and follow to the lair.
 * - **Dungeons.** What spills out of a full dungeon is a band of the wild (giant spiders) by its mouth, with rows, that hunts and
 *   raids like any other.
 */
export const RAID = {
  /** Head of game a member eats a day. */
  eat: 0.01,
  /** Below this share of the land's capacity a band catches nothing. */
  preyFloor: 0.25,
  /** Cells a band reaches to hunt, fed and hungry. */
  huntReach: 1,
  hungryReach: 2,
  /** Cells a band reaches to raid. */
  raidReach: 3,
  /** A day's chance a warband goes raiding (before fear), a necromancer's host, a barrow's host, a hungry beast (times its hunger). */
  loot: 1 / 90,
  master: 1 / 60,
  dead: 1 / 200,
  hungry: 1 / 40,
  /** Days a band rests after a raid; days a place is left alone after one. */
  bandRest: 30,
  placeRest: 14,
  /** Raids in the realm a day at most (the N56 lesson: more raiders must not mean every village burns). */
  perDay: 2,
  /** A band will not go at a place this many times stronger than it. */
  fear: 10,
  /** Tracks are kept this many days. */
  tracksFor: 20,
} as const;

/** What a kind eats, in the order it looks for it. */
function foodOf(k: WildKind): Array<"deer" | "boar" | "small_game" | "fish"> {
  if (k.group === "serpent" || k.id === "kelpie") return ["fish"];
  if (k.id === "lynx" || k.id === "giant_spider" || k.id === "kobold_clutch" || k.id === "black_dog" || k.id === "basilisk") return ["small_game", "deer"];
  if (k.group === "mystical" && !k.raids) return [];
  return ["deer", "boar", "small_game"];
}

export interface Track {
  band: string;
  cell: string;
  day: number;
  /** The place it went at. */
  to: string;
}

const tracksOf = (st: WildState): Track[] => ((bandsOf(st) as { tracks?: Track[] }).tracks ??= []);

/** The tracks left in a cell in the last days: which band went through, when, and toward where. */
export function tracksIn(st: WildState, cell: string, day: number): Track[] {
  return tracksOf(st).filter((t) => t.cell === cell && day - t.day <= RAID.tracksFor);
}

const regionOf = (realm: Realm, id: string): Region | undefined => (id.startsWith("wild:") ? peekEcology(realm)?.wild?.[id] : peekEcology(realm)?.regions[id]);

/** A band's day of hunting: its food off the herds round it, with its id; how short it fell, as its hunger. */
function hunt(realm: Realm, st: WildState, p: Pack, k: WildKind, day: number): void {
  const food = foodOf(k);
  if (food.length === 0) return;
  const here = st.cells[p.cell!];
  if (!here) return;
  let need = p.count * RAID.eat * (seasonOf(day) === "winter" ? 1.3 : 1);
  const want = need;
  const reach = (p.hunger ?? 0) >= 0.5 ? RAID.hungryReach : RAID.huntReach;
  const regions = [...new Set(cellsNear(st, here, reach).map((c) => c.region))].sort();
  for (const g of food) {
    for (const id of regions) {
      if (need <= 0.001) break;
      const r = regionOf(realm, id);
      // Game grown scarce is hard to catch: a band takes nothing below a quarter of what the land carries, and goes hungry instead.
      if (!r) continue;
      const floor = Math.max(1, r.cap[g] * RAID.preyFloor);
      if (r.stock[g] <= floor) continue;
      const n = Math.min(need, r.stock[g] - floor);
      take(r, g, Math.round(n * 1000) / 1000, k.group === "serpent" ? "taken by serpents" : "eaten by beasts", p.id);
      need -= n;
    }
  }
  const short = want > 0 ? Math.max(0, need) / want : 0;
  p.hunger = Math.round(((p.hunger ?? 0) * 0.85 + short * 0.15) * 1000) / 1000;
  if (p.hunger === 0) delete p.hunger;
}

/** Why a band would raid today, and how likely, or null. */
function reasonOf(realm: Realm, p: Pack, k: WildKind): { why: string; chance: number } | null {
  const hunger = p.hunger ?? 0;
  if (k.group === "undead") {
    if (p.from?.startsWith("rogue:")) return { why: "at its master's word", chance: RAID.master };
    return { why: "as the dead walk at night", chance: RAID.dead };
  }
  if (k.group === "monster") return hunger >= 0.5 ? { why: "for food", chance: RAID.loot + RAID.hungry * hunger } : { why: "for plunder", chance: RAID.loot };
  if (hunger >= 0.5) return { why: "driven by hunger", chance: RAID.hungry * hunger };
  return null;
}

/** The places in a band's reach it might go at, nearest first. */
function targetsOf(realm: Realm, st: WildState, p: Pack, day: number): Settlement[] {
  const here = st.cells[p.cell!]!;
  const out = new Map<string, number>();
  for (const c of cellsNear(st, here, RAID.raidReach)) {
    if (!c.owner) continue;
    const d = Math.max(Math.abs(c.cx - here.cx), Math.abs(c.cy - here.cy));
    if (!out.has(c.owner) || out.get(c.owner)! > d) out.set(c.owner, d);
  }
  return [...out.entries()]
    .map(([id, d]) => ({ s: realm.settlements[id], d }))
    .filter((x): x is { s: Settlement; d: number } => !!x.s && !x.s.abandoned && !x.s.fallen && x.s.species !== kindOf(p.kind!)?.source && (x.s.lastRaided === undefined || day - x.s.lastRaided >= RAID.placeRest))
    .sort((a, b) => a.d - b.d || (a.s.id < b.s.id ? -1 : 1))
    .map((x) => x.s);
}

const bandName = (realm: Realm, p: Pack, k: WildKind): string => {
  const lead = p.alpha ? realm.figures[p.alpha] : undefined;
  return lead?.alive ? `${lead.name}'s ${k.name}` : `a ${k.name}`;
};

/** The band goes at the place. */
function raid(realm: Realm, st: WildState, p: Pack, k: WildKind, s: Settlement, why: string, day: number): void {
  const rng = streamFor(realm.seed, "wild-raid", p.id, day);
  p.lastAttack = day;
  p.raids = (p.raids ?? 0) + 1;
  // A warband's chief steps out of the crowd at its first raid, with a name.
  if (!p.alpha && (p.chief || k.group === "monster" || k.group === "undead") && p.count >= 3) crownAlpha(realm, p, day, rng, `leading the raid on ${s.name}`);
  const side = { ...packSide(realm, p), name: bandName(realm, p, k) };
  const r = fight(realm, side, settlementSide(realm, s), day, rng, `the raid of ${side.name} on ${s.name}`);
  lose(p, Math.min(p.count, r.lost.attackers), day, `killed raiding ${s.name}`, s.id);
  casualty(realm, s, k.group === "monster" ? "raid" : "beast", r.lost.defenders, `band:${p.id}:${day}`, day, p.id);
  s.lastRaided = day;
  p.foe = s.id;
  tracksOf(st).push({ band: p.id, cell: p.cell!, day, to: s.id });
  const tr = tracksOf(st);
  if (tr.length > 300) tr.splice(0, tr.length - 300);
  let took = 0;
  if (r.attackerWon) {
    s.food = Math.max(0, s.food - Math.min(12, 2 + p.count));
    if (k.group === "monster") {
      took = putUp(realm, `s:${s.id}`, Math.min(40 * p.count, Math.floor(s.treasury * 0.08)), `loot of ${p.id}`, day);
      if (took > 0) (p.loot ??= {})[s.id] = (p.loot[s.id] ?? 0) + took;
    }
    if (p.hunger) p.hunger = Math.max(0, p.hunger - 0.5);
  } else if (p.shaman && rng() < 0.35) {
    // The shaman fell in the fight: the band has lost its heart for a season.
    delete p.shaman;
    p.timid = day + seasonDays();
    note(st, { day, ref: p.id, kind: k.id, n: 0, how: `lost its shaman at ${s.name}`, by: s.id });
  }
  // The place wants it gone: a bounty from its treasury, posted on the boards as a cull.
  if (p.bounty < 100 && p.count >= 2) p.bounty += putUp(realm, `s:${s.id}`, Math.min(120, Math.round(s.treasury * 0.05)), `pack ${p.id}`, day);
  note(st, { day, ref: p.id, kind: k.id, n: r.lost.defenders, how: `raided ${s.name} ${why}${r.attackerWon ? "" : ", and was driven off"}`, by: s.id });
  tally(realm, "wild_raids");
  if (r.attackerWon) tally(realm, "wild_raids_won");
  const lead = p.alpha ? realm.figures[p.alpha] : undefined;
  const text = r.attackerWon
    ? `${cap(side.name)} came out of the ${st.cells[p.cell!]!.terrain} ${why} and fell on ${s.name}${r.lost.defenders > 0 ? `; ${r.lost.defenders} died` : ""}${took > 0 ? `, and carried off coin and stores` : ""}.`
    : `${s.name} drove off ${side.name}, come out of the ${st.cells[p.cell!]!.terrain} ${why}.`;
  realmNews(realm, day, s.id, "beast", text, 3, [s.name, ...(lead ? [lead.name] : [])], { why: `${k.plural} raiding ${why}` });
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** A broken band's hoard goes back to the places it was taken from. */
function returnLoot(realm: Realm, st: WildState, p: Pack, day: number): void {
  if (!p.loot) return;
  for (const [site, n] of Object.entries(p.loot).sort()) {
    const back = payOut(realm, `s:${site}`, n, `the hoard of ${p.id}`, undefined, day);
    if (back > 0 && realm.settlements[site]) {
      note(st, { day, ref: p.id, kind: p.kind ?? p.species, n: 0, how: `its hoard went back to ${realm.settlements[site]!.name}`, by: site });
      realmNews(realm, day, site, "beast", `The hoard taken by the ${kindOf(p.kind ?? "")?.name ?? p.species} has been found at its lair and brought back to ${realm.settlements[site]!.name}.`, 2, [realm.settlements[site]!.name]);
    }
  }
  delete p.loot;
  tally(realm, "wild_hoards_returned");
}

/** One day of the wild's hunting and raiding. */
export function raidsDay(realm: Realm, st: WildState, day: number): void {
  let raids = 0;
  for (const p of bandsList(realm).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (p.loot && p.count < 2) returnLoot(realm, st, p, day);
    if (p.count <= 0 || !p.kind || STOCK_KINDS.has(p.kind)) continue;
    const k = kindOf(p.kind);
    if (!k) continue;
    if (k.group !== "undead") hunt(realm, st, p, k, day);
    if (!k.raids || p.count < 2 || raids >= RAID.perDay) continue;
    if (p.timid !== undefined && day < p.timid) continue;
    if (p.lastAttack !== undefined && day - p.lastAttack < RAID.bandRest) continue;
    const reason = reasonOf(realm, p, k);
    if (!reason) continue;
    if (unitFor(realm.seed, "wild-raid-go", p.id, day) >= reason.chance) continue;
    const s = targetsOf(realm, st, p, day).find((x) => settlementSide(realm, x).strength <= packSide(realm, p).strength * RAID.fear);
    if (!s) continue;
    raid(realm, st, p, k, s, reason.why, day);
    raids++;
  }
  const tr = tracksOf(st);
  while (tr.length > 0 && day - tr[0]!.day > RAID.tracksFor) tr.shift();
}

/** What comes out of a full dungeon is a band of the wild by its mouth (giant spiders), counted and named like any other. */
export function spillBand(realm: Realm, d: Dungeon, day: number): Pack | null {
  if (!config.society.wild) return null;
  const st = peekWild(realm);
  const k = kindOf("giant_spider");
  const s = realm.settlements[d.near];
  if (!st || !k || !s || bandsOf(st).made === undefined) return null;
  const home = homeCell(st.cells, s.pos);
  if (!home) return null;
  const to: Cell = cellsNear(st, home, 1)
    .filter((c) => c.owner === null && fitOf(k, c) > 0)
    .sort((a, b) => fitOf(k, b) - fitOf(k, a) || (a.id < b.id ? -1 : 1))[0] ?? home;
  const p = newBand(realm, st, k, to, sizeOf(realm, k, `${d.id}:${day}`), day, { from: `dungeon:${d.id}` });
  note(st, { day, ref: p.id, kind: k.id, n: p.count, how: `crawled out of ${d.name}` });
  return p;
}
