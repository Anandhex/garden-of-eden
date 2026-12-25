import { tileOf, landOfKind } from "@garden-of-eden/shared";
import { unitFor } from "../dice.js";
import { residents } from "../realm/figures.js";
import { realmNews, tally } from "../realm/log.js";
import type { Pack, Realm, Settlement, Terrain } from "../realm/types.js";
import { perDay, seasonDays, seasonOf, yearNo, type Season } from "../weather.js";
import { inDrought } from "../disaster/model.js";
import { outbreakAt } from "../epidemic/model.js";
import { closedSeason } from "../wild/renew.js";
import type { WorldStore } from "../db.js";
import { capacityOf, ecologyOf, fillGroups, peekEcology, regionIdAt, GROUPS, hasLand, newDeposit, newRegion, newWildRegion, PACK_GROUP, packsOf, type Deposit, type EcologyState, type Group, type Region } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The ecology's day (N60), for the whole realm: run by society/day.ts after the beasts' day. For each place's land:
 *
 * 1. Nature: deer grow toward what the land carries and wolves eat them (a discrete Lotka–Volterra with logistic prey, per year rates
 *    taken a day at a time, with spring births and winter losses); wolves follow the deer and starve without them, so the two rise and
 *    fall out of step. Small game, fish, herbs and timber regrow toward the land's capacity; bears live on the land.
 * 2. People: hunters, fishers, woodcutters, herbalists and miners take from the stocks, and take less where there is less to take.
 * 3. Packs (N13) are the part of the predator stock that lives by people: what hunters and fights kill comes off the stock, and a pack's
 *    `cap` (what the land feeds) follows the stock, so packsDay's births and starving follow the prey.
 * 4. Mines draw their deposit down; a low one sends prospectors looking (N63 takes them up), an empty one closes.
 *
 * Randomness is a small noise on growth, from `unitFor(seed, "eco", site, day)`, so a place's land is the same whatever else happened.
 */

/** Per-year rates (plan decision 3), tuned so wolves and deer cycle over three or four years and settle slowly. */
export const RATES = {
  /** Deer: growth, eaten per wolf (as shares), wolves' gain from eating and their dying off. Equilibrium: deer at μ/β = 1/2 of capacity, wolves at their carrying number. */
  deer: { r: 3, alpha: 1.5 },
  wolves: { beta: 4, mu: 2 },
  smallGame: { r: 4, alpha: 0.3 },
  fish: { r: 2 },
  herbs: { r: 2 },
  bears: { r: 0.5 },
  /** Boar: logistic, a wolf takes some. Foxes: like the wolves but on small game, and lighter on it (small game settles higher with them than with wolves). */
  boar: { r: 2.5, alpha: 0.5 },
  foxes: { beta: 4, mu: 3, alpha: 0.15 },
  /** Woods regrow over decades (coppice and seedlings), far slower than they're cut near a city. */
  timber: { r: 0.3 },
  /** Game wanders in from the wild beyond: a trickle back into emptied land (as a share of capacity a year). */
  inflow: 0.05,
  /** Extra winter losses for grazers (share a year). */
  winterLoss: 0.4,
};

/** Births by season (prey and predators), averaging 1 over the year. */
const PREY_SEASON: Record<Season, number> = { spring: 2.2, summer: 1.2, autumn: 0.6, winter: 0 };
const PRED_SEASON: Record<Season, number> = { spring: 1.6, summer: 1.2, autumn: 0.8, winter: 0.4 };

/** What one person of a trade takes a day (units of the stock) from land at its capacity: less as it empties. */
export const TAKE = { hunter: 0.25, fisher: 0.2, herbalist: 0.3, woodPerHeadYear: 0.1, oreByLevel: 1 };
/** Shares of a place's people who hunt, fish, gather herbs (where its people are a number; figures who hunt are counted too). */
export const SHARE = { hunter: 0.02, fisher: 0.015, herbalist: 0.005 };
/** Townsfolk live less off the land than villagers: a city's people buy their meat, fish and fuel from away. */
export const OFF_THE_LAND: Record<string, number> = { hamlet: 1, village: 1, town: 0.4, city: 0.15, capital: 0.15 };
/** A mine's deposit below this share of its find sends prospectors out (plan decision 7). */
export const PROSPECT_AT = knob("ecology.prospect_at", 0.25, [0, 1], "A mine's deposit below this share of its find sends prospectors out (plan decision 7).");

export interface EcoCtx {
  day: number;
  season: Season;
}

