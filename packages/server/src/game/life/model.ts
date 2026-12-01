import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { Realm, Settlement } from "../realm/types.js";

/**
 * The player's own life (N66), kept on the player (`player.life`): the houses and workshops they own or rent (real buildings of a place's
 * map: a house whose household has died out, or a workshop lot from the place's head), the business they run with hired townsfolk, and
 * the will for their property. The player has no age and comes back from death (plans README section 5a); their spouse and children are
 * N11's talkers and live their own lives.
 */
export interface Holding {
  id: string;
  site: string;
  kind: "house" | "workshop";
  /** The building on the place's map (a house's index), or null for a workshop on a lot the head granted. */
  building: number | null;
  how: "owned" | "rented";
  since: number;
  /** What it cost, or the rent a week. */
  price: number;
  /** Rent paid through this day; warned once on the day it was missed. */
  paidTo?: number;
  warned?: number;
}

export type Role = "apprentice" | "journeyman" | "shopkeeper" | "labourer";

export interface Employee {
  id: string;
  name: string;
  role: Role;
  /** Copper a day. */
  wage: number;
  /** 0..100: paid on time and treated well, it rises; unpaid, it falls; low, they skim and then leave. */
  loyalty: number;
  since: number;
  /** Days of wages owed. */
  owed: number;
  /** Copper they have skimmed, all told (the player finds out from the ledger's short days, not from this). */
  stolen: number;
}

export interface LedgerDay {
  day: number;
  made: number;
  sold: number;
  takings: number;
  wages: number;
  tax: number;
  /** Takings that went missing (skimmed). */
  short: number;
  /** The player was elsewhere that day. */
  away: boolean;
}

export interface Business {
  id: string;
  site: string;
  holding: string;
  /** What it makes: a trade's goods (N40's trades by name). */
  trade: string;
  employees: Employee[];
  ledger: LedgerDay[];
  totals: { takings: number; wages: number; tax: number; short: number };
  since: number;
  /** The last day the steward sent word (while the player was away). */
  wordSent?: number;
}

export interface Life {
  holdings: Holding[];
  business?: Business;
  /** Whom the player's property goes to if they give it up (decision 6: no heir handover on death; the will stays). */
  will?: { heir: string; name: string; day: number };
  next: number;
}

export const lifeOf = (p: PlayerState): Life => (p.life ??= { holdings: [], next: 1 });
export const peekLife = (p: Pick<PlayerState, "life">): Life | undefined => p.life;

/** Days kept on a business's ledger. */
export const LEDGER_DAYS = 30;
/** What a workshop can make, and the word for its goods. */
export const TRADES: Record<string, { goods: string; price: number }> = {
  smith: { goods: "ironwork", price: 6 },
  weaver: { goods: "cloth", price: 4 },
  potter: { goods: "pots", price: 3 },
  carpenter: { goods: "furniture", price: 5 },
  baker: { goods: "bread", price: 2 },
};
/** Jobs a person can leave for the player's wage: hired hands and journeymen of a trade, never a master with a shop of their own. */
export const HIREABLE = new Set(["labourer", "porter", "apprentice", "washer", "weaver", "potter", "carpenter", "cobbler", "tailor", "baker", "farmer", "servant"]);

const SIZE: Record<string, number> = { hamlet: 0.6, village: 0.8, town: 1, city: 1.4, capital: 1.8 };

/** What a house costs in a place (the head's price: by the place's size and how well it does). */
export function housePrice(s: Pick<Settlement, "kind" | "prosperity">): number {
  return Math.round(120 * (SIZE[s.kind] ?? 1) * (0.5 + s.prosperity / 100));
}
export const workshopPrice = (s: Pick<Settlement, "kind" | "prosperity">): number => Math.round(housePrice(s) * 1.5);
/** Rent a week: about a thirtieth of the price. */
export const rentOf = (price: number): number => Math.max(2, Math.ceil(price / 30));

/**
 * The houses of a place standing empty: a home on its map whose household has all died out (no living person has it as home), and that
 * the player doesn't already hold. From the people's rows, so nobody is turned out of a house to sell it.
 */
export function emptyHouses(rows: readonly PersonRow[], held: readonly Holding[], site: string): number[] {
  const lived = new Set<number>();
  const dead = new Set<number>();
  for (const r of rows) {
    if (r.home === null) continue;
    if (r.death === null) lived.add(r.home);
    else dead.add(r.home);
  }
  const mine = new Set(held.filter((h) => h.site === site && h.building !== null).map((h) => h.building!));
  return [...dead].filter((b) => !lived.has(b) && !mine.has(b)).sort((a, b) => a - b);
}

/** A person's asking wage for the player's work: their skill, and more where the player has a bad name. */
export function askingWage(r: Pick<PersonRow, "skill">, trustHere: number): number {
  return 2 + (r.skill ?? 1) + (trustHere < 0 ? 2 : 0);
}

export const placeName = (realm: Realm, site: string): string => realm.settlements[site]?.name ?? "somewhere";
