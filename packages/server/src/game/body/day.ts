import type { SocietyRow } from "@garden-of-eden/shared";
import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { knob } from "../../catalog/tuning.js";
import { formatMoney } from "../money.js";
import { mint } from "../realm/ledger.js";
import type { Realm, Settlement } from "../realm/types.js";
import { consume, LOW, MEALS, needsOf, needsWords, warmth } from "../road/needs.js";
import type { SavedWorld } from "../save.js";
import { priceOf, stockOf, takeStock } from "../trade/model.js";
import { seasonOf, weatherOn, whereOf } from "../weather.js";

/**
 * A body and a purse (N113). In a place the player used to be fed and rested by being there. Now the clock runs for them as it does for
 * everyone else:
 * - **Meals.** Twice a day they sit down to bread and ale at the place's own prices, out of the place's own market. With no coin they eat
 *   what is in the pack, then at the church's table where there is one, and else go hungry. Where there is no bread, nobody sells them any.
 * - **A bed.** Waiting through the night is sleeping: at home if they have a house here, at the inn for its price if they can pay it, and
 *   else rough, under a cart. A night rough gives half a night's rest, and it is cold.
 * - **Warmth.** Out of doors in winter, in snow, or on a wet night in spring or autumn they grow cold, slower in a warm cloak. A fire, a
 *   room or a bed warms them. Cold slows the step and spoils the hand; frozen, it costs blood, though never the last of it.
 * - **A light.** A lantern with oil in it burns from dusk to dawn while they are up, and is drawn. Without one the dark road is slow going.
 *
 * Nothing here asks the player for anything: like the townsfolk, they do what a person would. What it costs is coin, and being without it.
 */
export type BodyHours = "awake" | "idle" | "sleep" | "bed";

export const BODY = {
  food: knob("body.food_fall", 2.2, [0, 12], "Food the player loses an hour in a place."),
  water: knob("body.water_fall", 3, [0, 12], "Water the player loses an hour in a place."),
  rest: knob("body.rest_fall", 3.2, [0, 12], "Rest the player loses an hour awake in a place."),
  chill: knob("body.chill", 5, [0, 30], "Warmth lost an hour out of doors for each step of cold."),
  bed: knob("body.bed", 6, [0, 60], "Copper for a night in the inn's common room (a room of their own costs what the innkeeper asks)."),
  dark: knob("body.dark", 1.3, [1, 3], "How much longer a step takes on the road after dark with no light."),
};

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const nightHour = (h: number): boolean => h >= 22 || h < 6;
export const darkHour = (h: number): boolean => h >= 20 || h < 5;

/** How cold it is out of doors, in steps: 0 mild, 1 a wet night in autumn, 4 a snowstorm in a winter night. */
export function chillOf(world: object, day: number, hour: number): number {
  const season = seasonOf(day);
  const w = weatherOn(day, whereOf(world));
  const base = season === "winter" ? 1.5 : 0;
  const wet = w === "snow" ? 1.2 : w === "storm" ? 1 : w === "rain" ? 0.6 : 0;
  const night = darkHour(hour) ? 0.8 : 0;
  const c = base + wet + night;
  return season === "summer" ? 0 : c < 1 ? 0 : c;
}

const cloaked = (p: PlayerState): boolean => Object.keys(p.inventory).some((k) => k.startsWith("warm cloak") && (p.inventory[k] ?? 0) > 0);
export const hasLantern = (p: PlayerState): boolean => Object.keys(p.inventory).some((k) => k.startsWith("lantern") && (p.inventory[k] ?? 0) > 0);

/** Is the player's lantern alight now: after dark, out of doors, with oil in it or in the pack? */
export function lit(world: Pick<SavedWorld, "player" | "hour">): boolean {
  const p = world.player;
  return config.society.body && darkHour(world.hour) && !p.inside && hasLantern(p) && ((p.roadNeeds?.oil ?? 0) > 0 || (p.inventory["lamp oil"] ?? 0) > 0);
}

