import type { CrowdDay, HomeStore } from "@garden-of-eden/shared";
import type { PersonRow } from "../../store/peopleStore.js";
import { knob } from "../../catalog/tuning.js";
import { config } from "../../config.js";
import type { CoCtx } from "../commons/ctx.js";
import { EST } from "../estates/state.js";
import { peekPart, societyPart } from "../liveness/common.js";
import type { Realm } from "../realm/types.js";
import { peekNeeds } from "../supply/state.js";
import { seasonOf } from "../weather.js";
import { TABLE, tbUnit } from "./state.js";

/**
 * What a household has laid by (N128): days of food in the larder, whether there is coin to eat out with, and whether there is wood for its
 * hearth in the cold. Weighed once a week with the place's week at table, and eaten down a day at a time between. The careful and the well-off
 * keep more by, everyone more in autumn; the poor and the hungry places run out before the week does. What a house is short of goes into its
 * people's day (shared needs.ts, crowd.ts `tend`): they eat what they brought, or go out for it, or ask, or go without.
 */
interface Larder {
  /** Days of food for everyone in the house, as of the week's day. */
  days: number;
  /** No coin to eat out with; a cold hearth this week. */
  broke?: true;
  cold?: true;
}

interface LarderState {
  places: Record<string, { week: number; homes: Record<string, Larder> }>;
}

export const LARDER = {
  poor: knob("larder.poor", 9, [1, 60], "N128 needs: Days of food a poor household tries to have in the house."),
  plain: knob("larder.plain", 14, [1, 90], "N128 needs: Days of food an ordinary household tries to have in the house."),
  rich: knob("larder.rich", 30, [1, 120], "N128 needs: Days of food a rich household tries to have in the house."),
  autumn: knob("larder.autumn", 1.6, [1, 5], "N128 needs: How much more they lay by in autumn, against the winter."),
  share: knob("larder.share", 0.2, [0, 1], "N128 needs: Most of its spare coin a household puts into its larder in a week."),
};

export const larderOn = (): boolean => config.society.larder && config.society.table;
const peekLarder = (realm: Realm | null | undefined, site: string) => (realm && larderOn() ? peekPart<LarderState>(realm, "larder")?.places[site] : undefined);

const RICH = new Set(["merchant", "gentry", "noble", "royal", "clergy"]);
const POOR = new Set(["serf", "slave"]);

/** A place's week of larders: what was eaten, what was bought in, and what was laid by over that. */
export function larderWeek(c: CoCtx): void {
  if (!larderOn()) return;
  const { realm, s, day } = c;
  const all = societyPart<LarderState>(realm, "larder", () => ({ places: {} })).places;
  const was = all[s.id];
  const homes: Record<string, Larder> = {};
  const season = seasonOf(day);
  // What the market and the fields can give: all of it in a fed place, a little in a hungry one.
  const plenty = Math.max(0.2, Math.min(1, s.food / (TABLE.hungry() + 8)));
  const warm = season === "summer" ? 1 : (peekNeeds(realm)?.places[s.id]?.warm ?? 1);
  // The hearths that go cold are those of the houses with the least to buy wood with.
  const byCoin = [...c.households].sort((a, b) => (c.purseOf(a.key)?.coin ?? 10) - (c.purseOf(b.key)?.coin ?? 10) || a.lot - b.lot);
  const cold = new Set(byCoin.slice(0, Math.floor(byCoin.length * (1 - warm))).map((h) => h.lot));
  for (const h of c.households) {
    const purse = c.purseOf(h.key);
    const coin = purse?.coin ?? 10;
    const cls = h.head.cls;
    // Some are careful, and some never think of tomorrow.
    const care = 0.6 + 0.8 * tbUnit(realm, "careful", h.head.id);
    const target = (RICH.has(cls) ? LARDER.rich() : POOR.has(cls) ? LARDER.poor() : LARDER.plain()) * care * (season === "autumn" ? LARDER.autumn() : 1);
    const had = was?.homes[h.lot];
    const left = had ? Math.max(0, had.days - (day - was!.week)) : target * plenty * (0.5 + 0.5 * tbUnit(realm, "first", h.key));
    // The week's own food is paid for already (N97 weighs it); a broke house gets in what it can.
    const week = (coin < 2 && !RICH.has(cls) ? 3 + 3 * tbUnit(realm, "scrapes", h.key, day) : 7) * plenty;
    let days = left + (had ? week : 0);
    if (days < target && plenty === 1 && coin > 10) {
      const each = Math.max(0.05, (h.rows.length * EST.eats) / 7);
      const more = Math.min(target - days, 7, ((coin - 10) * LARDER.share()) / each);
      const cost = Math.floor(more * each);
      if (purse) {
        purse.coin -= cost;
        purse.out += cost;
      }
      days += more;
    }
    homes[h.lot] = { days: Math.round(days * 10) / 10, ...(coin < 3 ? { broke: true as const } : {}), ...(cold.has(h.lot) ? { cold: true as const } : {}) };
  }
  all[s.id] = { week: day, homes };
}

/** When the place's larders were last weighed (for the day's memory of who is short of what). */
export const larderWeighed = (realm: Realm, site: string): number | undefined => peekLarder(realm, site)?.week;

/** Days of food left in a house on a day; undefined where it is not followed. */
export function foodAtHome(realm: Realm | null | undefined, site: string, lot: number | null, day: number): number | undefined {
  const pl = peekLarder(realm, site);
  const h = lot === null ? undefined : pl?.homes[lot];
  return pl && h ? Math.max(0, Math.round((h.days - (day - pl.week)) * 10) / 10) : undefined;
}

/** What every house that is short of something is short of today. Undefined where larders are not followed. */
export function shortToday(realm: Realm, site: string, day: number): CrowdDay["homes"] {
  const pl = peekLarder(realm, site);
  if (!pl) return undefined;
  const out: Record<number, HomeStore> = {};
  const summer = seasonOf(day) === "summer";
  for (const [lot, h] of Object.entries(pl.homes)) {
    const bare = h.days - (day - pl.week) < 0.5;
    const cold = !!h.cold && !summer;
    if (bare || cold || h.broke) out[Number(lot)] = { ...(bare ? { bare: true as const } : {}), ...(h.broke ? { broke: true as const } : {}), ...(cold ? { cold: true as const } : {}) };
  }
  return out;
}

/** What someone's house has in it, as they would put it, when it is worth saying. */
export function larderTalkLine(realm: Realm | null | undefined, row: Pick<PersonRow, "site" | "home">, day: number): string | null {
  const days = foodAtHome(realm, row.site, row.home, day);
  if (days === undefined) return null;
  const h = peekLarder(realm, row.site)!.homes[row.home!]!;
  if (h.cold && seasonOf(day) !== "summer") return "There's no wood for your hearth, and the house is cold.";
  if (days < 0.5) return h.broke ? "Your larder is bare and you've no coin to fill it." : "Your larder is empty; your household eats out until it is filled.";
  return days < 3 ? `There's food at home for ${days < 2 ? "a day" : "two days"}, no more.` : days >= 25 ? "Your larder is full; nobody at home will go hungry this season." : null;
}
