import { streamFor, unitFor } from "../dice.js";
import { knob } from "../../catalog/tuning.js";
import type { WorldStore } from "../db.js";
import { departHouseholds } from "../people/migration.js";
import { neighbours } from "../realm/generate.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seedOutbreak } from "./day.js";
import { diseaseOf, epidemicsOf, type Outbreak } from "./model.js";

/**
 * Flight from a sick town (N61): once a sickness is news and bad, the well-off leave before the gates shut. Where a place's people are rows
 * the merchant households go (they have a house in the country or kin in the next town), walking out as a journey like any move (so a party
 * that set out from a sick place may carry it with them: epidemic/day.ts `carriersLeave`); where its people are a number a few go, and
 * may carry it. They go to the nearest clean neighbour of the same kind (rows to rows, numbers to numbers), and leave the poorer behind.
 */
export const FLIGHT_AT = knob("epidemic.flight_at", 0.01, [0, 1], "Flight from a sick town (N61): once a sickness is news and bad, the well-off leave before the gates shut. Where a place's people are rows the merchant households go (they have a house in the country or kin in the next town), walking out...");
/** The share of a numbered place that flees on a day the rich go (the rich are few). */
export const FLIGHT_SHARE = knob("epidemic.flight_share", 0.015, [0, 1], "The share of a numbered place that flees on a day the rich go (the rich are few).");
/** The rich go on one day in this many while it is bad. */
export const FLIGHT_EVERY = knob("epidemic.flight_every", 3, [0, 12], "The rich go on one day in this many while it is bad.", { int: true });
/** Merchants (and the households they head) are the well-off who can leave. */
const RICH = new Set(["merchant"]);

export function flightDay(realm: Realm, day: number, live: ReadonlySet<string>, store?: WorldStore): void {
  const st = epidemicsOf(realm);
  for (const o of st.outbreaks) {
    if (o.ended !== undefined || o.known === undefined || o.quarantine !== undefined || o.share < FLIGHT_AT()) continue;
    if (diseaseOf(o.disease).endemic) continue;
    const s = realm.settlements[o.site];
    if (!s || s.abandoned || s.population < 30) continue;
    if (unitFor(realm.seed, "flight", o.id, day) >= 1 / FLIGHT_EVERY()) continue;
    const clean = (n: Settlement): boolean => !n.abandoned && !st.outbreaks.some((x) => x.site === n.id && x.ended === undefined);
    const rows = live.has(s.id) && !!store;
    const to = neighbours(realm, s.id)
      .filter((n) => clean(n) && live.has(n.id) === rows)
      .sort((a, b) => b.prosperity - a.prosperity || (a.id < b.id ? -1 : 1))[0];
    if (!to) continue;
    const rng = streamFor(realm.seed, "flight", o.id, day);
    const n = rows ? fleeRows(realm, store!, s, to, rng, day) : fleeNumbers(realm, s, to, o, day);
    if (n <= 0) continue;
    o.fled = (o.fled ?? 0) + n;
    tally(realm, "fled_sickness", n);
    if (o.fled === n || o.fled % 10 < n) realmNews(realm, day, s.id, "refugees", `The well-off are leaving ${s.name} for ${to.name}, ahead of ${diseaseOf(o.disease).name}.`, 3, [s.name, to.name], { why: `${diseaseOf(o.disease).name} in ${s.name}` });
  }
}

function fleeRows(realm: Realm, store: WorldStore, from: Settlement, to: Settlement, rng: () => number, day: number): number {
  const count = Math.max(2, Math.round(from.population * FLIGHT_SHARE()));
  return departHouseholds({ realm, store }, from, to, count, rng, day, { onlyHouse: (h) => h.members.some((m) => RICH.has(m.cls)) });
}

function fleeNumbers(realm: Realm, from: Settlement, to: Settlement, o: Outbreak, day: number): number {
  const n = Math.min(from.population - 10, Math.max(1, Math.round(from.population * FLIGHT_SHARE())));
  if (n <= 0) return 0;
  from.population -= n;
  to.population += n;
  // Some of them were already sick, or sickening: they bring it with them.
  const chance = 1 - (1 - o.share / 3) ** n;
  if (unitFor(realm.seed, "flight-carry", o.id, day) < chance) seedOutbreak(realm, to.id, o.disease, day, { via: `the well-off fleeing ${from.name}`, origin: o.origin, from: o.id }, 1);
  return n;
}