export interface EcologyOptions {
  /** The people rows, so a closed mine's miners are moved on in them too. */
  store?: WorldStore;
}

export function ecologyDay(realm: Realm, day: number, opts: EcologyOptions = {}): void {
  const eco = ecologyOf(realm);
  const ctx: EcoCtx = { day, season: seasonOf(day) };
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!hasLand(s)) continue;
    const r = (eco.regions[s.id] ??= newRegion(realm, s));
    if (day % seasonDays() === 0) r.draws = {};
    updateCapacity(r, s, inDrought(realm, s.id, yearNo(day)));
    fillGroups(realm, r, r.cap);
    const packs = packsOf(realm, s.id);
    packLosses(r, packs, day);
    natureDay(r, unitFor(realm.seed, "eco", s.id, day), ctx);
    peopleDraw(realm, r, s, ctx);
    linkPacks(r, packs);
    noteLows(r, day);
    mineDay(realm, eco, s, day, opts);
  }
  // Wild regions (made when the player first drew on one): nature only, no people.
  for (const key of Object.keys(eco.wild ?? {}).sort()) {
    const w = eco.wild![key]!;
    if (day % seasonDays() === 0) w.draws = {};
    natureDay(w, unitFor(realm.seed, "eco", key, day), ctx);
    noteLows(w, day);
  }
  if (day % seasonDays() === 0) {
    const totals: { day: number } & Partial<Record<Group, number>> = { day };
    for (const g of GROUPS) totals[g] = Math.round(Object.values(eco.regions).reduce((a, x) => a + x.stock[g], 0));
    eco.series.push(totals);
    if (eco.series.length > 80) eco.series.splice(0, eco.series.length - 80);
  }
}

/** Capacities follow the land: forest cut back carries fewer deer (plan decision 8). */
function updateCapacity(r: Region, s: Settlement, drought = false): void {
  const base = capacityOf(s);
  // A drought year (N62): the land carries less of everything that grows or grazes.
  if (drought) for (const g of ["deer", "small_game", "fish", "herbs"] as const) base[g] = Math.round(base[g] * 0.7 * 10) / 10;
  const wood = base.timber > 0 ? Math.min(1, r.stock.timber / base.timber) : 1;
  r.cap = { ...base, deer: Math.round(base.deer * (0.4 + 0.6 * wood) * 10) / 10 };
}

/** One day of nature in a region (no people): exported for the cycles test, which steps a region alone. */
export function natureDay(r: Region, noise: number, ctx: Pick<EcoCtx, "season">): void {
  const { stock, cap } = r;
  const n = 1 + 0.3 * (noise - 0.5);
  const x = cap.deer > 0 ? stock.deer / cap.deer : 0;
  const y = cap.wolves > 0 ? stock.wolves / cap.wolves : 0;
  const winter = ctx.season === "winter" ? RATES.winterLoss : 0;
  // Deer: logistic births by season, eaten by wolves, a hard winter, a trickle in from the wild.
  const dx = perDay(RATES.deer.r * PREY_SEASON[ctx.season] * n * x * (1 - x) - RATES.deer.alpha * x * y - winter * x + RATES.inflow * (1 - x));
  // Wolves: fed by the deer they catch, dying off without them; whelps mostly in spring.
  const dy = perDay(RATES.wolves.beta * PRED_SEASON[ctx.season] * x * y - RATES.wolves.mu * y);
  stock.deer = clampStock(cap.deer * (x + dx), cap.deer);
  stock.wolves = clampStock(cap.wolves * (y + dy), cap.wolves * 3);
  // A pair wanders back into empty woods with deer in them (as packsDay's do).
  if (cap.wolves > 0 && stock.wolves < 0.5 && x > 0.6 && noise < 0.02) stock.wolves = 2;
  const s = cap.small_game > 0 ? stock.small_game / cap.small_game : 0;
  const z = cap.foxes > 0 ? stock.foxes / cap.foxes : 0;
  stock.small_game = clampStock(cap.small_game * (s + perDay(RATES.smallGame.r * PREY_SEASON[ctx.season] * n * s * (1 - s) - RATES.smallGame.alpha * s * y - RATES.foxes.alpha * s * z - winter * s * 0.5 + RATES.inflow * (1 - s))), cap.small_game);
  // Foxes live on small game as wolves do on deer; a pair finds their way back to bare ground with game in it.
  stock.foxes = clampStock(cap.foxes * (z + perDay(RATES.foxes.beta * PRED_SEASON[ctx.season] * s * z - RATES.foxes.mu * z)), cap.foxes * 1.5);
  if (cap.foxes > 0 && stock.foxes < 0.5 && s > 0.6 && noise < 0.02) stock.foxes = 2;
  // Boar: they breed in the spring woods, wolves take some, the winter takes some.
  const b = cap.boar > 0 ? stock.boar / cap.boar : 0;
  stock.boar = clampStock(cap.boar * (b + perDay(RATES.boar.r * PREY_SEASON[ctx.season] * n * b * (1 - b) - RATES.boar.alpha * b * y - winter * b * 0.5 + RATES.inflow * (1 - b))), cap.boar);
  stock.fish = logistic(stock.fish, cap.fish, RATES.fish.r * n, true);
  stock.herbs = logistic(stock.herbs, cap.herbs, RATES.herbs.r * PREY_SEASON[ctx.season] * n, true);
  stock.bears = logistic(stock.bears, cap.bears, RATES.bears.r * PRED_SEASON[ctx.season], false);
  stock.timber = logistic(stock.timber, cap.timber, RATES.timber.r, true);
}

