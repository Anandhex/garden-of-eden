import { TILES_PER_UNIT, placeAt, positionAt, type Journey, type RoadData } from "@garden-of-eden/shared";
import { parseAway, type PeopleStore, type PersonRow } from "../../store/peopleStore.js";
import { shortest } from "../road/paths.js";
import { unitFor } from "../dice.js";
import { dayStartMinute, departureOn, journeysOf, launch, lineOf } from "../road/journeys.js";
import type { TripCtx } from "../road/trips/common.js";
import type { Realm } from "../realm/types.js";
import type { Army } from "./armies.js";

/**
 * Armies on the ground (N110). An army marches by the roads: a journey of its own (kind "army", its id the army's), with its soldiers in
 * column, so it is met on the road, stops for the night where travellers do, and comes to the field when it gets there. At the field its
 * soldiers are in the place: the attackers camped outside it, the defenders mustered in it (`soldiersAt`, live/battle.ts draws them up).
 *
 * An army never moves as one block (N122). Its levies walk to the muster from their own towns, each town's by itself (`gather:`); it leaves in
 * bands, the lead first and the rest strung out behind over the morning; stragglers come after; and at the peace they go home the same way.
 */

/** The most soldiers in one band on the road, and of one army in its camp. */
export const BAND = 40;
export const CAMP = 240;
/** From the first band to the last, however many there are (minutes). */
const STRUNG = 6 * 60;
/** How many march together: a village's few go as one, and the bigger the army, the more bands it has and the bigger each is. */
export const bandOf = (men: number): number => Math.min(BAND, Math.max(12, Math.round(2.2 * Math.sqrt(men))));
/** People in bands of a size that suits their number. */
function inBands<T>(xs: readonly T[]): T[][] {
  const size = bandOf(xs.length);
  const n = Math.ceil(xs.length / size);
  // Shared out evenly, so no band is two men at the tail.
  return Array.from({ length: n }, (_, k) => xs.slice(Math.floor((k * xs.length) / n), Math.floor(((k + 1) * xs.length) / n)));
}

const armies = (realm: Realm): Army[] => (realm.society?.armies as Army[] | undefined) ?? [];

/** The journey an army is on, or was until it got there. */
export const marchOf = (realm: Realm, a: Pick<Army, "id">): Journey | undefined => journeysOf(realm).find((j) => j.id === a.id && !j.ended);

const part = (a: Pick<Army, "id">, j: Pick<Journey, "id">): boolean => j.id === a.id || j.id.startsWith(`${a.id}/`);
/** Every band of an army that is on the road or was till it got there: the lead (the army's own journey), those behind it, and levies on their way to the muster. */
export const bandsOf = (realm: Realm, a: Pick<Army, "id">): Journey[] => journeysOf(realm).filter((j) => j.kind === "army" && part(a, j) && !j.ended);

/** The army stops where it is: ordered back, sent somewhere else, or sent home. */
export function halt(realm: Realm, a: Pick<Army, "id">, minute: number, why: string): void {
  for (const j of bandsOf(realm, a)) {
    if (j.closed) continue;
    j.ended = { minute, why };
    j.closed = true;
  }
}

/** Where on the realm's map an army on the road is at a minute. */
export function marchPos(data: RoadData, j: Journey, minute: number): { x: number; y: number } {
  const at = positionAt(j, lineOf(data, j), Math.min(minute, j.arrive - 1));
  return { x: Math.round(at.x / TILES_PER_UNIT), y: Math.round(at.y / TILES_PER_UNIT) };
}

/** Is someone away on this journey with this army: in its camp, or in one of its bands? */
export const ofArmy = (army: string, journey: string | undefined): boolean => journey === army || !!journey?.startsWith(`${army}/`);

/** An army's soldiers: its officers first, then in order. */
export function soldiersOf(people: PeopleStore, a: Army): PersonRow[] {
  const lead = new Map((a.officers ?? []).map((o, i) => [o.id, i]));
  return people
    .awayRows()
    .filter((r) => r.death === null && ofArmy(a.id, parseAway(r.away)?.journey))
    .sort((x, y) => (lead.get(x.id) ?? 9) - (lead.get(y.id) ?? 9) || (x.id < y.id ? -1 : 1));
}

