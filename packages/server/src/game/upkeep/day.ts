import { CLASS_RANK, type SocialClass } from "@garden-of-eden/shared";
import { knob } from "../../catalog/tuning.js";
import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { temperOf } from "../chatter/person.js";
import { addGrievance } from "../chatter/grievance.js";
import { unitFor } from "../dice.js";
import { recordLifeEvent } from "../people/events.js";
import type { LifeCtx } from "../people/step.js";
import { atWar, KIND_SCALE } from "../realm/economy.js";
import { addDeed, addRenown } from "../realm/figures.js";
import { crowding } from "../realm/houses.js";
import { sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { Figure, Realm, Settlement } from "../realm/types.js";
import { worksMod } from "../office/posts.js";
import { perDay, seasonOf } from "../weather.js";
import { careOf, FILTHY, squalorOf, SQUALID } from "./model.js";

/**
 * N71's day: the realm's step keeps or wears every place (`careRealmDay`, after the economy, so it spends what is left once the
 * buildings and the watch are paid), and a place's own day (`upkeepSiteDay`, rows only) has its back lanes robbed and its people
 * holding the neglect against the head.
 */

/** Copper a day, before the size of the place (`KIND_SCALE`), that keeps a place's streets, drains and roofs in full repair. */
export const CARE_COST = knob("upkeep.care_cost", 3, [0, 12], "N71's day: the realm's step keeps or wears every place (`careRealmDay`, after the economy, so it spends what is left once the buildings and the watch are paid), and a place's own day (`upkeepSiteDay`, rows only) has its back lanes...", { int: true });
/** Points of care a day that full spending buys (less as the head spends less). */
export const PUBLIC_CARE = knob("upkeep.public_care", 0.6, [0, 1], "Points of care a day that full spending buys (less as the head spends less).");
/** Points a day its own people keep up at prosperity 50 (sweeping their doorsteps, patching their roofs), more when doing well. */
export const RESIDENT_CARE = knob("upkeep.resident_care", 0.25, [0, 1], "Points a day its own people keep up at prosperity 50 (sweeping their doorsteps, patching their roofs), more when doing well.");
/**
 * How much harder its people work at it as it goes dirty (times `RESIDENT_CARE` at full squalor): neighbours clear the drain that floods
 * their own doorsteps and carry off the heap at the end of the lane. Labour, not coin, so a poor place does it too. A greedy head who
 * spends little no longer lets a place go to filth on that alone (N71's `care-band`); a broke and shrinking one still goes. Neighbours
 * in a hamlet or a village keep their own lane; in a town or a city nobody owns the street, and the rally is weaker.
 */
export const RALLY: Record<Settlement["kind"], number> = { hamlet: 3, village: 3, town: 1.2, city: 1.2, capital: 1.2 };
/** Under this much food a place's head keeps back enough coin to buy grain (`FOOD_RESERVE` coppers a head) before paying for streets. */
export const FOOD_FIRST = knob("upkeep.food_first", 45, [0, 180], "Under this much food a place's head keeps back enough coin to buy grain (`FOOD_RESERVE` coppers a head) before paying for streets.", { int: true });
export const FOOD_RESERVE = knob("upkeep.food_reserve", 4, [0, 16], "FOOD_RESERVE in game/upkeep/day.ts", { int: true });
/** Points a day an uncrowded place wears in a mild season. */
export const WEAR = knob("upkeep.wear", 0.6, [0, 10], "Points a day an uncrowded place wears in a mild season.");
/** A raid tramples, burns and loots: points lost on the day. */
export const RAID_WEAR = knob("upkeep.raid_wear", 6, [0, 50], "A raid tramples, burns and loots: points lost on the day.");
/** Twice a year, the well-off residents of a place that has gone dirty pay for a street or a drain. */
export const DONATE_EVERY = knob("upkeep.donate_every", 24, [0, 96], "Twice a year, the well-off residents of a place that has gone dirty pay for a street or a drain.", { int: true });
/** Under this, a donor steps in: they keep a place from the worst, not from going dirty. */
export const DONATE_BELOW = knob("upkeep.donate_below", 45, [0, 180], "Under this, a donor steps in: they keep a place from the worst, not from going dirty.", { int: true });
/** The most a gift pays for, in days of the place's full works. */
export const DONATE_DAYS = knob("upkeep.donate_days", 8, [0, 32], "The most a gift pays for, in days of the place's full works.", { int: true });

/** Points worn on a day: more crowded, more worn; more in winter; a raid; war. */
export function wearOf(realm: Realm, s: Settlement, day: number): number {
  const crowd = Math.max(0, Math.min(1.5, crowding(s) - 1));
  // A hamlet is a handful of houses on one lane, with little traffic to wear it: half a place's wear (ten-year runs had the realm's
  // filthy places mostly hamlets, most of them new-founded and poor: 22 of 26 in seed 7, past N71's third).
  let w = WEAR() * (1 + crowd) * (s.kind === "hamlet" ? 0.5 : 1);
  if (seasonOf(day) === "winter") w *= 1.25;
  if (s.lastRaided === day) w += RAID_WEAR();
  if (atWar(realm, s)) w += 0.15;
  return w;
}

/** How much of what the place needs its head will spend: a generous head all of it, a greedy one little; nobody at the head, a little. */
export function headWill(realm: Realm, s: Settlement): number {
  const head = s.leader ? realm.figures[s.leader] : undefined;
  if (!head?.alive) return 0.35;
  return Math.max(0.15, Math.min(1, 1.15 - head.greed));
}

/** Copper a day the place's works would cost in full (a good steward or clerk spends less for the same: N69's `worksMod`). */
export const careCost = (realm: Realm, s: Settlement): number => CARE_COST() * KIND_SCALE[s.kind] * worksMod(realm, s);

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** One day of upkeep for every place. */
export function careRealmDay(realm: Realm, day: number): void {
  if (!config.society.upkeep) return;
  const donors = day % DONATE_EVERY() === 5 ? donorsByHome(realm) : null;
  for (const s of Object.values(realm.settlements)) {
    if (s.abandoned || s.way || s.fallen) continue;
    const before = careOf(s);
    // The head's spending: what the place needs, by their will, out of what the coffers hold above a small reserve.
    const full = careCost(realm, s);
    // Bread before cobbles: a place short of food keeps back coin for grain and fields (economy's famine relief wants coffers above its
    // people's number, and new farms cost more than a season of street money). Spending every copper above a small reserve on the
    // streets left hungry places, other peoples' above all, unable ever to buy grain or build a farm (N22's food-band).
    const want = before >= 98 ? 0 : Math.round(full * headWill(realm, s));
    const spare = Math.max(0, s.treasury - Math.round(s.population * (s.food < FOOD_FIRST() ? FOOD_RESERVE() : 0.5)));
    const spent = want > 0 && spare > 0 ? sink(realm, `s:${s.id}`, Math.min(want, spare), "street upkeep", undefined, day) : 0;
    const publicCare = full > 0 ? PUBLIC_CARE() * Math.min(1, spent / full) : 0;
    const ownCare = RESIDENT_CARE() * (Math.max(0.3, Math.min(1.5, s.prosperity / 50)) + RALLY[s.kind] * squalorOf(s));
    let care = clamp(before + publicCare + ownCare - wearOf(realm, s, day));
    // A resident with coin and a conscience pays for a street or a drain.
    if (donors && care < DONATE_BELOW()) care = clamp(care + donate(realm, s, donors.get(s.id) ?? [], full, day));
    s.care = Math.round(care * 100) / 100;
    news(realm, s, day, spent, want);
  }
}

/** The living, well-off figures of each place, once a donation day. */
function donorsByHome(realm: Realm): Map<string, Figure[]> {
  const m = new Map<string, Figure[]>();
  for (const f of Object.values(realm.figures)) {
    if (!f.alive || !f.home || f.away || f.role === "beast" || f.role === "bandit" || f.wealth < 200 || f.greed >= 0.55) continue;
    let list = m.get(f.home);
    if (!list) m.set(f.home, (list = []));
    list.push(f);
  }
  return m;
}

/** The best-placed donor pays a tenth of their purse (no more than `DONATE_DAYS` of full works); returns the points it buys. */
function donate(realm: Realm, s: Settlement, candidates: Figure[], full: number, day: number): number {
  const d = candidates.filter((f) => f.id !== s.leader).sort((a, b) => b.wealth * (1 - b.greed) - a.wealth * (1 - a.greed) || a.id.localeCompare(b.id))[0];
  if (!d || full <= 0) return 0;
  const gift = sink(realm, `p:${d.id}`, Math.min(Math.round(d.wealth * 0.1), Math.round(full * DONATE_DAYS())), `paid to mend the streets of ${s.name}`, undefined, day);
  if (gift <= 0) return 0;
  addRenown(d, 1);
  addDeed(d, `paid to mend the streets of ${s.name}`);
  realmNews(realm, day, s.id, "building", `${d.name} paid ${gift} copper to mend the streets of ${s.name}.`, 1, [d.name, s.name], { why: "the place was going to ruin and the coffers did not mend it" });
  return (gift / full) * PUBLIC_CARE();
}

/** Falling filthy is news, and so is a place that cleans itself up again. */
function news(realm: Realm, s: Settlement, day: number, spent: number, want: number): void {
  const care = careOf(s);
  if (care < FILTHY() && s.careLow === undefined) {
    s.careLow = day;
    const head = s.leader ? realm.figures[s.leader] : undefined;
    const why = head?.alive && head.greed > 0.7 ? `${head.name} keeps the coin and spends none on the streets` : spent < want ? "the coffers are bare" : "too many people for the streets to bear";
    realmNews(realm, day, s.id, "neglect", `The streets of ${s.name} have gone to filth: refuse in the lanes, drains choked, and thieves after dark.`, 2, [s.name], { why, ...(head?.alive ? { people: [head.id] } : {}) });
  } else if (care >= SQUALID() && s.careLow !== undefined) {
    delete s.careLow;
    realmNews(realm, day, s.id, "building", `${s.name} has cleaned and mended its streets.`, 1, [s.name]);
  }
}

// ---- A place's own day: robbery in the lanes, and the neglect held against the head ----

/** Robberies a desperate, not over-honest neighbour makes a year in a place at full squalor. */
export const ROBBERIES_A_YEAR = knob("upkeep.robberies_a_year", 3, [0, 12], "---- A place's own day: robbery in the lanes, and the neglect held against the head ---- Robberies a desperate, not over-honest neighbour makes a year in a place at full squalor.", { int: true });
/** Most robberies a place has in a day. */
export const MAX_ROBBERIES = knob("upkeep.max_robberies", 3, [0, 12], "Most robberies a place has in a day.", { int: true });
/** Robbery begins under this care: a little dirt doesn't make thieves. */
export const ROBBERY_BELOW = knob("upkeep.robbery_below", 40, [0, 160], "Robbery begins under this care: a little dirt doesn't make thieves.", { int: true });
/** Every so many days, the chance per grown commoner, at full squalor, of holding the neglect against the head (N56 counts these). */
export const NEGLECT_EVERY = knob("upkeep.neglect_every", 4, [0, 16], "Every so many days, the chance per grown commoner, at full squalor, of holding the neglect against the head (N56 counts these).", { int: true });
export const NEGLECT_WRONG = knob("upkeep.neglect_wrong", 0.02, [0, 1], "Every few days, the chance per grown commoner, at full squalor, of holding the neglect against the head.");

const rankOf = (r: Pick<PersonRow, "cls">) => CLASS_RANK[r.cls as SocialClass] ?? 2;
const LOW = new Set(["commoner", "serf"]);
const HIGH = new Set(["noble", "royal", "gentry"]);

export function upkeepSiteDay(ctx: LifeCtx, site: string, day: number): { robbed: number; caught: number; aggrieved: number } {
  const out = { robbed: 0, caught: 0, aggrieved: 0 };
  if (!config.society.upkeep) return out;
  const { realm, store } = ctx;
  const s = realm.settlements[site];
  if (!s || s.abandoned || s.fallen) return out;
  const squalor = squalorOf(s);
  if (squalor <= 0) return out;
  const robbing = careOf(s) < ROBBERY_BELOW();
  const grieving = config.chatter && day % NEGLECT_EVERY() === 1 && !!s.leader && !!realm.figures[s.leader]?.alive;
  if (!robbing && !grieving) return out;
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && r.job !== "child" && !r.captive);
  if (robbing) robberies(ctx, s, rows, squalor, day, out);
  if (grieving) {
    for (const r of rows) {
      if (r.job === "guard" || HIGH.has(r.cls)) continue;
      if (unitFor(realm.seed, "neglect-wrong", r.id, day) >= NEGLECT_WRONG() * squalor) continue;
      if (addGrievance(store, { who: r.id, against: s.leader!, cause: `neglect:${site}:${day}`, weight: 0.12, day })) out.aggrieved++;
    }
  }
  return out;
}