/** How much longer the dark makes a step on the road: 1 by day or with a light. */
export const darkSlow = (world: Pick<SavedWorld, "player" | "hour">): number => (config.society.body && darkHour(world.hour) && !lit(world) ? BODY.dark() : 1);

/** What a plain meal costs here now: bread and ale at the market's prices. */
export const mealPrice = (realm: Realm, site: string): number => Math.max(1, Math.round((priceOf(realm, site, "bread") + priceOf(realm, site, "ale")) / 2));
/** A bed at the inn costs more where the times are dear (its bread is). */
export const bedPrice = (realm: Realm, site: string): number => Math.max(1, Math.round(BODY.bed() * Math.min(2, Math.max(0.7, priceOf(realm, site, "bread") / 4))));

const breadHere = (realm: Realm, s: Settlement): boolean => stockOf(realm, s.id, "bread") + stockOf(realm, s.id, "flour") >= 0.05 || s.food >= 3;
const innHere = (s: Settlement): boolean => (s.buildings.inn ?? 0) > 0;

interface Host {
  world: SavedWorld;
  site(): string;
}

/** The player pays the place: the coin is the place's from then on. */
function pay(realm: Realm, p: PlayerState, site: string, coin: number, why: string): void {
  p.money -= coin;
  mint(realm, `s:${site}`, coin, why);
}

/** Sit down to a meal: bought, or from the pack, or at the church's table. Returns whether they ate, and a line. */
export function meal(world: SavedWorld, s: Settlement, minute: number): { ate: boolean; line: string } {
  const realm = world.realm!;
  const p = world.player;
  const n = needsOf(p, minute);
  const cost = mealPrice(realm, s.id);
  const bread = breadHere(realm, s);
  if (bread && p.money >= cost) {
    pay(realm, p, s.id, cost, "a traveller's meal");
    takeStock(realm, s.id, "bread", 0.02);
    takeStock(realm, s.id, "ale", 0.02);
    n.food = clamp(n.food + 45);
    n.water = clamp(n.water + 55);
    return { ate: true, line: `You eat bread and drink ale, for ${formatMoney(cost)}.` };
  }
  // The well is free.
  n.water = clamp(Math.max(n.water, 80));
  const own = Object.keys(MEALS).find((k) => MEALS[k]![0] >= 12 && (p.inventory[k] ?? 0) > 0);
  if (own) {
    consume(p, own, minute);
    return { ate: true, line: `You eat your own ${own}, and drink at the well.` };
  }
  if (bread && (s.buildings.temple ?? 0) > 0) {
    n.food = clamp(n.food + 22);
    takeStock(realm, s.id, "bread", 0.01);
    return { ate: true, line: "With no coin for a meal, you eat thin soup at the church's table." };
  }
  return { ate: false, line: bread ? "You have no coin for a meal." : `There is no bread to be had in ${s.name}.` };
}

/** Where they sleep tonight, paid for if it is to be paid for. */
function findBed(world: SavedWorld, s: Settlement, night: number, minute: number): string {
  const realm = world.realm!;
  const p = world.player;
  const n = needsOf(p, minute);
  if (p.home?.site === s.id) {
    n.bed = { night, kind: "own" };
    return "You sleep under your own roof.";
  }
  const cost = bedPrice(realm, s.id);
  if (innHere(s) && p.money >= cost) {
    pay(realm, p, s.id, cost, "a traveller's bed");
    n.bed = { night, kind: "inn" };
    return `You take a bed in the common room of the inn, for ${formatMoney(cost)}.`;
  }
  n.bed = { night, kind: "rough" };
  return innHere(s) ? `The inn wants ${formatMoney(cost)} for a bed. You sleep rough, under a cart.` : `There is no inn in ${s.name}. You sleep rough, in the straw of a byre.`;
}

/**
 * The player's body lives the hours that have just passed (from `from`): awake and about, waiting (`idle`), waiting long enough to sleep
 * the nights (`sleep`), or in a room already paid for (`bed`). On the road only the cold is counted here (the rest goes by the distance,
 * road/needs.ts). Returns the lines worth saying: a meal is said once a day at most.
 */
