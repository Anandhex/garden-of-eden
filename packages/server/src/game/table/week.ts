import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { coCtx, purseMove, type CoCtx } from "../commons/ctx.js";
import { cultureAt } from "../culture/model.js";
import { dueToday, homeRows, livedIn } from "../liveness/common.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { larderWeek } from "./larder.js";
import { beat, EATERY_WORDS, openHouses, TABLE, tableOn, tablePart, tbUnit, type Eatery, type EateryKind, type PlaceTable } from "./state.js";

const NAMES: Record<EateryKind, readonly string[]> = {
  alehouse: ["The Green Bush", "The Old Barrel", "The Blue Jug", "The Open Door", "The Three Hens", "The Last Furrow", "The Wooden Spoon", "The Thirsty Dog"],
  cookshop: ["The Pie Corner", "The Hot Pot", "The Copper Pan", "The Smoking Chimney", "The Turned Spit", "The Full Bowl", "The Onion", "The Salt Pig"],
  tavern: ["The Vine", "The Three Cups", "The Painted Jug", "The Laughing Fox", "The Moon and Bottle", "The Bishop's Thirst", "The Cork", "The Red Cap"],
  eating_house: ["The Long Table", "The Silver Ladle", "The Goose and Gridiron", "The Peacock", "The White Cloth", "The Carving Knife", "The Pheasant", "The Good Company"],
  coffee_house: ["The Copper Cup", "The Rainbow", "The Quiet Word", "The Brass Pot", "The Penny University", "The Morning News", "The Little Cup"],
};
/** What opens next, in a small place and in a big one. */
const SMALL: readonly EateryKind[] = ["alehouse", "cookshop", "alehouse", "tavern", "cookshop"];
const BIG: readonly EateryKind[] = ["cookshop", "tavern", "alehouse", "eating_house", "cookshop", "alehouse", "tavern"];
/** Trades that cannot also keep a table: they are at a post all day. */
const BUSY = new Set(["guard", "knight", "priest", "acolyte", "innkeeper", "server", "slave", "beggar", "courtier", "royal", "noble"]);
const KEEPS = new Set(["commoner", "artisan", "merchant", "serf"]);
const TERRAIN: Record<string, number> = { coast: 10, valley: 8, plains: 4, forest: 2, lakeland: 9, volcanic: 8, jungle: 7, desert: 3, steppe: 3, mountain: 2 };
/** How far a place must fall below what made its name before it loses it. */
const LAG = 8;

/** How well a place eats, 0..100, from what it is (its people's bent, its land) and how it is doing. */
function eatsWell(realm: Realm, s: Settlement): number {
  return Math.max(0, Math.min(100, tbUnit(realm, "bent", s.id) * 70 + (TERRAIN[s.terrain] ?? 0) + (s.prosperity - 50) * 0.3 + ((s.buildings.market ?? 0) > 0 ? 4 : 0) - (s.food < 25 ? 25 : 0)));
}

/** How many eating places a place of this size keeps, besides its inns. */
export function wanted(s: Pick<Settlement, "kind" | "population">, love: number, households: number): number {
  const base = s.kind === "hamlet" ? (s.population >= 20 ? 1 : 0) : s.kind === "village" ? (s.population >= 180 ? 2 : 1) : s.kind === "town" ? 3 + Math.floor(s.population / 400) : s.kind === "city" ? 7 : 10;
  const more = s.kind === "hamlet" ? 0 : Math.ceil(base * love * TABLE.more());
  return Math.min(TABLE.most(), Math.floor(households / 5), base + more);
}

const first = (name: string): string => name.split(" ")[0]!;

/** Coffee houses (N135): only where there are people with money and time to talk, more where scholars and merchants meet. */
export const coffeeWanted = (s: Pick<Settlement, "kind" | "prosperity" | "calling">): number =>
  s.prosperity < 35 ? 0 : (s.kind === "capital" ? 2 : s.kind === "city" ? 1 : 0) + (s.calling && ["academy", "arcane", "trade", "port", "court"].includes(s.calling) ? 1 : 0);

function open(c: CoCtx, t: PlaceTable): void {
  const { realm, s, day } = c;
  const big = s.kind !== "hamlet" && s.kind !== "village";
  const list = big ? BIG : SMALL;
  const cups = t.houses.filter((h) => h.kind === "coffee_house").length;
  const kind = t.houses.length > 1 && cups < coffeeWanted(s) ? "coffee_house" : list[(t.houses.length - cups) % list.length]!;
  const taken = new Set(t.houses.map((h) => h.lot));
  // A household with someone free to cook. Houses fill a place from the middle outward, so the low numbers are the ones on the busy streets.
  const reach = Math.max(8, Math.ceil(c.households.length * 0.5));
  const h = c.households
    .filter((x) => !taken.has(x.lot) && KEEPS.has(x.head.cls) && x.rows.some((r) => c.adults.includes(r) && !BUSY.has(r.job)))
    .slice(0, reach)
    .sort((a, b) => tbUnit(realm, "opens", s.id, a.lot) - tbUnit(realm, "opens", s.id, b.lot) || a.lot - b.lot)[0];
  if (!h) return;
  const used = new Set(t.houses.map((x) => x.name));
  const free = NAMES[kind].filter((n) => !used.has(n));
  const name = free.length > 0 ? free[Math.floor(tbUnit(realm, "name", s.id, h.lot) * free.length)]! : `${first(h.head.name)}'s ${EATERY_WORDS[kind]}`;
  if (used.has(name)) return;
  t.houses.push({ lot: h.lot, kind, name, keeper: h.head.id, since: day, took: 0 });
  // Those that were always there are no news.
  if (t.week === 0) return;
  c.evt("eatery-opened", h.head.id, `eatery:${s.id}:${h.lot}:${day}`, `${h.head.name} has opened ${name}, ${kind === "alehouse" || kind === "eating_house" ? "an" : "a"} ${EATERY_WORDS[kind]}, in ${s.name}`, 1);
  beat(realm);
}