const clampStock = (v: number, max: number): number => Math.round(Math.max(0, Math.min(max * 1.2, v)) * 1000) / 1000;

function logistic(v: number, k: number, rYear: number, inflow: boolean): number {
  if (k <= 0) return 0;
  const x = v / k;
  return clampStock(k * (x + perDay(rYear * x * (1 - x) + (inflow ? RATES.inflow * (1 - x) : 0))), k);
}

/** What packs lost today to hunters and fights comes off the predator stock (their starving is the model's own). */
function packLosses(r: Region, packs: Pack[], day: number): void {
  for (const p of packs) {
    const g = PACK_GROUP[p.species];
    if (!g) continue;
    const lost = (p.log ?? []).filter((l) => l.day === day && l.lost && /^(hunted|killed)/.test(l.how)).reduce((a, l) => a + (l.lost ?? 0), 0);
    if (lost > 0) {
      take(r, g, lost, "culled", p.id);
    }
  }
}

/**
 * A pack's `cap` (what the land feeds) follows its stock down: packsDay breeds toward it and starves past it. It never rises past the
 * pack's own first cap: grown packs as big as the whole stock raided so often that, over three years, deaths doubled (N25.5).
 */
function linkPacks(r: Region, packs: Pack[]): void {
  const by = new Map<string, Pack[]>();
  for (const p of packs) {
    const g = PACK_GROUP[p.species];
    if (g) by.set(g, [...(by.get(g) ?? []), p]);
  }
  for (const [g, ps] of by) {
    const each = r.stock[g as Group] / ps.length;
    const first = (r.packCaps ??= {});
    for (const p of ps) p.cap = Math.max(1, Math.min((first[p.id] ??= p.cap), Math.round(each)));
  }
}

/** Hunters, fishers, herbalists and woodcutters take from the land: less as it empties (a hunter in an overhunted wood brings back less). */
function peopleDraw(realm: Realm, r: Region, s: Settlement, ctx: EcoCtx): void {
  const pop = s.population * (OFF_THE_LAND[s.kind] ?? 1);
  const hungry = s.food < 30 ? 2 : 1;
  const press = (r.pressure ?? 1) * hungry;
  // A crown's closed season (N79 renewal) halves the hunting.
  const hunters = (residents(realm, s.id).filter((f) => f.role === "hunter").length + pop * SHARE.hunter) * press * (closedSeason(realm, s.kingdom) ? 0.5 : 1);
  take(r, "deer", hunters * TAKE.hunter * 0.6 * share(r, "deer"), "hunted", s.id);
  take(r, "small_game", hunters * TAKE.hunter * 0.4 * share(r, "small_game"), "hunted", s.id);
  take(r, "boar", hunters * TAKE.hunter * 0.1 * share(r, "boar"), "hunted", s.id);
  take(r, "fish", pop * SHARE.fisher * TAKE.fisher * share(r, "fish"), "fished", s.id);
  // A sick place's gatherers strip the patches round it for the remedies (N61 with N79).
  const sick = Math.min(2, (outbreakAt(realm, s.id)?.share ?? 0) * 20);
  take(r, "herbs", pop * SHARE.herbalist * TAKE.herbalist * share(r, "herbs") * (1 + sick), sick > 0 ? "gathered for the sick" : "gathered", s.id);
  // Fuel (more in winter) and timber for what is being built.
  const fuel = perDay(pop * TAKE.woodPerHeadYear) * (ctx.season === "winter" ? 1.6 : 0.8);
  const building = s.project ? 1 : 0;
  // Short of wood, people burn and build less from their own land (they buy it in: timberCost).
  take(r, "timber", (fuel + building) * Math.min(1, share(r, "timber") / 0.1), "logged", s.id);
}