export function bodyHours(h: Host, from: { day: number; hour: number }, hours: number, how: BodyHours): string[] {
  const world = h.world;
  const realm = world.realm;
  if (!config.society.body || !realm || hours <= 0) return [];
  const p = world.player;
  const s = realm.settlements[h.site()];
  const out: string[] = [];
  const kept = !!p.chapter; // Held: the holder feeds them, badly.
  let said = false;
  for (let i = 0; i < Math.min(hours, 24 * 60); i++) {
    const hour = (from.hour + i) % 24;
    const day = from.day + Math.floor((from.hour + i) / 24);
    const at = (day - 1) * 24 + hour;
    const minute = at * 60;
    const n = needsOf(p, minute);
    const asleep = how === "bed" || (how === "sleep" && nightHour(hour));
    const before = needsWords(n);
    // ---- a light ----
    if (!asleep && darkHour(hour) && !p.inside && hasLantern(p)) {
      if ((n.oil ?? 0) <= 0 && (p.inventory["lamp oil"] ?? 0) > 0) {
        p.inventory["lamp oil"]! -= 1;
        if (p.inventory["lamp oil"] === 0) delete p.inventory["lamp oil"];
        n.oil = 10;
      }
      if ((n.oil ?? 0) > 0) {
        n.oil = n.oil! - 1;
        if (n.oil === 0 && !p.inventory["lamp oil"]) out.push("Your lantern gutters and goes out: there's no more oil.");
      }
    }
    if (!p.road && s) {
      // ---- food and drink ----
      n.food = clamp(n.food - BODY.food() * (asleep ? 0.5 : 1));
      n.water = clamp(n.water - BODY.water() * (asleep ? 0.5 : 1));
      if (kept) {
        n.food = Math.max(n.food, 30);
        n.water = Math.max(n.water, 40);
      } else if (!asleep && hour >= 7 && hour <= 21 && (n.food < 45 || n.water < 35 || ((hour === 8 || hour === 19) && n.food < 78)) && at - (n.ate ?? -99) >= 3) {
        const r = meal(world, s, minute);
        n.ate = at;
        if (!said || !r.ate) out.push(r.line);
        said = true;
      }
      // ---- a bed ----
      const night = hour >= 22 ? day : day - 1;
      if (how === "bed") n.bed = { night, kind: "inn" };
      else if (asleep && !kept && n.bed?.night !== night) out.push(findBed(world, s, night, minute));
      const rough = kept || n.bed?.kind === "rough";
      if (asleep) n.rest = rough ? Math.max(n.rest, Math.min(60, n.rest + 6)) : clamp(n.rest + 12);
      else n.rest = clamp(n.rest - BODY.rest() * (how === "idle" || how === "sleep" ? 0.6 : 1));
    }
    // ---- the cold ----
    const cold = chillOf(world, day, hour);
    const indoors = !p.road && (!!p.inside || (asleep ? n.bed?.kind !== "rough" : how !== "awake"));
    if (cold > 0 && !indoors) {
      // Between houses there is some shelter from the wind; under a cart in the straw, more.
      const k = (p.road ? 1 : asleep ? 0.45 : 0.7) * (cloaked(p) ? 0.45 : 1);
      n.warm = clamp(warmth(n) - BODY.chill() * cold * k);
    } else n.warm = clamp(warmth(n) + (indoors ? 30 : 12));
    // ---- what it does to them ----
    if (!p.road) {
      const bad = (n.food <= 0 ? 1 : 0) + (n.warm <= 0 ? 1 : 0);
      if (bad > 0 && p.hp > 1) p.hp = Math.max(1, p.hp - bad);
    } else if (n.warm <= 0 && p.hp > 1) p.hp = Math.max(1, p.hp - 1);
    const words = needsWords(n);
    if (words && words !== before && !asleep) out.push(`You are ${words}.`);
    n.at = minute + 60;
  }
  // A long wait says each thing once.
  return [...new Set(out)];
}

/** A stretch of a journey told in one go: from minute to minute, how far the wind gets at them (0: under a roof), and how far along they are. */
export interface ColdSpan {
  t0: number;
  t1: number;
  wind: number;
  d0?: number;
  d1?: number;
}