/** Send people of an army along the roads as one band. */
function band(tc: TripCtx, a: Army, id: string, rows: readonly PersonRow[], from: string, to: string, depart: number, purpose: string, rise?: number): boolean {
  const { realm, data, store } = tc;
  const path = from === to ? null : shortest(data, from, to);
  if (!path || rows.length === 0) return false;
  // Yesterday's march of the same band, dealt with already, gives up its name.
  realm.journeys = realm.journeys.filter((j) => (j as unknown as Journey).id !== id);
  const rank = new Map((a.officers ?? []).map((o) => [o.id, o.rank]));
  const party = rows.map((r) => ({ person: r.id, name: r.name, role: rank.get(r.id) ?? "soldier", gender: r.gender === "female" ? ("female" as const) : ("male" as const) }));
  const j = launch(realm, data, { kind: "army", party, path, depart, purpose, guards: party.length, ...(rise !== undefined ? { rise } : {}) });
  if (!j) return false;
  j.id = id;
  for (const r of rows) store.people.update(r.id, { away: JSON.stringify({ ...parseAway(r.away), journey: id }) });
  return true;
}

/** The levies of each town walk to the muster together, the morning they are called, and whoever gets there after the army has gone follows it. */
function gather(tc: TripCtx, a: Army): void {
  const { realm, store, day } = tc;
  const muster = a.camp?.muster ?? musterSite(realm, a);
  if (!muster) return;
  const men = soldiersOf(store.people, a);
  const called = (a.called ??= {});
  if (a.status === "mustering") {
    for (const site of [...new Set(men.map((r) => r.site))].sort()) {
      const fresh = men.filter((r) => r.site === site && !called[r.id]);
      for (const r of fresh) called[r.id] = day;
      if (site === muster) continue;
      for (const [k, group] of inBands(fresh).entries()) {
        band(tc, a, `${a.id}/gather:${site}:${day}:${k}`, group, site, muster, departureOn(day, 0.15 + 0.7 * unitFor(realm.seed, "gather", a.id, site, day, k)), `called up, on the way to the muster at ${realm.settlements[muster]?.name ?? "the muster"} for ${sideName(realm, a)}`);
      }
    }
    return;
  }
  // Late to the muster: the army has left without them.
  const to = a.camp?.target;
  if (!to || a.status !== "fighting" || !marchOf(realm, a)) return;
  for (const j of bandsOf(realm, a)) {
    if (!j.closed || !j.id.startsWith(`${a.id}/gather:`) || j.path.at(-1) === to) continue;
    const rows = men.filter((r) => parseAway(r.away)?.journey === j.id);
    realm.journeys = realm.journeys.filter((x) => (x as unknown as Journey).id !== j.id);
    band(tc, a, `${a.id}/late:${j.id.split("gather:")[1]}`, rows, j.path.at(-1)!, to, departureOn(day, 0.2), `hurrying after the army of ${sideName(realm, a)}`);
  }
}

/** The peace: soldiers walk home in the bands they came in, by the roads from where the army stood. */
function homeward(tc: TripCtx, a: Army): void {
  const { realm, store, data, day } = tc;
  for (const [site, ids] of Object.entries(a.homeward ?? {}).sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const from = a.camp?.arrived ? a.camp.target : (a.camp?.at ?? a.camp?.muster);
    const path = from && from !== site ? shortest(data, from, site) : null;
    const rows = ids.map((id) => store.people.get(id)).filter((r): r is PersonRow => !!r && r.death === null && !r.away && r.site === site);
    if (path) for (const [k, group] of inBands(rows).entries()) {
      const party = group.map((r) => ({ person: r.id, name: r.name, role: "soldier", gender: r.gender === "female" ? ("female" as const) : ("male" as const) }));
      launch(realm, data, { kind: "army", party, path, depart: departureOn(day, unitFor(realm.seed, "homeward", a.id, site, k)), purpose: `going home from the war to ${realm.settlements[site]!.name}` }, store.people);
    }
  }
  delete a.homeward;
}