/** The poor and not over-honest rob their better-off neighbours in the dark lanes; the watch sees some of it (then it's for the law). */
function robberies(ctx: LifeCtx, s: Settlement, rows: PersonRow[], squalor: number, day: number, out: { robbed: number; caught: number }): void {
  const { realm, store } = ctx;
  const guards = rows.filter((r) => r.job === "guard");
  const victims = rows.filter((r) => r.job !== "guard" && rankOf(r) >= 2);
  if (victims.length === 0) return;
  const watch = Math.min(0.5, (guards.length / Math.max(1, rows.length)) * 8);
  const chance = perDay(ROBBERIES_A_YEAR()) * squalor;
  for (const r of rows) {
    if (out.robbed + out.caught >= MAX_ROBBERIES()) break;
    if (!LOW.has(r.cls) || r.faction || r.job === "guard") continue;
    if (unitFor(realm.seed, "rob", r.id, day) >= chance) continue;
    if (temperOf(r).honesty >= 0.4) continue;
    const v = victims[Math.floor(unitFor(realm.seed, "rob-who", r.id, day) * victims.length)]!;
    if (v.id === r.id) continue;
    const guard = guards[Math.floor(unitFor(realm.seed, "rob-guard", r.id, day) * Math.max(1, guards.length))];
    const why = `the lanes of ${s.name} have gone to ruin`;
    if (guard && unitFor(realm.seed, "rob-seen", r.id, day) < watch) {
      recordLifeEvent(realm, store, { kind: "theft-caught", actor: r.id, target: v.id, site: s.id, day, key: `${r.id}:${v.id}:robbery`, details: `${r.name} was caught robbing ${v.name} in a dark lane`, importance: 3, witnesses: [guard.id], why });
      out.caught++;
    } else {
      recordLifeEvent(realm, store, { kind: "theft", actor: r.id, target: v.id, site: s.id, day, key: `${r.id}:${v.id}:robbery`, details: `${r.name} robbed ${v.name} in a dark lane`, importance: 3, why });
      addGrievance(store, { who: v.id, against: r.id, cause: `robbery:${day}`, weight: 0.08, day });
      out.robbed++;
    }
  }
}