/** Warmth below which a traveller stops of their own accord. */
const STOPS_COLD = 15;

/**
 * The cold of a journey the clock runs through in one go (N120): fast travel and the coach. The same hours as on foot (`bodyHours`): out in
 * the wind they lose warmth, under a roof they win it back. With `dry` nothing changes: it gives the warmth at the end and how far they get
 * before they are too cold to go on (when they set out warm enough to have a choice).
 */
export function travelCold(world: SavedWorld, spans: readonly ColdSpan[], o: { dry?: boolean } = {}): { warm: number; lost: number; stopAt?: number; lines: string[] } {
  const p = world.player;
  const first = spans[0];
  if (!config.society.body || !first) return { warm: 100, lost: 0, lines: [] };
  const n = needsOf(p, first.t0);
  let warm = warmth(n);
  let lowest = warm;
  let lost = 0;
  let stopAt: number | undefined;
  const mayStop = warm >= STOPS_COLD;
  for (const s of spans) {
    for (let t = s.t0; t < s.t1; t += 60) {
      const h = Math.min(60, s.t1 - t) / 60;
      const cold = s.wind > 0 ? chillOf(world, Math.floor(t / 1440) + 1, Math.floor((t % 1440) / 60)) : 0;
      warm = cold > 0 ? clamp(warm - BODY.chill() * cold * s.wind * (cloaked(p) ? 0.45 : 1) * h) : clamp(warm + (s.wind > 0 ? 12 : 30) * h);
      if (warm <= 0) lost += h;
      lowest = Math.min(lowest, warm);
      if (mayStop && stopAt === undefined && warm < STOPS_COLD && s.d0 !== undefined && s.d1 !== undefined) stopAt = s.d0 + ((s.d1 - s.d0) * Math.min(s.t1 - s.t0, t + 60 - s.t0)) / Math.max(1, s.t1 - s.t0);
    }
  }
  const blood = Math.min(Math.round(lost), Math.max(0, p.hp - 1));
  if (!o.dry) {
    n.warm = Math.round(warm * 10) / 10;
    p.hp -= blood;
  }
  const lines: string[] = [];
  if (blood > 0) lines.push(`The cold gets into you and stays there (−${blood} HP).`);
  else if (lowest < LOW && warm >= LOW) lines.push("There were hours when you couldn't feel your feet. It passes, indoors.");
  if (warm < LOW) lines.push(`You are ${warm < 5 ? "frozen to the bone" : "cold"}.`);
  return { warm, lost: blood, ...(stopAt !== undefined ? { stopAt } : {}), lines };
}

// ---------- what they can do about it, for the panel ----------

export const BODY_OPS = new Set(["body-eat", "body-fire", "body-buy"]);
const WARES: Record<string, (realm: Realm, site: string) => number> = {
  "warm cloak": (r, s) => Math.round(priceOf(r, s, "cloth") * 6 + priceOf(r, s, "wool") * 4),
  lantern: (r, s) => Math.round(priceOf(r, s, "iron") * 4),
  "lamp oil": (r, s) => Math.max(1, Math.round(priceOf(r, s, "oil") * 2)),
};
const TAKES = { "warm cloak": "cloth", lantern: "iron", "lamp oil": "oil" } as const;

