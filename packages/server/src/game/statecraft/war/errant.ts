import type { LeisureState } from "../../leisure/events.js";
import { moveRows } from "../../people/migration.js";
import { lazySites } from "../../people/live.js";
import { catchUp } from "../../people/world.js";
import { realmNews } from "../../realm/log.js";
import type { Realm } from "../../realm/types.js";
import { ageOf, grown } from "../../liveness/common.js";
import { awayNote, byIdOrder, highBorn, type ScCtx } from "../ctx.js";
import { count, note, peekStatecraft, SC, scUnit, statecraftPart, type Knight } from "../state.js";

const leisure = (realm: Realm): LeisureState | undefined => (realm as { leisure?: LeisureState }).leisure;

/** A tournament at a place within a fortnight either way (announced or held), if any. */
export function tourneyAt(realm: Realm, site: string, day: number): { day: number } | null {
  const l = leisure(realm);
  const ev = (l?.events ?? []).find((e) => e.kind === "tournament" && e.site === site && Math.abs(e.day - day) <= 14);
  if (ev) return { day: ev.day };
  const done = (l?.log ?? []).find((r) => r.kind === "tournament" && r.site === site && day - r.day >= 0 && day - r.day <= 7);
  return done ? { day: done.day } : null;
}

/**
 * W6 knights errant, the realm's part (once a week): a knight on the road rides for the nearest tournament called (N41), else down a road
 * to a neighbour, seeking a deed or a lord's service.
 */
export function errantRealmWeek(realm: Realm, day: number): void {
  const st = statecraftPart(realm);
  const tourneys = (leisure(realm)?.events ?? []).filter((e) => e.kind === "tournament" && e.day >= day).sort((a, b) => a.day - b.day || (a.site < b.site ? -1 : 1));
  for (const k of Object.values(st.knights).filter((x) => x.ended === undefined && !x.wed).sort(byIdOrder)) {
    const here = realm.settlements[k.at];
    if (!here) continue;
    const t = tourneys.find((e) => {
      const s = realm.settlements[e.site];
      return s && Math.hypot(s.pos.x - here.pos.x, s.pos.y - here.pos.y) <= 400;
    });
    if (t && t.site !== k.at) {
      k.at = t.site;
      k.arrived = day;
      continue;
    }
    if (t) continue;
    const roads = here.roads.filter((r) => realm.settlements[r] && !realm.settlements[r]!.way && !realm.settlements[r]!.abandoned).sort();
    if (roads.length > 0 && scUnit(realm, "errant-move", k.id, day) < 0.6) {
      k.at = roads[Math.floor(scUnit(realm, "errant-road", k.id, day) * roads.length)]!;
      k.arrived = day;
    }
  }
}

/** Is a place ready to take people today (as N98's moves ask)? */
function ready(c: ScCtx, site: string): boolean {
  const { store, realm, day } = c;
  if (store.people.count(site) === 0) return false;
  if (lazySites().has(site) && store.people.seq(site).stepped > 0) catchUp({ realm, store }, site, day - 1);
  const stepped = store.people.seq(site).stepped;
  return !(stepped > 0 && stepped < day - 1);
}

/**
 * W6 knights errant and the tourney circuit (N101), a place's week. A landless knight of the place takes to the road with a squire (a
 * youth of the place; both away, purpose "errant"). Where a knight is at a tourney (come before today), they ride in the lists: a win is a
 * deed (renown when home), and now and then the hand of a high-born of that place, a rich marriage: the knight is wed and settles there.
 * After a few years, or with nothing won, they come home. Shown: a knight and squire on the road, and tents at a tourney.
 */
