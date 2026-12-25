import type { SocietyAction } from "@garden-of-eden/shared";
import { knob } from "../../catalog/tuning.js";
import { siteMap, type SiteMap } from "../../web/sites.js";
import { formatMoney } from "../money.js";
import { cultureAt } from "../culture/model.js";
import type { Realm, Settlement } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { EATERY_WORDS, openHouses, peekTable, type EateryKind } from "./state.js";

/** A thing on the table: what it costs (in plain meals) and what it does. */
export interface Dish {
  id: string;
  name: string;
  /** How many plain meals it costs. */
  worth: number;
  food: number;
  water: number;
  warm: number;
  /** There is none when there is no bread in the place. */
  cooked: boolean;
}

/** Somewhere to sit down, by its building. */
export interface Table {
  lot: number;
  kind: EateryKind | "inn";
  name: string;
  beds: boolean;
}

export const NEAR_DOOR = knob("table.near", 2, [1, 8], "N127 food: How many tiles from a door the player may be to be served there.", { int: true });

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** What is served at a table: the place's own dish and drink among it. */
export function fareAt(realm: Realm, site: string, kind: Table["kind"]): Dish[] {
  const t = peekTable(realm, site);
  const cu = cultureAt(realm, site);
  const dish = t?.dish ?? cu?.dishes[0] ?? "meat pie";
  const drink = t?.drink ?? cu?.drinks[0] ?? "ale";
  // Where they love their food, the dish of the place is worth going for.
  const good = 1 + 0.15 * (t?.love ?? 0);
  const pottage: Dish = { id: "pottage", name: "a bowl of pottage", worth: 1, food: 38, water: 12, warm: 25, cooked: true };
  const own: Dish = { id: "dish", name: dish, worth: 1.8, food: Math.round(52 * good), water: 10, warm: 30, cooked: true };
  const cup: Dish = { id: "drink", name: drink, worth: 0.6, food: 4, water: 40, warm: 8, cooked: false };
  switch (kind) {
    case "alehouse": return [pottage, cup];
    case "cookshop": return [{ id: "pie", name: "a hot pie", worth: 1.2, food: 42, water: 4, warm: 25, cooked: true }, own];
    case "tavern": return [own, cup];
    case "eating_house": return [own, { id: "table", name: `a full table: ${dish}, bread, cheese and ${drink}`, worth: 3.5, food: Math.round(80 * good), water: 55, warm: 40, cooked: true }];
    case "coffee_house": return [{ id: "drink", name: "a cup of coffee", worth: 1.5, food: 2, water: 25, warm: 25, cooked: false }, { id: "cake", name: "a spiced cake", worth: 1.4, food: 26, water: 0, warm: 5, cooked: true }];
    default: return [pottage, own, cup];
  }
}

/** Every table open here, inns first. */
export function tablesOf(realm: Realm, s: Settlement, map: SiteMap = siteMap(s, "village", realm)): Table[] {
  const inns = map.buildings.flatMap((b, i): Table[] => (b.kind === "inn" ? [{ lot: i, kind: "inn", name: b.name, beds: true }] : []));
  return [...inns, ...openHouses(peekTable(realm, s.id)).map((h): Table => ({ lot: h.lot, kind: h.kind, name: h.name, beds: false }))];
}

const where = (t: Table): string => (t.kind === "inn" ? "the inn" : EATERY_WORDS[t.kind]);
export const tableWords = (t: Table): string => `${t.name}, ${where(t)}`;

/** The table the player is at: the one they are inside, or whose door they stand by. */
export function tableBeside(world: SavedWorld, s: Settlement, map: SiteMap): Table | null {
  const p = world.player;
  const all = tablesOf(world.realm!, s, map);
  if (p.inside) return p.inside.site === s.id ? (all.find((t) => t.lot === p.inside!.building) ?? null) : null;
  const at = world.position;
  if (!at || p.area && p.area !== "village") return null;
  const d = (t: Table): number => {
    const f = map.buildings[t.lot]?.front;
    return f ? Math.abs(f.x - at.x) + Math.abs(f.y - at.y) : Infinity;
  };
  return all.filter((t) => d(t) <= NEAR_DOOR()).sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** Is there water to draw where the player stands: the well in the square? */
export function atWell(world: SavedWorld, map: SiteMap): boolean {
  const at = world.position;
  const z = map.zones.find((x) => x.kind === "square");
  return !!at && !!z && !world.player.inside && at.x >= z.x0 - 1 && at.x <= z.x1 + 1 && at.y >= z.y0 - 1 && at.y <= z.y1 + 1;
}

const WAY = [["east", 1, 0], ["south", 0, 1], ["west", -1, 0], ["north", 0, -1]] as const;
/** The nearest table to the player and which way it is: "The Pie Corner, cookshop, 24 steps north". */
export function nearestTable(world: SavedWorld, s: Settlement, map: SiteMap, beds = false): string | null {
  const at = world.position;
  if (!at || world.player.inside) return null;
  const best = tablesOf(world.realm!, s, map)
    .filter((t) => !beds || t.beds)
    .flatMap((t) => {
      const f = map.buildings[t.lot]?.front;
      return f ? [{ t, dx: f.x - at.x, dy: f.y - at.y, d: Math.abs(f.x - at.x) + Math.abs(f.y - at.y) }] : [];
    })
    .sort((a, b) => a.d - b.d || a.t.lot - b.t.lot)[0];
  if (!best) return null;
  const way = [...WAY].sort((a, b) => b[1] * best.dx + b[2] * best.dy - (a[1] * best.dx + a[2] * best.dy))[0]![0];
  return `${tableWords(best.t)}, ${best.d} steps ${way}`;
}

/** The buttons for what a table serves. */
export function fareActions(realm: Realm, site: string, t: Table, o: { plain: number; money: number; bread: boolean; food: number; water: number }): SocietyAction[] {
  return fareAt(realm, site, t.kind).map((d) => {
    const cost = Math.max(1, Math.round(o.plain * d.worth));
    const full = d.id === "drink" ? o.water > 90 : o.food > 85;
    const why = d.cooked && !o.bread ? "There's nothing to cook today" : full ? (d.id === "drink" ? "You're not thirsty" : "You're full") : o.money < cost ? `You need ${formatMoney(cost)}` : d.id === "drink" ? "For the thirst" : "Hot, and it fills you";
    return { id: `dine:${t.lot}:${d.id}`, label: `${cap(d.name.length > 34 ? "a full table" : d.name)} (${formatMoney(cost)})`, op: "body-dine", args: { lot: t.lot, dish: d.id }, enabled: !full && o.money >= cost && (!d.cooked || o.bread), why };
  });
}
