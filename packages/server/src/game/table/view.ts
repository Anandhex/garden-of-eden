import { FELT, feels, type CrowdDay, type FolkNeeds } from "@garden-of-eden/shared";
import type { Realm } from "../realm/types.js";
import { EATERY_WORDS, openHouses, peekTable, tbUnit, type EateryKind } from "./state.js";

/** The place's eating places as they are drawn (`locale.table`, the client's iso/table.ts). */
export interface LocaleTable {
  love: number;
  dish: string;
  houses: Array<{ lot: number; kind: EateryKind; shut?: boolean }>;
}

export function localeTable(realm: Realm | null | undefined, site: string): LocaleTable | null {
  const t = peekTable(realm, site);
  return t ? { love: t.love, dish: t.dish, houses: t.houses.map((h) => ({ lot: h.lot, kind: h.kind, ...(h.shut !== undefined ? { shut: true } : {}) })) } : null;
}

/** The sign over a home's door when it is an eating place: "The Pie Corner, cookshop". */
export function eaterySigns(realm: Realm | null | undefined, site: string): Map<number, string> {
  return new Map((peekTable(realm, site)?.houses ?? []).map((h) => [h.lot, `${h.name}, ${EATERY_WORDS[h.kind]}${h.shut !== undefined ? " (shut)" : ""}`]));
}

/** Where the townsfolk may sit down to eat and drink today, and how fond of it they are. */
export function tablesToday(realm: Realm, site: string): NonNullable<CrowdDay["tables"]> | undefined {
  const t = peekTable(realm, site);
  if (!t) return undefined;
  return { love: t.love, at: openHouses(t).map((h) => ({ b: h.lot, name: h.name, ...(h.kind === "eating_house" || h.kind === "coffee_house" ? { dear: true } : {}) })) };
}

/** How a townsperson is (N128), for their hover text and their look: what they feel, and the food there is at home. */
export function folkNeeds(n: FolkNeeds | null, days: number | undefined): { words: string[]; tags: string[] } {
  if (!n) return { words: [], tags: [] };
  const felt = feels(n);
  const tags = [...(n.warm < FELT ? ["cold"] : []), ...(n.food < FELT ? ["hungry"] : []), ...(n.rest < 20 ? ["tired"] : [])];
  const larder = days === undefined ? [] : [days < 0.5 ? "nothing to eat at home" : `food at home for ${Math.max(1, Math.round(days))} day${Math.round(days) > 1 ? "s" : ""}`];
  return { words: [...(felt.length > 0 ? [felt.length > 2 ? `${felt.slice(0, -1).join(", ")} and ${felt.at(-1)}` : felt.join(" and ")] : []), ...larder], tags };
}

/** What people here say of it. */
export function tableTalkLine(realm: Realm, site: string): string | null {
  const t = peekTable(realm, site);
  const open = openHouses(t);
  // Not the same door every day, and in a place that eats like any other it is not much talked of.
  const e = open[Math.floor(tbUnit(realm, "talk", site, realm.day) * open.length)];
  if (!t || (!e && t.houses.length === 0)) return null;
  if (!e) return `Even ${t.houses[0]!.name} is shut. There's nothing left to cook.`;
  if (t.love === 2) return `People come from all over for our ${t.dish}. Ask at ${e.name}.`;
  if (t.love === 1) return `We eat well here. ${e.name} does a good ${t.dish}.`;
  if (tbUnit(realm, "talk-of-it", site, realm.day) > 0.25) return null;
  return `If you want feeding, there's ${e.name}.`;
}
