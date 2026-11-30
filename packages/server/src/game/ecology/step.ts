import { unitFor } from "../dice.js";
import { residents } from "../realm/figures.js";
import { realmNews, tally } from "../realm/log.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { perDay, seasonDays, seasonOf, yearNo, type Season } from "../weather.js";
import { inDrought } from "../disaster/model.js";
import { capacityOf, ecologyOf, peekEcology, GROUPS, hasLand, newDeposit, newRegion, PACK_GROUP, packsOf, type Deposit, type EcologyState, type Group, type Region } from "./model.js";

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
export const PROSPECT_AT = 0.25;

export interface EcoCtx {
  day: number;
  season: Season;
}

export function ecologyDay(realm: Realm, day: number): void {
  const eco = ecologyOf(realm);
  const ctx: EcoCtx = { day, season: seasonOf(day) };
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!hasLand(s)) continue;
    const r = (eco.regions[s.id] ??= newRegion(realm, s));
    if (day % seasonDays() === 0) r.draws = {};
    updateCapacity(r, s, inDrought(realm, s.id, yearNo(day)));
    const packs = packsOf(realm, s.id);
    packLosses(r, packs, day);
    natureDay(r, unitFor(realm.seed, "eco", s.id, day), ctx);
    peopleDraw(realm, r, s, ctx);
    linkPacks(r, packs);
    noteLows(r, day);
    mineDay(realm, eco, s, day);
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
  stock.small_game = clampStock(cap.small_game * (s + perDay(RATES.smallGame.r * PREY_SEASON[ctx.season] * n * s * (1 - s) - RATES.smallGame.alpha * s * y - winter * s * 0.5 + RATES.inflow * (1 - s))), cap.small_game);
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
      take(r, g, lost, "culled");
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
  const hunters = (residents(realm, s.id).filter((f) => f.role === "hunter").length + pop * SHARE.hunter) * press;
  take(r, "deer", hunters * TAKE.hunter * 0.6 * share(r, "deer"), "hunted");
  take(r, "small_game", hunters * TAKE.hunter * 0.4 * share(r, "small_game"), "hunted");
  take(r, "fish", pop * SHARE.fisher * TAKE.fisher * share(r, "fish"), "fished");
  take(r, "herbs", pop * SHARE.herbalist * TAKE.herbalist * share(r, "herbs"), "gathered");
  // Fuel (more in winter) and timber for what is being built.
  const fuel = perDay(pop * TAKE.woodPerHeadYear) * (ctx.season === "winter" ? 1.6 : 0.8);
  const building = s.project ? 1 : 0;
  // Short of wood, people burn and build less from their own land (they buy it in: timberCost).
  take(r, "timber", (fuel + building) * Math.min(1, share(r, "timber") / 0.1), "logged");
}

const share = (r: Region, g: Group): number => (r.cap[g] > 0 ? Math.min(1, r.stock[g] / r.cap[g]) : 0);

function take(r: Region, g: Group, n: number, why: string): void {
  if (n <= 0) return;
  const k = Math.min(r.stock[g], n);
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
function mineDay(realm: Realm, eco: EcologyState, s: Settlement, day: number): void {
  const lv = s.buildings.mine ?? 0;
  if (lv <= 0 && !eco.deposits[s.id]) return;
  const d: Deposit = (eco.deposits[s.id] ??= newDeposit(realm, s));
  if (lv <= 0 || d.ore <= 0) return;
  d.ore = Math.max(0, d.ore - lv * TAKE.oreByLevel);
  if (d.ore < d.start * PROSPECT_AT && d.prospecting === undefined) sendProspectors(realm, eco, s, d, day);
  if (d.ore <= 0) {
    d.closed = day;
    tally(realm, "mines_worked_out");
    realmNews(realm, day, s.id, "mine", `The mine at ${s.name} is worked out: the last of the ore is gone, and the miners must find other work.`, 5, [s.name]);
  }
}

export function sendProspectors(realm: Realm, eco: EcologyState, s: Settlement, d: Deposit, day: number): void {
  d.prospecting = day;
  eco.prospects.push({ site: s.id, day, why: `the mine at ${s.name} is running low` });
  tally(realm, "prospects");
  realmNews(realm, day, s.id, "mine", `The ore in ${s.name}'s mine is running low; its prospectors have gone out into the ${s.terrain === "hills" ? "hills" : "country round about"} looking for more.`, 4, [s.name]);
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
  return GROUPS.map((g) => `${g.replace("_", " ")} ${Math.round(r.stock[g])}/${Math.round(r.cap[g])}`).join(", ");
}
