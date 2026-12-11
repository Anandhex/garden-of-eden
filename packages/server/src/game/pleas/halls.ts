import type { WorldStore } from "../db.js";
import { realmNews, tally } from "../realm/log.js";
import type { GuildTrade, Realm, RealmFaction } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { PLEA_KIND, type PleaData, type Trouble } from "./model.js";

/**
 * New halls from need (N81 step 5). Where pleas of one kind keep coming and nobody at the place can answer them (wolves at the fields
 * every season and no hunters' hall; lairs and raids and no adventurers), the kingdom's body of that trade opens a hall there: the
 * customary halls of PR #51, now with a reason. Then its people are asked to swear to it like any hall's (roles/recruit.ts).
 *
 * Run in the realm's morning (answerPleas), in place order. A place gets one new hall from need a season at most.
 */

/** The trade whose hall answers each trouble. */
const TRADE_FOR: Partial<Record<Trouble, GuildTrade>> = { beasts: "hunters", sick: "healers", lair: "adventurers", raided: "adventurers", dungeon: "adventurers" };

export const NEED = {
  /** Pleas of one kind at a place within a year before a hall comes for them. */
  pleas: 3,
  /** Places smaller than this keep no hall (a hamlet's few go to the next village's). */
  people: 60,
} as const;

const yearDays = (): number => 4 * seasonDays();

const hallAt = (realm: Realm, site: string, trade: GuildTrade): RealmFaction | undefined =>
  Object.values(realm.factions).find((f) => f.dissolved === undefined && (f.kind === "guild" || f.kind === "association") && f.trade === trade && (f.seat === site || f.branches.includes(site)));

/** The kingdom's body of a trade that could open a hall: its custom one first, else the oldest seated in the kingdom. */
function bodyFor(realm: Realm, kingdom: string, trade: GuildTrade): RealmFaction | undefined {
  return Object.values(realm.factions)
    .filter((f) => f.dissolved === undefined && f.leader !== "player" && (f.kind === "guild" || f.kind === "association") && f.trade === trade && !!f.seat && realm.settlements[f.seat]?.kingdom === kingdom)
    .sort((a, b) => Number(!!b.custom) - Number(!!a.custom) || a.founded - b.founded || a.id.localeCompare(b.id))[0];
}

/** Halls opened where the need is. Returns how many. */
export function hallsFromNeed(realm: Realm, store: Pick<WorldStore, "records">, day: number): number {
  const counts = new Map<string, number>();
  for (const p of store.records.list<PleaData>(PLEA_KIND, (x) => x.since > day - yearDays())) {
    const trade = TRADE_FOR[p.data.trouble];
    if (!trade || !p.site) continue;
    const key = `${p.site}|${trade}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const opened = (realm.society ??= {}) as { needHalls?: Record<string, number> };
  const last = (opened.needHalls ??= {});
  let n = 0;
  for (const [key, count] of [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (count < NEED.pleas) continue;
    const [site, trade] = key.split("|") as [string, GuildTrade];
    const s = realm.settlements[site];
    if (!s?.kingdom || s.abandoned || s.fallen || s.way || s.nomadic || s.population < NEED.people) continue;
    if ((last[site] ?? -Infinity) > day - seasonDays() || hallAt(realm, site, trade)) continue;
    const body = bodyFor(realm, s.kingdom, trade);
    if (!body) continue;
    body.branches.push(site);
    last[site] = day;
    n++;
    tally(realm, "need_halls");
    tally(realm, `need_halls_${trade}`);
    realmNews(realm, day, site, "faction", `${body.name} has opened a hall in ${s.name}: its people kept asking for help nobody there could give.`, 2, [body.name, s.name]);
  }
  return n;
}
