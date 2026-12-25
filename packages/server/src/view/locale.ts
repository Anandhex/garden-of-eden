/**
 * G8 locality: what a place is like, for how its buildings are built. The culture says how its people build; the land
 * (marsh, hills, forest, coast...), how well the place lives (prosperity) and how big it is say what the place does to
 * that. Sent with every frame as `map.locale`; the Unity builder (LocaleArch.cs) turns it into stilts, footings, eaves,
 * whitewash and taller or plainer houses.
 */
import type { Frame } from "@garden-of-eden/shared/view";
import { cultureAt } from "../game/culture/model.js";
import { careOf } from "../game/upkeep/model.js";
import type { Realm, Settlement } from "../game/realm/types.js";
import { coverage } from "../game/works/model.js";
import { builtView } from "../game/works/view.js";
import { localeTrade } from "../game/trade/view.js";
import type { WorldStore } from "../game/db.js";
import { CALL_KIND, type CallData } from "../game/pleas/calls.js";
import { PLEA_KIND, SICK_KIND, type PleaData } from "../game/pleas/model.js";
import { lifeOf } from "./life.js";
import { localeLife } from "../game/lifecourse/view.js";
import { localeEstates } from "../game/estates/view.js";
import { localeMind } from "../game/mind/view.js";
import { localeDevotion } from "../game/devotion/view.js";
import { localeJustice } from "../game/justice/view.js";
import { localeStatecraft } from "../game/statecraft/view.js";
import { localeHusbandry } from "../game/husbandry/view.js";
import { localeMounts } from "../game/husbandry/mounts.js";
import { localeNeeds } from "../game/supply/view.js";
import { localeLearning } from "../game/learning/view.js";
import { localeTable } from "../game/table/view.js";
import { localeCommons } from "../game/commons/view.js";

export type Locale = NonNullable<Frame["map"]["locale"]>;

/** The locale of a settlement, or null when the realm doesn't have it. */
export function localeOf(realm: Realm | null | undefined, site: string | null | undefined, store?: Pick<WorldStore, "records" | "people" | "marks">): Locale | null {
  const s = realm && site ? realm.settlements[site] : undefined;
  if (!realm || !s) return null;
  const wealth = Math.round(Math.max(0, Math.min(1, s.prosperity / 100)) * 100) / 100;
  const c = cultureAt(realm, s.id);
  // In twentieths, so the streets are not drawn again for every day's wear.
  const care = Math.round(Math.max(0, Math.min(1, careOf(s) / 100)) * 20) / 20;
  const defences = defencesOf(s);
  const built = builtView(realm, s);
  const help = store ? helpOf(store, s.id) : null;
  // The market (N94): prices, mill, carts, boarded shops.
  const trade = localeTrade(realm, s.id);
  // A world that runs itself (N82–N90).
  const life = lifeOf(realm, s, store);
  // A whole life (N93): wreaths, newborns, benches, the soup line, the council, street children.
  const lifecourse = localeLife(realm, s.id, realm.day);
  // Land, money and class (N97): collectors, bailiffs, the evicted, fences, the moneylender, the counting house, snares, signs.
  const estates = localeEstates(realm, s.id, realm.day);
  const mind = localeMind(realm, s.id, realm.day, (id) => store?.people.get(id)?.name);
  // Faith lived (N99): shrine, religious house, mob, preacher, deathbeds, fasts, holy place, bishop, quarter, knights.
  const devotion = localeDevotion(realm, s.id, realm.day);
  // Crime and justice (N100): thugs and smashed windows, the gaol, a stolen heirloom, the bought watch, a quack's cart, ransom notes, the
  // stocks and the gallows, blood money, an informer, back-door trade, a strike, the judge's court, outlaws, the roads.
  const justice = localeJustice(realm, s.id, realm.day, store);
  // Politics and war (N101): wards, whispers at court, custom, envoys, campaigns, feuds, the progress, laws cried, moots, a likeness, the
  // siege, a free company, burned fields and refugees, knights, rebuilding and the memorial, deserters, chain gangs.
  const statecraft = localeStatecraft(realm, s.id, realm.day, store);
  // Land and animals (N102): murrain and rats, household beasts, stumps and scrub, fallow strips, late snow, wary tracks, the mine head,
  // wolves in the snow, crowds by the weather, gates at dusk, young orchards.
  const husbandry = localeHusbandry(realm, s.id, realm.day, (id) => store?.people.get(id));
  const learning = localeLearning(realm, s.id, realm.day);
  const commons = localeCommons(realm, s.id, realm.day);
  // Where people eat (N127): the eating places and how the place loves its food.
  const table = localeTable(realm, s.id);
  // Everything needs something (N105): woodpiles, hay ricks, worn and fallen homes, dark lamps, a cold forge, hungry beasts.
  const needs = localeNeeds(realm, s.id, realm.day);
  // The horses, hounds and wild beasts that stand about with whoever brought them, each with its own id.
  const mounts = localeMounts(realm, s.id, realm.day, store);
  return { ...(mounts ? { mounts } : {}), culture: c?.template ?? "", terrain: s.terrain, wealth, size: s.kind, care, ...(c ? { colours: c.colours } : {}), ...(defences ? { defences } : {}), ...(help ? { help } : {}), ...(trade ? { trade } : {}), ...(life ? { life } : {}), ...(built ? { built } : {}), ...(lifecourse ? { lifecourse } : {}), ...(estates ? { estates } : {}), ...(mind ? { mind } : {}), ...(devotion ? { devotion } : {}), ...(justice ? { justice } : {}), ...(statecraft ? { statecraft } : {}), ...(husbandry ? { husbandry } : {}), ...(learning ? { learning } : {}), ...(commons ? { commons } : {}), ...(needs ? { needs } : {}), ...(table ? { table } : {}) };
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

/** Asking for help at a place (N81), for the view: who waits on an answer, the seriously ill, jobs posted for them, a call to arms. */
export function helpOf(store: Pick<WorldStore, "records">, site: string): Locale["help"] | null {
  const pleas = store.records.listAt<PleaData>(PLEA_KIND, site, (p) => p.ended === null);
  const sick = store.records.listAt(SICK_KIND, site, (r) => r.ended === null).length;
  const call = store.records.list<CallData>(CALL_KIND, (c) => c.ended === null && c.data.places.includes(site)).at(-1);
  if (pleas.length === 0 && sick === 0 && !call) return null;
  return {
    asking: pleas.filter((p) => p.status === "asked" || p.status === "refused").length,
    sick,
    jobs: pleas.filter((p) => p.status === "posted" && !!p.data.job).length,
    ...(call ? { call: { against: call.data.band, fighters: call.data.raised.length, fight: call.data.fight, lord: call.data.lordName } } : {}),
  };
}
