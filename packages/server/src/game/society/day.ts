import type { Rng } from "../dice.js";
import type { WorldStore } from "../db.js";
import { timed } from "../../metrics/timing.js";
import type { LifeCtx, SiteStep } from "../people/step.js";
import { policyRealmDay } from "../realm/policy.js";
import { ruleRealmDay } from "../rule/day.js";
import type { Realm } from "../realm/types.js";
import { figureEstatesDay } from "../kin/estate.js";
import { kinSiteDay } from "../kin/day.js";
import { secretsSiteDay } from "../secrets/day.js";
import { courtDaySecrets } from "../secrets/court.js";
import { foundGuilds } from "../thieves/guilds.js";
import { crackdownsDay } from "../thieves/crime.js";
import { thievesRealmDay, thievesSiteDay } from "../thieves/day.js";
import { faithRealmDay, faithSiteDay } from "../faith/day.js";
import { magicRealmDay, magicSiteDay } from "../magic/day.js";
import { rumoursDay } from "../shaping/rumours.js";
import { cultureRealmDay } from "../culture/day.js";
import { peoplesRealmDay, residentsSiteDay } from "../peoples/day.js";
import { armiesRealmDay, soldiersSiteDay } from "../war/armies.js";
import { unrestRealmDay, unrestSiteDay } from "../unrest/day.js";
import { upkeepSiteDay } from "../upkeep/day.js";
import { wildDay } from "../wild/day.js";
import { ecologyDay } from "../ecology/step.js";
import { epidemicsDay } from "../epidemic/day.js";
import { disastersDay } from "../disaster/day.js";
import { exploreDay } from "../explore/day.js";
import { newKingdomsDay } from "../kingdoms/day.js";
import { legendsDay } from "../legends/day.js";
import { livenessDay } from "../liveness/day.js";
import { chronicleDay } from "../chronicle/day.js";
import { lifecourseDay } from "../lifecourse/day.js";
import { lifecourseSiteDay } from "../lifecourse/site.js";
import { estatesDay } from "../estates/day.js";
import { mindDay } from "../mind/day.js";
import { devotionDay } from "../devotion/day.js";
import { crimeJusticeDay } from "../justice/day.js";
import { statecraftDay } from "../statecraft/day.js";
import { husbandryDay } from "../husbandry/day.js";
import { learningDay } from "../learning/day.js";
import { commonsDay } from "../commons/day.js";
import { tableDay } from "../table/week.js";
import { fineDay } from "../fine/week.js";
import { needsDay } from "../supply/day.js";
import { inventDay } from "../invent/day.js";
import { armsDay } from "../arms/day.js";
import { config } from "../../config.js";

/**
 * Stages 4–7 (N45–N68): society, power, a changing world and what it remembers, hooked into the day in two places.
 *
 * - `societySiteDay` is a place's own day, run after its careers and offices, both when the day is lived and in a lazy catch-up (the same
 *   function over the same stored rows and conditions, so the result is the same): families, secrets, crime, trials, faith, magic...
 * - `societyRealmDay` is the realm's day, run after the realm's own steps and before the mood is worked out: laws, estates of figures,
 *   spies, armies, unrest, outbreaks, disasters, exploration, new kingdoms.
 */
export function societySiteDay(ctx: LifeCtx, step: SiteStep, day: number): void {
  timed("society.kin", () => kinSiteDay(ctx, step, day));
  timed("society.secrets", () => secretsSiteDay(ctx, step, day));
  timed("society.thieves", () => thievesSiteDay(ctx, step.site, day));
  timed("society.faith", () => faithSiteDay(ctx, step, day));
  timed("society.magic", () => magicSiteDay(ctx, step, day));
  timed("society.residents", () => residentsSiteDay(ctx, step.site, day));
  timed("society.soldiers", () => soldiersSiteDay(ctx, step, day));
  // Robbery in squalid lanes and neglect held against the head (N71), before the bands count grievances.
  timed("society.upkeep", () => upkeepSiteDay(ctx, step.site, day));
  // Bands and risings, curfew grievances, runaways (N56, N58, N59).
  timed("society.unrest", () => unrestSiteDay(ctx, step.site, day));
  // The player's name goes on a rumour traced to them in the place they're in (N70); elsewhere the case still opens against "a stranger".
  // A whole life (N93): mourning, rites, wills read and orphans taken in, from the day's births, deaths and weddings.
  timed("society.lifecourse", () => lifecourseSiteDay(ctx, step, day));
  if (ctx.store.records.count("fabrication") > 0) timed("society.rumours", () => rumoursDay(ctx, step.site, day, ctx.player?.site === step.site ? ctx.player : undefined));
}

