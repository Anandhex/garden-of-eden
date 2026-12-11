import type { Realm, Settlement } from "../realm/types.js";
import { ILLNESSES } from "../health.js";
import { squalorOf } from "../upkeep/model.js";
import { waterWorksMod } from "../works/built.js";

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
  /** People who fled it (N61: the well-off leaving a sick town). */
  fled?: number;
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
  /** The talking cast who fell ill (N61): person id -> the disease and the day, so they are spared a second round for a while. */
  cast?: Record<string, { disease: string; day: number }>;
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
  /** Endemic (N61): a fever of the place that comes back in its season, mild and seldom fatal, not a visitation. */
  endemic?: boolean;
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
  // The ague (N61): the endemic fever of dirty, crowded places, back each autumn. Many take it, few die of it.
  ague: { id: "ague", name: "the ague", r0: 1.5, incubationDays: 2, infectiousDays: 4, mortality: 0.012, spreadsBy: ["water", "contact"], marks: "shaking chills", endemic: true },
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
  // Wells and drains, or a fouled well (N96 B5).
  return (DENSITY[s.kind] ?? 0.8) * Math.max(0.7, Math.min(1.6, crowd)) * (winter ? 1.15 : 1) * (1 + dirt) * waterWorksMod(s, d.spreadsBy);
}

// ---- The talking cast, herb prices and the town's talk (N61) ----

/** The herbs and salves people look for in a sickness, besides the disease's own remedy. */
export const HEALING_GOODS = ["wild herbs", "healing salve", "feverfew", "willow", "kingsroot", "sage", "elder"];

/**
 * How much dearer the herbs are in a place with an outbreak (1 when none): the disease's own remedy most, up to two and a half times at the
 * worst, and the other healing herbs and salves by half as much. Dearer still once it is news and the place is afraid.
 */
export function herbDemand(realm: Realm, site: string, item: string): number {
  if (!HEALING_GOODS.includes(item)) return 1;
  const o = outbreakAt(realm, site);
  if (!o || o.share <= 0) return 1;
  const d = diseaseOf(o.disease);
  const rise = Math.min(1.5, o.share * 12 + (o.known !== undefined ? 0.2 : 0)) * (d.endemic ? 0.4 : 1);
  return 1 + (ILLNESSES[o.disease as keyof typeof ILLNESSES]?.remedy.item === item ? rise : rise / 2);
}

/** What a place's talkers say of a sickness there, when there is one that people know of or can see. */
export function sicknessLineHere(world: object): string | null {
  const w = world as { realm?: Realm | null; player?: { site?: string } };
  const site = w.player?.site;
  const o = site && w.realm ? outbreakAt(w.realm, site) : undefined;
  if (!o || !site || o.share < 0.005 || !w.realm) return null;
  const s = w.realm.settlements[site];
  const d = diseaseOf(o.disease);
  if (d.endemic) return `${cap(d.name)} is about ${s?.name ?? "the place"} again, as it is most autumns; most shrug it off.`;
  const bad = o.share >= 0.05;
  return `${cap(d.name)} is in ${s?.name ?? "the place"}${bad ? ", and many lie ill of it" : ""}: ${o.dead >= 3 ? `${Math.round(o.dead)} dead already, and ` : ""}the sick show ${d.marks}. ${o.quarantine !== undefined ? "The gates are shut. " : ""}Folk are afraid, keep their distance and ask for herbs.`;
}
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
