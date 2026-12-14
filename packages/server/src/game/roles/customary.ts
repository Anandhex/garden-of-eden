import { streamFor, unitFor } from "../dice.js";
import { TRADE_JOBS } from "../office/recruit.js";
import { rowsAt, fromCrowd } from "../realm/crowd.js";
import { foundFaction } from "../realm/factions.js";
import { realmNews, tally } from "../realm/log.js";
import type { GuildTrade, Realm, RealmFaction, Role, Settlement } from "../realm/types.js";
import { perDay, seasonDays } from "../weather.js";
import { CUSTOM_TRADES } from "./rosters.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Trade bodies kept by custom (the user's ask of 2026-12-10: most working townsfolk should belong to a merchant company, a guild or some
 * association). Before this a trade had a body only where the director founded one for a need (adventurers for monsters, merchants for a
 * thriving market, farmers after a famine), so most towns had none and most townsfolk had nothing to join.
 *
 * Now each kingdom has one body for each trade every town works (rosters.ts `CUSTOM_TRADES`: merchants, crafts, smiths, labourers,
 * hunters; farmers in the villages too), with a hall in every town, city and capital of the kingdom (and every village, for the farmers).
 * A place without a hall of a trade gets one in time: the kingdom's body opens it, or, where the kingdom has none yet, the place's best of
 * the trade founds one (a townsperson raised to a figure, `fromCrowd`, so every founder is a tracked row). The bodies are marked `custom`:
 * one a trade a kingdom, they are bounded by the realm's shape, so they don't count against the director's ceiling.
 *
 * Only where a place's people are rows (its members are rows; a place that is a number has nobody to swear).
 */

/** A missing hall's rate a year of being set up (`perDay`: most within a few days, as if the trades had always kept them). */
export const CUSTOM_HALLS_YEARLY = knob("roles.custom_halls_yearly", 12, [0, 48], "Trade bodies kept by custom (the user's ask of 2026-12-10: most working townsfolk should belong to a merchant company, a guild or some association). Before this a trade had a body only where the director founded one for a need...", { int: true });
/** The fewest people a place has before it keeps a hall of a trade (a village keeps only the farmers'). */
export const CUSTOM_HALL_FROM = { big: 150, village: 60 } as const;

/** Days from the realm's start in which bodies and halls are set up quietly (a season). */
const OLD_CUSTOM_DAYS = () => seasonDays();

const BIG: ReadonlySet<string> = new Set(["town", "city", "capital"]);
const ASSOCIATIONS: ReadonlySet<GuildTrade> = new Set<GuildTrade>(["labourers", "farmers"]);
const FOUNDER: Partial<Record<GuildTrade, Role>> = { merchants: "merchant", smiths: "smith", hunters: "hunter", farmers: "farmer", crafts: "apprentice", labourers: "commoner" };
const CREED: Partial<Record<GuildTrade, string>> = {
  merchants: "fair scales and open roads",
  crafts: "honest work at an honest price",
  smiths: "good iron and a true temper",
  labourers: "a fair day's pay, and help for the hurt",
  hunters: "the woods kept, the beasts thinned",
  farmers: "no one goes hungry while a neighbour has grain",
};
const WORDS: Partial<Record<GuildTrade, string>> = { merchants: "traders", crafts: "craftsfolk", smiths: "smiths", labourers: "porters and labourers", hunters: "hunters and foragers", farmers: "farmers" };

/** Does a place keep a hall of this trade (by its size)? */
export function keepsHall(s: Settlement, trade: GuildTrade): boolean {
  if (s.abandoned || s.fallen || s.way || s.nomadic) return false;
  if (BIG.has(s.kind)) return s.population >= CUSTOM_HALL_FROM.big;
  return trade === "farmers" && s.kind === "village" && s.population >= CUSTOM_HALL_FROM.village;
}

/** A body of the trade with a hall in the place. */
export const hallOf = (realm: Realm, site: string, trade: GuildTrade): RealmFaction | undefined =>
  Object.values(realm.factions).find((f) => f.dissolved === undefined && (f.kind === "guild" || f.kind === "association") && f.trade === trade && (f.seat === site || f.branches.includes(site)));

/** The kingdom's own body of a trade: its custom one, else any of the trade seated in the kingdom (the oldest). */
function bodyOf(realm: Realm, kingdom: string, trade: GuildTrade): RealmFaction | undefined {
  const ofKingdom = Object.values(realm.factions)
    .filter((f) => f.dissolved === undefined && f.leader !== "player" && (f.kind === "guild" || f.kind === "association") && f.trade === trade && f.seat && realm.settlements[f.seat]?.kingdom === kingdom)
    .sort((a, b) => Number(!!b.custom) - Number(!!a.custom) || a.founded - b.founded || a.id.localeCompare(b.id));
  return ofKingdom[0];
}

export function customaryDay(realm: Realm, day: number): void {
  const chance = perDay(CUSTOM_HALLS_YEARLY());
  for (const s of Object.values(realm.settlements).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!s.kingdom || !rowsAt(s.id)) continue;
    for (const trade of [...CUSTOM_TRADES].sort()) {
      if (!keepsHall(s, trade) || hallOf(realm, s.id, trade)) continue;
      if (unitFor(realm.seed, "custom-hall", s.id, trade, day) >= chance) continue;
      const body = bodyOf(realm, s.kingdom, trade);
      // In the realm's first season the trades' bodies are old custom being written down, not news: a flood of foundings and halls on the
      // first days would crowd out everything the towns talk about (N33).
      const old = day <= OLD_CUSTOM_DAYS();
      if (body) {
        body.branches.push(s.id);
        tally(realm, "custom_halls");
        if (!old) realmNews(realm, day, s.id, "faction", `${cap(body.name)} has opened a hall in ${s.name}, and its ${WORDS[trade]} are asked to swear to it.`, 2, [body.name, s.name]);
        continue;
      }
      const rng = streamFor(realm.seed, "custom-found", s.id, trade, day);
      // The founder is one of the trade who belongs to nobody: not sworn to another body, not in a band the player leads (N57).
      const banded = playerBandsOf(realm);
      const founder = fromCrowd(realm, rng, { role: FOUNDER[trade] ?? "commoner", home: s.id, tier: "F", age: 30 + Math.floor(rng() * 20), renown: 5 }, day, { site: s.id, jobs: TRADE_JOBS[trade], why: `founded the ${WORDS[trade]}' body of ${s.name}`, ref: `custom:${trade}:${s.id}`, only: (r) => !r.faction && !banded.has(r.id) && TRADE_JOBS[trade].includes(r.job) });
      if (!founder) continue;
      const fac = foundFaction(realm, rng, { kind: ASSOCIATIONS.has(trade) ? "association" : "guild", trade, founder, seat: s.id, creed: CREED[trade] ?? "the trade kept together", why: `the ${WORDS[trade]} of ${s.name} want a body of their own` }, day);
      fac.custom = true;
      if (old) realm.news = realm.news.filter((n) => !(n.day === day && n.kind === "faction" && n.text.includes(fac.name)));
      tally(realm, "custom_bodies");
    }
  }
}

/** Townsfolk in a band the player leads (N57 keeps them on the band's own record, not on their row). */
function playerBandsOf(realm: Realm): Set<string> {
  const bands = (realm.society?.playerFactions ?? {}) as Record<string, { members?: Record<string, unknown> }>;
  return new Set(Object.values(bands).flatMap((b) => Object.keys(b.members ?? {})));
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