export interface SocietyRealmOptions {
  store?: WorldStore;
  live?: ReadonlySet<string>;
}

export function societyRealmDay(realm: Realm, day: number, rng: (step: string) => Rng, opts: SocietyRealmOptions = {}): void {
  void rng;
  // Other peoples first: a kingdom they found on this day has its laws written down below, the same day as everyone else's.
  timed("society.peoples", () => peoplesRealmDay(realm, day));
  // How each kingdom is ruled (N75): forms written down, councils voting, regents, claims, legitimacy and pretenders; before the laws are weighed.
  timed("society.rule", () => ruleRealmDay(realm, day, opts.store));
  timed("society.policy", () => policyRealmDay(realm, day));
  timed("society.cultures", () => cultureRealmDay(realm, day));
  timed("society.armies", () => armiesRealmDay(realm, day));
  timed("society.estates", () => figureEstatesDay(realm, day, opts.store));
  timed("society.faith", () => faithRealmDay(realm, day, opts.store));
  timed("society.magic", () => magicRealmDay(realm, day, opts.store));
  timed("society.court", () => courtDaySecrets(realm, day));
  timed("society.guilds", () => foundGuilds(realm, day));
  timed("society.crackdowns", () => crackdownsDay(realm, opts.store, day));
  if (opts.store) timed("society.smuggling", () => thievesRealmDay({ realm, store: opts.store! }, day));
  // Kingdoms answer unrest; runaways on the road; liberation raids; the player's own faction (N57–N59).
  timed("society.unrest", () => unrestRealmDay(realm, day, opts.store, opts.live));
  // Game, predators, woods and ore: what the land carries and what people take from it (N60).
  if (config.society.ecology) timed("society.ecology", () => ecologyDay(realm, day, opts.store ? { store: opts.store } : {}));
  // The full and tracked wild (N79): land cells, herds, waters, bands, deposits, stands and patches, after the ecology has stepped the stocks they share out.
  if (config.society.ecology && config.society.wild) timed("society.wild", () => wildDay(realm, day, { ...(opts.store ? { store: opts.store } : {}), ...(opts.live ? { live: opts.live } : {}) }));
  // Outbreaks: counted, carried, answered, ended (N61).
  if (config.society.epidemics) timed("society.epidemics", () => epidemicsDay(realm, day, { ...(opts.live ? { live: opts.live } : {}), ...(opts.store ? { store: opts.store } : {}) }));
  // Fires, floods, droughts and mines falling in (N62).
  if (config.society.disasters) timed("society.disasters", () => disastersDay(realm, day, { ...(opts.store ? { store: opts.store } : {}), ...(opts.live ? { live: opts.live } : {}) }));
  // Trips into the country, finds claimed, roads built to them, hamlets founded (N63).
  if (config.society.exploration) timed("society.explore", () => exploreDay(realm, day, { ...(opts.store ? { store: opts.store } : {}), ...(opts.live ? { live: opts.live } : {}) }));
  // Free places that hold out become kingdoms; the others answer them; new kingdoms fall or merge back (N64).
  if (config.society.newKingdoms) timed("society.kingdoms", () => newKingdomsDay(realm, day));
  // A world that runs itself (N82–N90): rivals, dreams, songs that stir the young; tribes, reports, weather years, feasts, gangs, foundings.
  timed("society.liveness", () => livenessDay(realm, day, { ...(opts.store ? { store: opts.store } : {}), ...(opts.live ? { live: opts.live } : {}) }));
  // A whole life (N93): each place's week of wounds, names, the old, the poor and the campaigning season.
  if (opts.store && config.society.lifecourse) timed("society.lifecourse", () => lifecourseDay(realm, opts.store!, day));
  // Land, money and class (N97): each place's week of purses, rent, taxes, debts, dowries and class; the crowns' month of loans and coin.
  if (opts.store && config.society.estates) timed("society.estates", () => estatesDay(realm, opts.store!, day));
  // Inner life (N98): each place's week of strain, habits, friends, oaths, faith, quarrels, envy, circles; households moving for a reason.
  if (opts.store && config.society.mind) timed("society.mind", () => mindDay(realm, opts.store!, day));
  // Faith lived (N99): each place's week of saints, religious houses, scapegoats, preachers, deathbeds, fasts, holy places, clergy, minorities and orders.
  if (opts.store && config.society.devotion) timed("society.devotion", () => devotionDay(realm, opts.store!, day));
  // Crime and justice (N100): the judges' circuits, then each place's week of rackets, gaol, the watch, informers, stolen goods, swindlers,
  // captives, the punished, blood money, black markets, strikes, outlaws and the roads.
  if (opts.store && config.society.justice) timed("society.justice", () => crimeJusticeDay(realm, opts.store!, day));
  // Politics and war (N101): the realm's week of envoys, progresses, plots, feuds, companies and knights on the move, then each place's week
  // of wards, custom, campaigns, moots, sieges, the war's footprint, deserters, prisoners at work and the peace.
  if (opts.store && config.society.statecraft) timed("society.statecraft", () => statecraftDay(realm, opts.store!, day));
  // Land and animals (N102): the decade's climate and plagues carried along the roads, then each place's week of cattle, pests, household
  // beasts, clearing, fallow, wary beasts, mines, hungry winters, the weather lived, the night and orchards.
  if (opts.store && config.society.husbandry) timed("society.husbandry", () => husbandryDay(realm, opts.store!, day));
  // Knowledge and the wider world (N103): know-how and crazes carried along the roads, then each place's week of schools, books, ways,
  // secrets, customs, great days, patrons, healers, crazes, tongues, children, apprentices, boats, letters, the world known and notices.
  if (opts.store && config.society.learning) timed("society.learning", () => learningDay(realm, opts.store!, day));
  // Neighbours, streets and daily life (N104): the neighbours' standing, fashions, embargoes and ruins, then each place's week of quarters,
  // its name, quarrels, games, refugees, visits, the streets, servants, sickness come through and what is on the table.
  if (opts.store && config.society.commons) timed("society.commons", () => commonsDay(realm, opts.store!, day));
  // Where people eat (N127): each place's week of eating places opened, kept and shut, and what is spent there.
  if (opts.store && config.society.fine) timed("society.fine", () => fineDay(realm, opts.store!, day));
  if (opts.store && config.society.table) timed("society.table", () => tableDay(realm, opts.store!, day));
  // Everything needs something (N105): each place's week of homes worn and mended, wood, charcoal, lamp oil and hay made and used up.
  if (opts.store && config.society.supply) timed("society.supply", () => needsDay(realm, opts.store!, day));
  // The director makes new kinds of feeling and trait from the week's news, and the places that lived it take them on (N95 step 4).
  if (opts.store && config.society.invent) timed("society.invent", () => inventDay(realm, day, { store: opts.store! }));
  // Smiths invent weapon types, copy those made down the road, and sell them to those who live by arms (N130).
  if (opts.store && config.society.arms) timed("society.arms", () => armsDay(realm, opts.store!, day));
  // The realm remembers: legends from the biggest news, songs made, sung and drifting, eras named (N68).
  if (config.society.legends) timed("society.legends", () => legendsDay(realm, day, opts.store ? { store: opts.store } : {}));
  // Reading the world (N92): heartbeats counted, the news kept for good, places sampled, the year reviewed. Reads; writes only its records.
  timed("society.chronicle", () => chronicleDay(realm, day, opts.store));
}