const share = (r: Region, g: Group): number => (r.cap[g] > 0 ? Math.min(1, r.stock[g] / r.cap[g]) : 0);

/**
 * What was taken from each region since the wild last shared it out (N79): which stock, how much, why and by whom (a place's id for its
 * people, a figure's or a pack's id, or "player"), so the named herd or shoal it came off can say who took it. Not saved: the wild's day
 * reads and clears it the same day as the takes.
 */
export interface TakeNote {
  g: Group;
  n: number;
  why: string;
  by?: string;
}
export const takeNotes = new WeakMap<Region, TakeNote[]>();

export function take(r: Region, g: Group, n: number, why: string, by?: string): void {
  if (n <= 0) return;
  const k = Math.min(r.stock[g], n);
  if (k > 0) {
    let notes = takeNotes.get(r);
    if (!notes) takeNotes.set(r, (notes = []));
    notes.push({ g, n: k, why, ...(by ? { by } : {}) });
  }
  r.stock[g] = Math.round((r.stock[g] - k) * 1000) / 1000;
  r.draws[why] = Math.round(((r.draws[why] ?? 0) + k) * 100) / 100;
  const t = (r.taken ??= {});
  t[g] = Math.round(((t[g] ?? 0) + k) * 100) / 100;
}

function noteLows(r: Region, day: number): void {
  for (const g of GROUPS) {
    if (r.cap[g] <= 0) continue;
    const sh = r.stock[g] / r.cap[g];
    const low = (r.low ??= {});
    if (!low[g] || sh < low[g]!.share) low[g] = { share: Math.round(sh * 1000) / 1000, day };
  }
}

/** A mine draws its deposit down: low, its prospectors go looking (N63); empty, it's worked out. */
function mineDay(realm: Realm, eco: EcologyState, s: Settlement, day: number, opts: EcologyOptions = {}): void {
  const lv = s.buildings.mine ?? 0;
  if (lv <= 0 && !eco.deposits[s.id]) return;
  const d: Deposit = (eco.deposits[s.id] ??= newDeposit(realm, s));
  // A mine worked out before this was built (or whose miners were left): they move on once.
  if (d.ore <= 0 && d.closed !== undefined && !d.movedOn) minersMoveOn(realm, s, d, opts);
  if (lv <= 0 || d.ore <= 0) return;
  d.ore = Math.max(0, d.ore - lv * TAKE.oreByLevel);
  if (d.ore < d.start * PROSPECT_AT() && d.prospecting === undefined) sendProspectors(realm, eco, s, d, day);
  if (d.ore <= 0) {
    d.closed = day;
    tally(realm, "mines_worked_out");
    const moved = minersMoveOn(realm, s, d, opts);
    const where = moved.to.length > 0 ? ` ${moved.elsewhere} of the miners have gone to dig at ${moved.to.slice(0, 2).join(" and ")}${moved.here > 0 ? ", the rest to other work" : ""}.` : moved.here > 0 ? ` ${moved.here} of the miners have taken other work.` : "";
    realmNews(realm, day, s.id, "mine", `The mine at ${s.name} is worked out: the last of the ore is gone, and the miners must find other work.${where}`, 5, [s.name]);
  }
}

export function sendProspectors(realm: Realm, eco: EcologyState, s: Settlement, d: Deposit, day: number): void {
  d.prospecting = day;
  eco.prospects.push({ site: s.id, day, why: `the mine at ${s.name} is running low` });
  tally(realm, "prospects");
  realmNews(realm, day, s.id, "mine", `The ore in ${s.name}'s mine is running low; its prospectors have gone out into the ${landOfKind(s.terrain).high ? "hills" : "country round about"} looking for more.`, 4, [s.name]);
}

/** A pack's attack is counted on its land, and whether hunger drove it (the admin and the overhunting test read them). */
export function noteAttack(realm: Realm, p: Pack, hunger: number): void {
  const r = peekRegions(realm)?.[p.near];
  if (r) r.attacks = (r.attacks ?? 0) + 1;
  if (hunger <= 0) return;
  if (r) r.hungryAttacks = (r.hungryAttacks ?? 0) + 1;
  tally(realm, "hungry_attacks");
}

const peekRegions = (realm: Realm) => peekEcology(realm)?.regions;