const musterSite = (realm: Realm, a: Army): string | null => {
  const id = a.party.slice(2);
  return a.party.startsWith("k:") ? (realm.kingdoms[id]?.capital ?? null) : a.party.startsWith("s:") ? id : null;
};

/** Armies that set out today for the field, by the roads from where they are. Where no road goes, they cross country as before (campaign.ts). */
export function armyTrips(tc: TripCtx): void {
  const { realm, store, data, day } = tc;
  for (const a of armies(realm)) {
    const c = a.camp;
    if (a.homeward) homeward(tc, a);
    if (a.status !== "disbanded") gather(tc, a);
    if (a.status !== "fighting" || !c || !c.target || c.arrived || c.order?.kind === "retreat" || c.marchDays > 1 || marchOf(realm, a)) continue;
    const from = c.at ?? c.muster;
    if (!shortest(data, from, c.target)) continue;
    // Those still on their way to it are not in it yet.
    const coming = new Set(bandsOf(realm, a).filter((j) => !j.closed && j.arrive > dayStartMinute(day)).flatMap((j) => j.party.map((t) => t.person)));
    const men = soldiersOf(store.people, a).filter((r) => !coming.has(r.id));
    const purpose = `marching on ${realm.settlements[c.target]?.name ?? "the enemy"} for ${sideName(realm, a)}`;
    const start = departureOn(day, 0.1);
    let behind = 0;
    const bands = inBands(men);
    const apart = Math.min(40, STRUNG / bands.length);
    for (const [k, group] of bands.entries()) {
      // The lead band goes first with the officers; each of the others is a while forming up behind the last.
      if (k > 0) behind += Math.floor(apart * (0.4 + 0.6 * unitFor(realm.seed, "band", a.id, day, k)));
      if (!band(tc, a, k === 0 ? a.id : `${a.id}/${k}`, group, from, c.target, start + behind, purpose, Math.round((150 * k) / bands.length))) break;
    }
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

/** Where one soldier of an army is at a minute: with their band while it is on the road, else with the army. */
export function soldierAt(realm: Realm, a: Army, id: string, minute: number, bands = bandsOf(realm, a)): string | null {
  const j = bands.find((b) => b.arrive > minute && b.party.some((t) => t.person === id));
  return j ? placeAt(j, minute).site : armyAt(realm, a, minute);
}

export interface Encamped {
  row: PersonRow;
  army: string;
  side: Army["side"];
}

/** The soldiers in a place at a minute, whichever army they are of. */
export function soldiersAt(people: PeopleStore, realm: Realm, site: string, minute: number): Encamped[] {
  const out: Encamped[] = [];
  for (const a of armies(realm)) {
    if (a.status === "disbanded") continue;
    const bands = bandsOf(realm, a).filter((b) => b.arrive > minute);
    if (armyAt(realm, a, minute) !== site && !bands.some((b) => placeAt(b, minute).site === site)) continue;
    let n = 0;
    for (const row of soldiersOf(people, a)) {
      if (n >= CAMP) break;
      if (soldierAt(realm, a, row.id, minute, bands) !== site) continue;
      out.push({ row, army: a.id, side: a.side });
      n++;
    }
  }
  return out;
}

/** Armies on their way to a place, not there yet. */
export const armiesHeadedFor = (realm: Realm, site: string): Army[] => armies(realm).filter((a) => a.status === "fighting" && a.camp?.target === site && !a.camp.arrived && a.camp.order?.kind !== "retreat");

/** Armies camped at a place they have come to take, and those holding it. */
export const armiesAtField = (realm: Realm, site: string): Army[] => armies(realm).filter((a) => a.status !== "disbanded" && a.camp?.arrived === true && a.camp.target === site);