export function errantWeek(c: ScCtx): void {
  const { realm, s, day, store } = c;
  const st = statecraftPart(realm);
  // ---- Knights at this place: the lists ----
  for (const k of Object.values(st.knights).filter((x) => x.ended === undefined && !x.wed && x.at === s.id && x.arrived < day && x.home !== s.id).sort(byIdOrder)) {
    if (!tourneyAt(realm, s.id, day)) continue;
    k.tourneys++;
    if (scUnit(realm, "lists", k.id, day) >= 0.3) continue;
    k.deeds++;
    count(realm, "errant-wins");
    if (scUnit(realm, "wed", k.id, day) >= SC.wed()) continue;
    const match = c.adults.filter((r) => highBorn(r) && !r.spouse && !r.away && ageOf(r, day) < 40).sort(byIdOrder)[0];
    if (!match) continue;
    k.wed = match.id;
    c.evt("knight-errant", k.id, `wed:${k.id}`, `${k.name}, a knight errant, won the lists at ${s.name} and the hand of ${match.name}`, 4, { target: match.id });
    realmNews(realm, day, s.id, "leisure", `${k.name}, a wandering knight, won the lists at ${s.name} and the hand of ${match.name}.`, 2, [k.name, match.name]);
    count(realm, "errant-wed");
  }
  // ---- This place's own knights: wed abroad, or home ----
  for (const k of Object.values(st.knights).filter((x) => x.ended === undefined && x.home === s.id && x.since < day).sort(byIdOrder)) {
    const row = store.people.get(k.id);
    const squire = k.squire ? store.people.get(k.squire) : null;
    const done = !row || row.death !== null || day - k.since >= SC.errantWeeks() * 7 || !!k.wed;
    if (!done) continue;
    k.ended = day;
    if (squire && squire.death === null && squire.away) store.people.update(squire.id, { away: null });
    if (!row || row.death !== null) continue;
    const bride = k.wed ? store.people.get(k.wed) : null;
    const to = realm.settlements[k.at];
    if (bride && bride.death === null && !bride.spouse && to && ready(c, to.id)) {
      store.people.update(row.id, { away: null, spouse: bride.id });
      store.people.update(bride.id, { spouse: row.id });
      moveRows({ realm, store }, [store.people.get(row.id)!], s, to, day);
      note(realm, day, s.id, `${k.name} wed ${bride.name} and settled at ${to.name}`);
      continue;
    }
    store.people.update(row.id, { away: null, renown: Math.min(100, (row.renown ?? 0) + 3 * k.deeds) });
    c.evt("knight-errant", row.id, `home:${k.id}:${k.since}`, `${k.name} came home from the road with ${k.deeds} win${k.deeds === 1 ? "" : "s"} in ${k.tourneys} tourneys`, 2);
    note(realm, day, s.id, `${k.name} home from errantry (${k.deeds} wins)`);
  }
  // ---- A knight takes to the road ----
  if (scUnit(realm, "errant", s.id, day) >= SC.errant()) return;
  const knight = c.adults.filter((r) => r.job === "knight" && !r.away && !r.figure && !r.persona && !st.knights[r.id] && ageOf(r, day) < 40).sort(byIdOrder)[0];
  if (!knight) return;
  const squire = c.rows.filter((r) => !r.away && !grown(r, day) && ageOf(r, day) >= 12 && (highBorn(r) || r.job === "apprentice")).sort(byIdOrder)[0];
  const k: Knight = { id: knight.id, name: knight.name, home: s.id, at: s.id, arrived: day, since: day, deeds: 0, tourneys: 0, ...(squire ? { squire: squire.id, squireName: squire.name } : {}) };
  st.knights[knight.id] = k;
  store.people.update(knight.id, { away: awayNote(knight.id, "errant", day) });
  if (squire) store.people.update(squire.id, { away: awayNote(knight.id, "errant", day) });
  c.evt("knight-errant", knight.id, `errant:${knight.id}:${day}`, `${knight.name} rode out of ${s.name} as a knight errant${squire ? `, ${squire.name} their squire` : ""}, seeking deeds and the tourneys`, 3, { ...(squire ? { witnesses: [squire.id] } : {}) });
  count(realm, "knights-errant");
  note(realm, day, s.id, `${knight.name} took to the road as a knight errant`);
}

/** Knights errant at a place this week (the view: a knight and squire on the road). */
export const knightsAt = (realm: Realm, site: string): Knight[] => Object.values(peekStatecraft(realm)?.knights ?? {}).filter((k) => k.ended === undefined && k.at === site);
