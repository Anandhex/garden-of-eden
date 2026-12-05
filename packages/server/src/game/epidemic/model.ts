import type { Realm, Settlement } from "../realm/types.js";
import { squalorOf } from "../upkeep/model.js";

/**
 * Epidemics (N61): the realm's outbreaks, kept in `realm.society.epidemics`. Belief and magic (N50, N51) look here for someone to blame
 * when a place is sick; N61's day (game/epidemic/day.ts) starts, spreads, answers and ends them.
 *
 * An outbreak is one disease in one place, run as counts (susceptible, exposed, infected, recovered, dead): cheap, the same whether the
 * place is lived or caught up. Where the place's people are rows, they die of it through the life step's plague term (SiteDay `plague` and
 * `plagueRate`), so the counts' deaths and the rows' deaths are one source, not two.
 */
export interface Outbreak {
  id: string;
  disease: string;
  /** Where it is now (a place it reached), and since when. */
  site: string;
  since: number;
  /** The place it began, and the outbreak it spread from. */
  origin: string;
  from?: string;
  /** How it came: a start ("rats in the granaries") or a carrier ("a carter's party from Ashby", "travellers from Ashby"). */
  via?: string;
  /** 0..1: how many are sick there (I / N). */
  share: number;
  dead: number;
  ended?: number;
  /** Quarantined: the gates closed by the place's head, since this day. */
  quarantine?: number;
  /** Whom the place blamed. */
  blamed?: string;
  /** The counts (N61 step 1). Optional so outbreaks made before them still load. */
  S?: number;
  E?: number;
  I?: number;
  R?: number;
  /** The highest share sick on any day. */
  peak?: number;
  /** The day it became news (deaths enough to be talked of). */
  known?: number;
  /** Nursed (N61 step 5): the sick tended by someone (the player) until this day, with herbs or without; fewer of them die. */
  nursed?: { until: number; herbs: boolean; by: string };
  /** Lives the nursing saved (the counts' deaths it took off). */
  saved?: number;
  /** The player caught it here, on this day. */
  playerCaught?: number;
  /** Begun by an army's camp (N55 camp fever, war/fever.ts): the army's id. */
  camp?: string;
}

/** Deaths left when the sick are nursed: a share of what they would be (herbs do more than broth and clean linen). */
export const NURSED = { herbs: 0.6, plain: 0.8 } as const;
/** The share of deaths that still happen in an outbreak today (1 unless someone is nursing the sick). */
export function nursedFactor(o: Pick<Outbreak, "nursed">, day: number): number {
  return o.nursed && o.nursed.until >= day ? (o.nursed.herbs ? NURSED.herbs : NURSED.plain) : 1;
}

export interface EpidemicState {
  outbreaks: Outbreak[];
  next: number;
  /** Journeys that set out sick (journey id → the outbreak whose sickness they carry). */
  carrying?: Record<string, string>;
}

export function epidemicsOf(realm: Realm): EpidemicState {
  const soc = (realm.society ??= {});
  return (soc.epidemics ??= { outbreaks: [], next: 0 }) as EpidemicState;
}
export const peekEpidemics = (realm: Realm): EpidemicState | undefined => realm.society?.epidemics as EpidemicState | undefined;

/** Places sick now (an open outbreak), with how badly. */
export function plagueAt(realm: Realm, site: string): number {
  return (peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.site === site && o.ended === undefined).reduce((a, o) => Math.max(a, o.share), 0);
}
export const sickPlaces = (realm: Realm): string[] => [...new Set((peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.ended === undefined).map((o) => o.site))].sort();

/** The open outbreak in a place, the worst if more than one. */
export function outbreakAt(realm: Realm, site: string): Outbreak | undefined {
  return (peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.site === site && o.ended === undefined).sort((a, b) => b.share - a.share)[0];
}

/** A place whose head has shut its gates against a sickness: no journeys set out from it or go to it. */
export function gatesShut(realm: Realm, site: string, day?: number): boolean {
  // On a given day (a journey's day out), as it stood then: a lazy place catching up sets out on past days, and must meet the gates as
  // they were (N25.9), not as they are now.
  if (day !== undefined) return (peekEpidemics(realm)?.outbreaks ?? []).some((o) => o.site === site && o.quarantine !== undefined && o.quarantine <= day && (o.ended === undefined || o.ended > day));
  return (peekEpidemics(realm)?.outbreaks ?? []).some((o) => o.site === site && o.ended === undefined && o.quarantine !== undefined);
}

// ---- Diseases (plan decision 1; in code for the first cut). Days are game days (a year is 48), so a sickness runs its course in a season or two. ----

export interface Disease {
  id: string;
  name: string;
  /** Basic reproduction number in an ordinary town (crowding and dirt raise it, quarantine halves it). */
  r0: number;
  incubationDays: number;
  infectiousDays: number;
  /** Share of the infected who die of it. */
  mortality: number;
  spreadsBy: Array<"contact" | "water" | "rats">;
  /** What shows on the sick. */
  marks: string;
}

export const DISEASES: Record<string, Disease> = {
  plague: { id: "plague", name: "the plague", r0: 1.9, incubationDays: 2, infectiousDays: 3, mortality: 0.15, spreadsBy: ["contact", "rats"], marks: "boils" },
  pox: { id: "pox", name: "the pox", r0: 2.4, incubationDays: 3, infectiousDays: 4, mortality: 0.06, spreadsBy: ["contact"], marks: "a rash" },
  flux: { id: "flux", name: "the bloody flux", r0: 1.6, incubationDays: 1, infectiousDays: 3, mortality: 0.08, spreadsBy: ["water", "contact"], marks: "wasting" },
  // Camp fever (N55, war/fever.ts): bred in an army's camp and brought into places by it. It needs the camp's lice and packed tents: in a
  // place it passes on at under one even at the worst contact a place can have (a packed, filthy capital in winter, about 2.6 times an
  // ordinary town), so each flare kills some of those the camp brought it to and dies down within weeks; it never settles in. (Near one an
  // outbreak smoulders for years: outbreaks-burn-out.)
  camp_fever: { id: "camp_fever", name: "the camp fever", r0: 0.35, incubationDays: 2, infectiousDays: 3, mortality: 0.2, spreadsBy: ["contact"], marks: "a spotted rash" },
};
export const diseaseOf = (id: string): Disease => DISEASES[id] ?? DISEASES.plague!;

/** How closely a place's people live: hamlets thinly, capitals packed (with N25's crowding of its houses on top). */
const DENSITY: Record<string, number> = { hamlet: 0.55, village: 0.75, town: 0.95, city: 1.1, capital: 1.15 };

/** The dirt of a place (0..1): N71's squalor from how well it is kept (game/upkeep/model.ts). */
export { squalorOf } from "../upkeep/model.js";

/**
 * How much faster a disease passes between people here than in an ordinary town (plan decision 2): density by size, crowded houses,
 * winter indoors, and dirt (rats and foul water spread more where the streets are filthy).
 */
export function contactFactor(s: Settlement, d: Disease, crowd: number, winter: boolean): number {
  const dirt = squalorOf(s) * (d.spreadsBy.some((x) => x === "rats" || x === "water") ? 0.6 : 0.25);
  return (DENSITY[s.kind] ?? 0.8) * Math.max(0.7, Math.min(1.6, crowd)) * (winter ? 1.15 : 1) * (1 + dirt);
}
