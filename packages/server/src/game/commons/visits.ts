import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { lineageOf } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import { placesWithin, roundPath, shortest } from "../road/paths.js";
import { REACH_DAYS, TRIPS } from "../road/trips/config.js";
import { activeOf, departureOn, FREE_CLASSES, go, traveller, type TripCtx } from "../road/trips/common.js";
import { ageOf, grown } from "../liveness/common.js";
import { byIdOrder, type CoCtx } from "./ctx.js";
import { COM, commonsPart, coUnit, count, note } from "./state.js";

export type Occasion = "wedding" | "birth" | "sickbed";
const WHY: Record<Occasion, (n: string) => string> = { wedding: (n) => `for ${n}'s wedding`, birth: (n) => `to see ${n}'s new baby`, sickbed: (n) => `to ${n}'s sickbed` };

/**
 * D4 visits and guests (N104), a place's week: what would bring kin from elsewhere this week, from the place's own rows and its own
 * events: a wedding (a marriage here in the last week), a birth (a child born here in the last week: the visit is to the mother), and a
 * sickbed (an old one, past seventy, whom the dice say is failing). At most three are kept, for `occasionTrips` to send kin to.
 */
export function occasionsWeek(c: CoCtx): void {
  const { realm, store, s, day, pl } = c;
  const out: Array<{ who: string; name: string; why: Occasion; day: number }> = [];
  for (let d = day - 7; d < day && out.length < 3; d++) {
    // (Two weddings of one day in a fixed order: a world restored from a snapshot reads its events back in another.)
    for (const e of store.eventsAt(s.id, d, ["marriage"]).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const r = c.byId.get(e.actor);
      if (r && out.length < 3 && !out.some((o) => o.who === r.id)) out.push({ who: r.id, name: r.name, why: "wedding", day });
    }
  }
  for (const ch of c.rows.filter((r) => r.born_day > day - 7 && r.born_day <= day && r.mother).sort(byIdOrder)) {
    const m = c.byId.get(ch.mother!);
    if (m && out.length < 3 && !out.some((o) => o.who === m.id)) out.push({ who: m.id, name: m.name, why: "birth", day });
  }
  const old = c.adults.filter((r) => ageOf(r, day) >= 70).sort((a, b) => coUnit(realm, "sickbed", a.id, day) - coUnit(realm, "sickbed", b.id, day) || byIdOrder(a, b))[0];
  if (old && out.length < 3 && coUnit(realm, "failing", old.id, day) < 0.1) out.push({ who: old.id, name: old.name, why: "sickbed", day });
  pl.occasions = out;
  pl.visits = pl.visits.filter((v) => day - v.day <= 14);
}

/**
 * D4 the guests set out (the road's day, after the ordinary kin trips): for each place's occasions this week, kin of the one it is for
 * who live elsewhere within four days' walk, at home, grown and free, come for a few days (a `kin` journey with the occasion as its
 * purpose, so it carries news on the road and a sickness from a sick place like any party: N26, N61). Each occasion sends one guest at
 * most, once. Shown: guests arriving at the house with bundles, and the cart of relatives on the road.
 */
export function occasionTrips(ctx: TripCtx): void {
  if (!config.society.commons) return;
  const { realm, data, day, store } = ctx;
  const st = commonsPart(realm);
  for (const id of Object.keys(st.places).sort()) {
    const pl = st.places[id]!;
    const s = realm.settlements[id];
    if (!s || s.abandoned || !pl.occasions) continue;
    for (const o of pl.occasions) {
      if (o.sent || day <= o.day || day - o.day > 7) continue;
      // Guests take at most half the kin trips the roads carry, so the roads by a town full of weddings don't clog (N26 bound).
      if (activeOf(realm, "kin") >= TRIPS.kin.cap * COM.visitShare()) return;
      o.sent = true;
      if (coUnit(realm, "visit", o.who, o.why, o.day) >= COM.visit()) continue;
      const row = store.people.get(o.who);
      if (!row || row.death !== null) continue;
      const l = lineageOf(store.people, row);
      const reach = new Set(placesWithin(data, s, REACH_DAYS.kin, () => true).map(([x]) => x));
      const there = [l.mother, l.father, ...l.siblings, ...l.children].filter((k): k is PersonRow => !!k && k.site !== id && reach.has(k.site) && ctx.live.has(k.site));
      for (const k of there) ctx.ensure(k.site);
      const guest = there
        .map((k) => store.people.get(k.id))
        .filter((k): k is PersonRow => !!k && k.death === null && k.away === null && !k.captive && FREE_CLASSES.has(k.cls) && grown(k, day))
        .sort(byIdOrder)[0];
      const out = guest ? shortest(data, guest.site, id) : null;
      if (!guest || !out) continue;
      const { path, index } = roundPath(out);
      const stay = o.why === "sickbed" ? 5 : 3;
      const j = go(ctx, { kind: "kin", party: [traveller(guest)], path, turn: { index, stay: stay * 1440 }, depart: departureOn(day, coUnit(realm, "visit-dep", guest.id, day)), visit: o.who, purpose: `${WHY[o.why](o.name)} in ${s.name}` });
      if (!j) continue;
      pl.visits.push({ who: guest.id, name: guest.name, from: realm.settlements[guest.site]?.name ?? "away", why: o.why, day });
      if (pl.visits.length > 5) pl.visits.splice(0, pl.visits.length - 5);
      count(realm, "visits");
      // One household's guest a week from each place: the other occasions this week make do with the kin at home.
      for (const x of pl.occasions) x.sent = true;
      note(realm, day, id, `${guest.name} is coming from ${realm.settlements[guest.site]?.name ?? "away"} ${WHY[o.why](o.name)}`);
      recordLifeEvent(realm, store, { kind: "visit-kin", actor: guest.id, target: o.who, site: guest.site, day, key: `visit:${o.who}:${o.why}:${o.day}`, details: `${guest.name} set out for ${s.name} ${WHY[o.why](o.name)}`, importance: 1 });
    }
  }
}
