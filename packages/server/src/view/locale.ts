/**
 * G8 locality: what a place is like, for how its buildings are built. The culture says how its people build; the land
 * (marsh, hills, forest, coast...), how well the place lives (prosperity) and how big it is say what the place does to
 * that. Sent with every frame as `map.locale`; the Unity builder (LocaleArch.cs) turns it into stilts, footings, eaves,
 * whitewash and taller or plainer houses.
 */
import type { Frame } from "@garden-of-eden/shared/view";
import { cultureAt } from "../game/culture/model.js";
import type { Realm, Settlement } from "../game/realm/types.js";
import { coverage } from "../game/works/model.js";
import { localeTrade } from "../game/trade/view.js";

export type Locale = NonNullable<Frame["map"]["locale"]>;

/** The locale of a settlement, or null when the realm doesn't have it. */
export function localeOf(realm: Realm | null | undefined, site: string | null | undefined): Locale | null {
  const s = realm && site ? realm.settlements[site] : undefined;
  if (!realm || !s) return null;
  const wealth = Math.round(Math.max(0, Math.min(1, s.prosperity / 100)) * 100) / 100;
  const c = cultureAt(realm, s.id);
  const defences = defencesOf(s);
  // The market (N94): prices, mill, carts, boarded shops.
  const trade = localeTrade(realm, s.id);
  return { culture: c?.template ?? "", terrain: s.terrain, wealth, size: s.kind, ...(c ? { colours: c.colours } : {}), ...(defences ? { defences } : {}), ...(trade ? { trade } : {}) };
}

/** What stands round the place (N91), for the view to draw: ditch, palisade, stone, how far they reach, and the work going on. */
export function defencesOf(s: Settlement): Locale["defences"] | null {
  const w = s.works;
  const stone = s.buildings.walls ?? 0;
  if (!w && stone === 0) return null;
  const job = w?.job;
  if (w?.ditch === undefined && w?.palisade === undefined && stone === 0 && !job) return null;
  return {
    ...(w?.ditch !== undefined ? { ditch: Math.round(w.ditch) } : {}),
    ...(w?.palisade !== undefined ? { palisade: Math.round(w.palisade) } : {}),
    stone,
    cover: Math.round(coverage(s) * 100) / 100,
    ...(job ? { work: { kind: job.kind, share: Math.round(Math.min(1, job.done / Math.max(1, job.need)) * 100) / 100 } } : {}),
  };
}