/** How the player is, in words, and what they could do about it here. */
export function bodyRows(world: SavedWorld, site: string): SocietyRow[] {
  const realm = world.realm;
  const s = realm?.settlements[site];
  const p = world.player;
  if (!config.society.body || !realm || !s || p.road || p.chapter) return [];
  const n = needsOf(p, ((world.day - 1) * 24 + world.hour) * 60);
  const rows: SocietyRow[] = [];
  const cost = mealPrice(realm, site);
  const bread = breadHere(realm, s);
  const act = (op: string, label: string, args: Record<string, string>, why: string, enabled = true) => ({ id: `${op}:${Object.values(args).join(":")}`, label, op, args, enabled, why });
  const bed = p.home?.site === site ? "You have your own bed here." : !innHere(s) ? "There is no inn here: a night's wait is a night in the straw." : `A bed at the inn is ${formatMoney(bedPrice(realm, site))} a night.`;
  rows.push({
    text: `You are ${needsWords(n) ?? "fed, rested and warm"}. ${bread ? `A meal here is ${formatMoney(cost)}.` : `There is no bread to be had in ${s.name}.`} ${bed}`,
    actions: [
      act("body-eat", "Eat now", {}, n.food > 85 ? "You're full" : "Bread and ale; or what you have, if you have no coin", n.food <= 85),
      ...(warmth(n) < 80 ? [act("body-fire", "Sit by a fire (1 hour)", {}, innHere(s) ? "The inn's hearth is free to those who sit quiet" : "Someone lets you in to their hearth")] : []),
    ],
  });
  const wares = Object.keys(WARES).filter((k) => (k === "warm cloak" ? !cloaked(p) && seasonOf(world.day) !== "summer" : k === "lantern" ? !hasLantern(p) : hasLantern(p) && (p.inventory["lamp oil"] ?? 0) < 3));
  if (s.kind !== "hamlet" && wares.length > 0)
    rows.push({
      text: "Against the cold and the dark, at the market's stalls:",
      actions: wares.map((k) => {
        const c = WARES[k]!(realm, site);
        const has = stockOf(realm, site, TAKES[k as keyof typeof TAKES]) >= 0.3;
        return act("body-buy", `Buy ${k === "lamp oil" ? "lamp oil" : `a ${k}`} (${formatMoney(c)})`, { item: k }, !has ? "None to be had here today" : p.money < c ? `You need ${formatMoney(c)}` : k === "warm cloak" ? "Worn over everything: the cold bites half as fast" : k === "lantern" ? "Lit after dark while there is oil: the road is easier, and you can be seen" : "Ten hours of light", has && p.money >= c);
      }),
    });
  return rows;
}

export function bodyAct(world: SavedWorld, site: string, op: string, args: Record<string, unknown>): { ok: boolean; lines: string[]; hours?: number } {
  const realm = world.realm;
  const s = realm?.settlements[site];
  const p = world.player;
  if (!config.society.body || !realm || !s || p.road) return { ok: false, lines: ["Not here."] };
  const at = (world.day - 1) * 24 + world.hour;
  const n = needsOf(p, at * 60);
  if (op === "body-eat") {
    if (n.food > 85) return { ok: false, lines: ["You couldn't eat another bite."] };
    const r = meal(world, s, at * 60);
    if (r.ate) n.ate = at;
    return { ok: r.ate, lines: [r.line] };
  }
  if (op === "body-fire") {
    n.warm = 100;
    return { ok: true, lines: ["You sit by the fire until you can feel your hands again."], hours: 1 };
  }
  const item = String(args.item ?? "");
  const cost = WARES[item]?.(realm, site);
  const good = TAKES[item as keyof typeof TAKES];
  if (cost === undefined || !good || s.kind === "hamlet") return { ok: false, lines: ["Nobody sells that here."] };
  if (p.money < cost) return { ok: false, lines: [`That costs ${formatMoney(cost)}.`] };
  if (stockOf(realm, site, good) < 0.3) return { ok: false, lines: ["There's none to be had here today."] };
  takeStock(realm, site, good, 0.3);
  pay(realm, p, site, cost, `${item} sold to a traveller`);
  p.inventory[item] = (p.inventory[item] ?? 0) + 1;
  return { ok: true, lines: [`You buy ${item === "lamp oil" ? "a jar of lamp oil" : `a ${item}`} for ${formatMoney(cost)}.`] };
}

/** How the player is for the head of the screen: the four numbers, and words when something is wrong. */
export function bodyView(world: SavedWorld): { food: number; water: number; rest: number; warm: number; words: string | null; lit: boolean } | null {
  if (!config.society.body || !world.realm) return null;
  const n = needsOf(world.player, ((world.day - 1) * 24 + world.hour) * 60);
  return { food: Math.round(n.food), water: Math.round(n.water), rest: Math.round(n.rest), warm: Math.round(warmth(n)), words: needsWords(n), lit: lit(world) };
}