/** Overhunting and the like, for tests and the admin: a region's stocks in words. */
export function regionWords(r: Region): string {
  return GROUPS.map((g) => `${g.replace("_", " ")} ${Math.round(r.stock[g] ?? 0)}/${Math.round(r.cap[g] ?? 0)}`).join(", ");
}

/** Within this many tiles a closed mine's miners will walk to dig somewhere else (about a day and a half's walk). */
export const MINERS_RANGE = knob("ecology.miners_range", 3200, [0, 12800], "Within this many tiles a closed mine's miners will walk to dig somewhere else (about a day and a half's walk).", { int: true });

/**
 * The miners of a mine that has run out move on, once: named miners (figures; and people rows where the place's people are rows) go to
 * the nearest place with a mine still giving ore, if one is in reach and the dice say so (half of them), the rest to other work (labourers).
 * Nobody is made up: it's the miners already there. Returns how many went where.
 */
export function minersMoveOn(realm: Realm, s: Settlement, d: Deposit, opts: EcologyOptions = {}): { elsewhere: number; here: number; to: string[] } {
  const out = { elsewhere: 0, here: 0, to: [] as string[] };
  const day0 = d.closed ?? 0;
  const dests = Object.values(realm.settlements)
    .filter((o) => o.id !== s.id && !o.abandoned && !o.nomadic && (o.buildings.mine ?? 0) > 0 && (peekEcology(realm)?.deposits[o.id]?.ore ?? 1) > 0)
    .map((o) => ({ o, d: Math.hypot(tileOf(o.pos.x) - tileOf(s.pos.x), tileOf(o.pos.y) - tileOf(s.pos.y)) }))
    .filter((x) => x.d <= MINERS_RANGE())
    .sort((a, b) => a.d - b.d || (a.o.id < b.o.id ? -1 : 1));
  const dest = dests[0]?.o;
  const goes = (id: string) => dest !== undefined && unitFor(realm.seed, "miner-moves", id, day0) < 0.5;
  for (const f of Object.values(realm.figures).filter((x) => x.alive && x.home === s.id && x.role === "miner").sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (goes(f.id)) {
      f.home = dest!.id;
      out.elsewhere++;
      if (!out.to.includes(dest!.name)) out.to.push(dest!.name);
    } else {
      f.role = "commoner";
      out.here++;
    }
  }
  if (opts.store) {
    for (const r of opts.store.people.loadSite(s.id, "coarse") as Array<{ id: string; job: string; death: number | null; away?: unknown; captive?: unknown }>) {
      if (r.job !== "miner" || r.death !== null) continue;
      opts.store.people.update(r.id, { job: "labourer" });
      out.here++;
    }
  }
  d.movedOn = { elsewhere: out.elsewhere, here: out.here };
  if (out.elsewhere + out.here > 0) tally(realm, "miners_moved_on", out.elsewhere + out.here);
  return out;
}

/**
 * The player takes from the land (a kill, a catch, a gathering) at a point on the road map (tiles): it comes off the stock of the region
 * there, a place's or a wild cell's (made on the first draw, from the terrain the caller reads). Returns the share of the stock left, or
 * null when the ecology isn't running there.
 */
export function playerTake(realm: Realm, x: number, y: number, g: Group, n: number, terrain?: Terrain): number | null {
  const eco = peekEcology(realm);
  if (!eco || n <= 0) return null;
  const id = regionIdAt(realm, x, y);
  let r = id.startsWith("wild:") ? eco.wild?.[id] : eco.regions[id];
  if (!r && id.startsWith("wild:") && terrain) {
    const [, cx, cy] = id.split(":");
    r = ((eco.wild ??= {})[id] = newWildRegion(realm, Number(cx), Number(cy), terrain));
  }
  if (!r) return null;
  take(r, g, n, "player", "player");
  const t = r.draws;
  t["player_" + g] = Math.round(((t["player_" + g] ?? 0) + n) * 100) / 100;
  tally(realm, "player_draws", n);
  return r.cap[g] > 0 ? r.stock[g] / r.cap[g] : 0;
}

/** What each of the animals a player can take is, in the model (species ids of the nature book and the road creatures'). */
export const GROUP_OF_SPECIES: Record<string, Group> = {
  red_deer: "deer", roe_deer: "deer", deer: "deer", wild_goat: "deer", goat: "deer",
  hare: "small_game", rabbit: "small_game", partridge: "small_game", pheasant: "small_game", wood_pigeon: "small_game",
  boar: "boar", fox: "foxes", wolf: "wolves", bear: "bears",
};
