import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { band, homeWords, storesWords } from "../game/supply/model.js";
import { peekNeeds } from "../game/supply/state.js";

/**
 * Everything needs something (N105) on the admin page: the Society card's section (counts, places short of wood, light, fodder or charcoal,
 * homes by soundness, the last happenings) and a place's rows (its stores, last week, its worst homes).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

export function needsSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Everything needs something (N105)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.supply) return [{ title, unavailable: "SUPPLY=off" }];
  const d = peekNeeds(realm);
  if (!d) return [{ title, unavailable: "no week of needs has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const places = Object.entries(d.places);
  const homes = places.flatMap(([, p]) => Object.values(p.homes));
  const bands = [0, 0, 0, 0];
  for (const h of homes) bands[h.fell !== undefined ? 3 : Math.max(...h.c.map((c) => band(c)))]!++;
  const mean = homes.length ? homes.reduce((a, h) => a + (h.c[0]! + h.c[1]! + h.c[2]!) / 3, 0) / homes.length : 0;
  const short = (pick: (p: (typeof places)[number][1]) => boolean) => places.filter(([, p]) => pick(p)).map(([id]) => place(id)).slice(0, 12).join(", ") || "none";
  const rows: Row[] = [
    ["Counts", counts(d.counts)],
    ["Homes", `${homes.length} counted, mean soundness ${Math.round(mean)}; sound ${bands[0]}, worn ${bands[1]}, failing ${bands[2]}, fallen in ${bands[3]}`],
    ["Cold (under 60% warm)", short((p) => p.warm < 0.6)],
    ["Dark (lamps under half lit)", short((p) => p.lit < 0.5)],
    ["Hungry beasts (under 60% fed)", short((p) => p.fed < 0.6)],
    ["Cold forges", short((p) => !p.forge)],
    ...d.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${homes.length} homes, ${bands[3]} fallen in`, rows }];
}

export function needsPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const pl = peekNeeds(realm)?.places[site];
  if (!realm || !pl) return [];
  const worst = Object.entries(pl.homes)
    .sort((a, b) => Math.min(...a[1].c) - Math.min(...b[1].c))
    .slice(0, 5)
    .map(([lot, h]) => `lot ${lot}: ${homeWords(h) ?? "sound"}`);
  return [
    ["Needs (N105)", storesWords(pl)],
    ["Worst homes (N105)", worst.join("; ") || "none counted"],
  ];
}
