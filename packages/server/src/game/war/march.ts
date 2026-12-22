import { TILES_PER_UNIT, placeAt, positionAt, type Journey, type RoadData } from "@garden-of-eden/shared";
import { parseAway, type PeopleStore, type PersonRow } from "../../store/peopleStore.js";
import { shortest } from "../road/paths.js";
import { departureOn, journeysOf, launch, lineOf } from "../road/journeys.js";
import type { TripCtx } from "../road/trips/common.js";
import type { Realm } from "../realm/types.js";
import type { Army } from "./armies.js";

/**
 * Armies on the ground (N110). An army marches by the roads: a journey of its own (kind "army", its id the army's), with its soldiers in
 * column, so it is met on the road, stops for the night where travellers do, and comes to the field when it gets there. At the field its
 * soldiers are in the place: the attackers camped outside it, the defenders mustered in it (`soldiersAt`, live/battle.ts draws them up).
 */

/** The most soldiers of one army seen together: a column on the road, a camp. The rest are the ones over the hill. */
export const COLUMN = 40;
export const CAMP = 60;

const armies = (realm: Realm): Army[] => (realm.society?.armies as Army[] | undefined) ?? [];

/** The journey an army is on, or was until it got there. */
export const marchOf = (realm: Realm, a: Pick<Army, "id">): Journey | undefined => journeysOf(realm).find((j) => j.id === a.id && !j.ended);

/** The army stops where it is: ordered back, sent somewhere else, or sent home. */
export function halt(realm: Realm, a: Pick<Army, "id">, minute: number, why: string): void {
  const j = marchOf(realm, a);
  if (!j || j.closed) return;
  j.ended = { minute, why };
  j.closed = true;
}

/** Where on the realm's map an army on the road is at a minute. */
export function marchPos(data: RoadData, j: Journey, minute: number): { x: number; y: number } {
  const at = positionAt(j, lineOf(data, j), Math.min(minute, j.arrive - 1));
  return { x: Math.round(at.x / TILES_PER_UNIT), y: Math.round(at.y / TILES_PER_UNIT) };
}

/** An army's soldiers: its officers first, then in order. */
export function soldiersOf(people: PeopleStore, a: Army): PersonRow[] {
  const lead = new Map((a.officers ?? []).map((o, i) => [o.id, i]));
  return people
    .awayRows()
    .filter((r) => r.death === null && parseAway(r.away)?.journey === a.id)
    .sort((x, y) => (lead.get(x.id) ?? 9) - (lead.get(y.id) ?? 9) || (x.id < y.id ? -1 : 1));
}

/** Armies that set out today for the field, by the roads from where they are. Where no road goes, they cross country as before (campaign.ts). */
export function armyTrips(tc: TripCtx): void {
  const { realm, store, data, day } = tc;
  for (const a of armies(realm)) {
    const c = a.camp;
    if (a.status !== "fighting" || !c || !c.target || c.arrived || c.order?.kind === "retreat" || c.marchDays > 1 || marchOf(realm, a)) continue;
    const from = c.at ?? c.muster;
    const path = shortest(data, from, c.target);
    if (!path) continue;
    const party = soldiersOf(store.people, a).slice(0, COLUMN);
    if (party.length === 0) continue;
    // Yesterday's march of the same army, dealt with already, gives up its name.
    realm.journeys = realm.journeys.filter((j) => (j as unknown as Journey).id !== a.id);
    const rank = new Map((a.officers ?? []).map((o) => [o.id, o.rank]));
    const j = launch(realm, data, {
      kind: "army",
      party: party.map((r) => ({ person: r.id, name: r.name, role: rank.get(r.id) ?? "soldier", gender: r.gender === "female" ? ("female" as const) : ("male" as const) })),
      path,
      depart: departureOn(day, 0.1),
      purpose: `marching on ${realm.settlements[c.target]?.name ?? "the enemy"} for ${sideName(realm, a)}`,
      guards: party.length,
    });
    if (j) j.id = a.id;
  }
}

export function sideName(realm: Realm, a: Pick<Army, "party">): string {
  const id = a.party.slice(2);
  return (a.party.startsWith("k:") ? realm.kingdoms[id]?.name : a.party.startsWith("s:") ? realm.settlements[id]?.name : realm.factions[id]?.name) ?? id;
}

/** The place an army is in at a minute: at its muster, at an inn on its way, or at the field; null out on the road. */
export function armyAt(realm: Realm, a: Army, minute: number): string | null {
  if (a.status === "disbanded") return null;
  const c = a.camp;
  if (!c || a.status === "mustering") return c?.muster ?? null;
  if (c.arrived) return c.target;
  const j = marchOf(realm, a);
  return j ? placeAt(j, minute).site : null;
}

export interface Encamped {
  row: PersonRow;
  army: string;
  side: Army["side"];
}

/** The soldiers in a place at a minute, whichever army they are of. */
export function soldiersAt(people: PeopleStore, realm: Realm, site: string, minute: number): Encamped[] {
  const out: Encamped[] = [];
  for (const a of armies(realm)) if (armyAt(realm, a, minute) === site) for (const row of soldiersOf(people, a).slice(0, CAMP)) out.push({ row, army: a.id, side: a.side });
  return out;
}

/** Armies camped at a place they have come to take, and those holding it. */
export const armiesAtField = (realm: Realm, site: string): Army[] => armies(realm).filter((a) => a.status !== "disbanded" && a.camp?.arrived === true && a.camp.target === site);
