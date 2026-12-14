import { config } from "../../config.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { unitFor } from "../dice.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { traitsOfRow } from "../people/traits.js";
import type { LifeCtx } from "../people/step.js";
import type { Army, SoldierData } from "./armies.js";
import type { Camp } from "./campaign.js";
import { knob } from "../../catalog/tuning.js";

/**
 * N55 officers' commands. An army's named officers (its serving sergeants, lieutenants and captains, as many as three, the highest first) are
 * kept on the army with the traits they have, taken from their own people rows. Each week the senior officer gives the army an **order** from
 * how things stand and what kind of person they are: **march on** (the steady pace, no cause to change it), **press on** (bold, with heart and food: a faster march and a harder fight, and the
 * wagons empty sooner), **hold** (careful, or a siege to keep or fever in camp: nothing marches, heart mends), **forage** (low in food: the
 * camp draws hard on enemy land in any season), **retreat** (beaten and afraid, twice at most: the army falls back toward its muster and the
 * attacker is no longer at the field). The order, who gave it and why are on the camp and in the news. Hashed dice, no Math.random; an army
 * with no named officer gets no orders and campaigns as it always did.
 */
export type OrderKind = "march" | "press" | "hold" | "forage" | "retreat";
export interface Officer {
  id: string;
  name: string;
  rank: string;
  bravery: number;
  ambition: number;
  greed: number;
}
export interface Order {
  kind: OrderKind;
  by: string;
  name: string;
  day: number;
  why: string;
}
/** Orders an army has been given, newest last, kept short. */
export const ORDER_LOG = knob("war.order_log", 8, [0, 32], "Orders an army has been given, newest last, kept short.", { int: true });
/** How many times an army may be ordered back before its officers hold the field. */
export const RETREATS_MAX = knob("war.retreats_max", 2, [0, 8], "How many times an army may be ordered back before its officers hold the field.", { int: true });
const WORDS: Record<OrderKind, string> = { march: "march on", press: "press on", hold: "hold", forage: "forage", retreat: "fall back" };
export const orderWords = (k: OrderKind) => WORDS[k];

// Rank order (armies.ts RANKS), kept here so the two files need not import each other's values.
const RANK_LIST = ["levy", "soldier", "sergeant", "lieutenant", "captain"];
const rankIx = (r: string) => RANK_LIST.indexOf(r);

/** A place's day: the serving officers of the armies that are from here are put on their lists (and struck off if they no longer serve). */
export function officersSiteDay(ctx: LifeCtx, armies: Army[], site: string): void {
  if (!config.society.armies) return;
  const { store } = ctx;
  const live = armies.filter((a) => a.status !== "disbanded");
  if (live.length === 0) return;
  const serving = store.records.openAt<SoldierData>("soldier", site, (s) => s.data.status === "serving" && rankIx(s.data.rank) >= rankIx("sergeant"));
  for (const a of live) {
    const here = serving.filter((s) => s.data.army === a.id);
    if (here.length === 0 && !a.officers) continue;
    // Officers of this place are kept only if they still serve; those of other places are left to their own place's day.
    const keep = (a.officers ?? []).filter((o) => {
      const row = store.people.get(o.id);
      if (!row || row.site !== site) return true;
      return here.some((s) => s.a === o.id);
    });
    for (const s of here) {
      const row = s.a ? store.people.get(s.a) : null;
      if (!row || row.death !== null) continue;
      const t = traitsOfRow(row as PersonRow);
      const o: Officer = { id: row.id, name: row.name, rank: s.data.rank, bravery: t.bravery, ambition: t.ambition, greed: t.greed };
      const i = keep.findIndex((x) => x.id === o.id);
      if (i >= 0) keep[i] = o;
      else keep.push(o);
    }
    keep.sort((x, y) => rankIx(y.rank) - rankIx(x.rank) || y.bravery - x.bravery || x.id.localeCompare(y.id));
    a.officers = keep.slice(0, 3);
    if (a.officers.length === 0) delete a.officers;
  }
}

/** The senior officer's order, once a week, from the camp's state and their nature. Returns the order in force. */
export function commandDay(realm: Realm, a: Army, c: Camp, day: number, name: string): Order | undefined {
  const cmdr = a.officers?.[0];
  if (!cmdr) {
    delete c.order;
    return undefined;
  }
  if (c.order && c.order.by === cmdr.id && day - c.order.day < 7) return c.order;
  const roll = unitFor(realm.seed, "command", a.id, `${cmdr.id}:${day}`);
  const hungry = c.supply <= 4;
  const beaten = c.morale < 30;
  const sick = (c.sick ?? 0) >= 0.2;
  let kind: OrderKind;
  let why: string;
  if (beaten && cmdr.bravery < 0.5 && (c.retreats ?? 0) < RETREATS_MAX() && !c.siege) {
    kind = "retreat";
    why = `the men are beaten and ${cmdr.name} will not throw them away`;
  } else if (hungry && (cmdr.greed > 0.35 || roll < 0.6)) {
    kind = "forage";
    why = "the wagons are nearly empty";
  } else if (c.siege || (c.arrived && cmdr.bravery < 0.45) || sick) {
    kind = "hold";
    why = c.siege ? "the siege must be kept" : sick ? "fever is in the camp" : `${cmdr.name} is careful of the men`;
  } else if (cmdr.bravery + cmdr.ambition * 0.5 + (roll - 0.5) * 0.3 > 0.95 && c.morale >= 50 && !hungry) {
    kind = "press";
    why = `${cmdr.name} is bold and the men are in heart`;
  } else {
    kind = c.arrived ? "hold" : "march";
    why = "no cause to move faster";
  }
  const o: Order = { kind, by: cmdr.id, name: cmdr.name, day, why };
  const changed = c.order?.kind !== kind;
  c.order = o;
  if (kind === "retreat") c.retreats = (c.retreats ?? 0) + 1;
  (c.orders ??= []).push(o);
  if (c.orders.length > ORDER_LOG()) c.orders.splice(0, c.orders.length - ORDER_LOG());
  if (changed) realmNews(realm, day, c.target, "war", `${cmdr.rank[0]!.toUpperCase()}${cmdr.rank.slice(1)} ${cmdr.name} orders the army of ${name} to ${WORDS[kind]}.`, 4, [cmdr.name], { why });
  return o;
}