function close(c: CoCtx, t: PlaceTable, e: Eatery, why: string): void {
  t.houses = t.houses.filter((x) => x !== e);
  const keeper = c.byId.get(e.keeper);
  if (keeper) c.evt("eatery-shut", keeper.id, `eatery-shut:${c.s.id}:${e.lot}:${c.day}`, `${e.name} in ${c.s.name} has shut its door for good: ${why}`, 1);
  beat(c.realm);
}

/** A place's week at table: how well it eats, who opens a door and who shuts one, and what their neighbours spend there. */
export function tableWeek(realm: Realm, store: WorldStore, s: Settlement, rows: PersonRow[], day: number): void {
  const c = coCtx(realm, store, s, rows, day);
  const all = tablePart(realm).places;
  const target = eatsWell(realm, s);
  const cu = cultureAt(realm, s.id);
  const t = (all[s.id] ??= {
    week: 0,
    renown: Math.round(target),
    love: 0,
    dish: cu?.dishes[Math.floor(tbUnit(realm, "dish", s.id) * cu.dishes.length)] ?? "meat pie",
    drink: cu?.drinks[Math.floor(tbUnit(realm, "drink", s.id) * cu.drinks.length)] ?? "ale",
    houses: [],
  });
  // A name for good food is made and lost slowly.
  if (t.week > 0) t.renown = Math.round((t.renown + (target - t.renown) * 0.1) * 10) / 10;
  const was = t.love;
  const step = (at: number, had: boolean) => t.renown >= at - (had ? LAG : 0);
  t.love = step(TABLE.famous(), was === 2) ? 2 : step(TABLE.fond(), was >= 1) ? 1 : 0;
  if (t.week > 0 && t.love === 2 && was < 2) realmNews(realm, day, s.id, "life", `${s.name} is spoken of for its ${t.dish}: people come over the hill to eat there.`, 2, [s.name]);

  // Whoever lives there keeps it: the head of the house now, or it is shut when the house stands empty.
  for (const e of [...t.houses]) {
    const h = c.households.find((x) => x.lot === e.lot);
    if (!h) close(c, t, e, "nobody lives there now");
    else e.keeper = h.head.id;
  }
  // In a hungry place there is nothing to sell; they open again when the stores fill.
  for (const e of t.houses) {
    if (s.food < TABLE.hungry()) e.shut ??= day;
    else if (s.food >= TABLE.hungry() + 8) delete e.shut;
  }
  const n = wanted(s, t.love, c.households.length) + coffeeWanted(s);
  if (t.week === 0) for (let k = t.houses.length; k < n; k++) open(c, t);
  else if (t.houses.length < n && s.food >= TABLE.hungry() + 8) open(c, t);
  else if (t.houses.length > n + 1) close(c, t, [...t.houses].sort((a, b) => a.took - b.took || b.since - a.since || a.lot - b.lot)[0]!, "too few came");

  // What the neighbours leave at the table goes from their purse to the keeper's.
  const doors = openHouses(t);
  for (const e of t.houses) e.took = 0;
  if (doors.length > 0) {
    for (const h of c.households) {
      if ((c.purseOf(h.key)?.coin ?? 0) < 8 || tbUnit(realm, "eats-out", h.key, day) > 0.35 + 0.15 * t.love) continue;
      const e = doors[Math.floor(tbUnit(realm, "where", h.key, day) * doors.length)]!;
      if (e.lot !== h.lot) e.took += purseMove(c, h.key, `hh:${s.id}:${e.lot}`, TABLE.spend());
    }
  }
  t.week = day;
  // What the households themselves have in the house (N128).
  larderWeek(c);
}

/** The realm's day at table: each place on its own day of the week. */
export function tableDay(realm: Realm, store: WorldStore, day: number): void {
  if (!tableOn()) return;
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length > 0) tableWeek(realm, store, s, rows, day);
  }
}

/** The place the player is in has its eating places from the first hour, not from its first week. */
export function tableHere(realm: Realm, store: WorldStore, site: string, day: number): void {
  const s = realm.settlements[site];
  if (!tableOn() || !s || s.abandoned || s.fallen || s.way || tablePart(realm).places[site]) return;
  const rows = homeRows(realm, store, site, day);
  if (rows.length > 0) tableWeek(realm, store, s, rows, day);
}
